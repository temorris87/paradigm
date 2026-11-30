// A project's (or an area's) full plan, in the main window (&plan, over its dashboard): the
// Gantt chart. A project's chart moves its phases and milestones (each drop is a recorded
// change); an area's has a bar per project. gp on a dashboard (or Gantt ↗ on its Plan
// strip) opens it; Escape goes back. The chart spans the page; a phase's or milestone's date
// history opens in a modal (t, or a click on its bar or diamond: history-dialog.js). On an
// area's chart a click on a project's bar or diamond opens that project, as Enter does. Under
// each phase, its stories' steps (spec 076), a row each: a's Add Story, E's Edit Story and e's
// Edit Task (that step's days and Who) on a step row, Enter its task page; a click on a step
// row's story name, or e on a story's own row, opens Edit Story too, and J / K move the story
// down / up the priority among its phase's (spec 083); Plan Settings (the
// project's step list) in the head; the Roles strip over the chart. A project's head has the
// Scope Finalized switch: until it is on, date moves aren't logged. While it is on, the Scope
// Creep button beside it (c, :scope) opens the moves since then (spec 072: scope-creep-dialog.js).
//
//   const page = new PlanPage(section, { app: () => notesApp, onLeave() });
//   page.show(ctx)      the open note's plan (app.currentId)
//   page.enter()        the page is opening: the next draw scrolls the chart to today
//   page.focus()
//   page.scopeCreep()   the Scope Creep modal of the project shown (:scope); refused elsewhere
import { GanttView } from "../gantt/gantt-view.js";
import { valueOf } from "../gantt/gantt-model.js";
import { localDay } from "../meetings/meeting-days.js";
import { applyTemplateDialog, dropDates, editDatesDialog, newMilestoneDialog, newPhaseDialog,
  saveTemplateDialog, setMilestoneDone, setScopeFinal } from "./plan-commands.js";
import { dateHistory, openHistoryDialog } from "./history-dialog.js";
import { SCOPE_REFUSAL, openScopeCreepDialog } from "./scope-creep-dialog.js";
import { scopeCreepView } from "./scope-creep-model.js";
import { areaRows, projectChartRows } from "./plan-rows.js";
import { planSettingsDialog } from "./plan-settings-dialog.js";
import { fillRoleDialog, rolesDialog, taskDialog } from "./plan-task-commands.js";
import { storyDialog } from "./story-dialog.js";
import { MOVE_HINT, endText, moveTarget, nowPriorityText } from "./plan-stories-model.js";
import { roleText } from "./plan-tasks-model.js";
import { chip } from "../ui/chip.js";
import { dayText } from "../ui/dates.js";
import { focusFirstKey, focusedKey } from "../ui/dom.js";
import { openMenu } from "../ui/menu.js";

export class PlanPage {
  constructor(section, { app, onLeave }) {
    this.section = section;
    this.app = app;
    this.note = null;
    this.opening = true;
    section.classList.add("plan-page");
    section.tabIndex = -1;
    this.head = element("header", "plan-page__head");
    this.title = element("h1", "plan-page__title");
    const back = element("button", "plan-page__back", "‹ Dashboard");
    back.type = "button";
    back.title = "Back to the dashboard (Escape)";
    back.addEventListener("click", () => onLeave());
    this.scope = scopeSwitch();
    this.scope.input.addEventListener("click", (event) => this.toggleScope(event));
    // Shown only while the scope is finalized (drawScope): before, no moves are counted.
    this.creep = element("button", "plan-page__creep", "Scope Creep");
    this.creep.type = "button";
    this.creep.title = "The dates moved since the scope was finalized (c)";
    this.creep.hidden = true;
    this.creep.addEventListener("click", () => this.app().guard(this.scopeCreep()));
    this.head.append(back, this.title, this.scope.label, this.creep);
    // Over the chart: the project's roles, a pill each; a click opens Fill Role.
    this.roles = element("div", "plan-page__roles");
    this.roles.setAttribute("aria-label", "Roles");
    this.roles.hidden = true;
    this.chartBox = element("section", "plan-page__chart");
    this.legend = element("p", "plan-page__legend");
    const body = element("div", "plan-page__body");
    const main = element("div", "plan-page__main");
    main.append(this.roles, this.chartBox, this.legend);
    body.append(main);
    section.replaceChildren(this.head, body);
    this.chart = new GanttView(this.chartBox, {
      label: "Plan",
      onOpen: (row, mark) => this.open(row, mark),
      onDrop: (row, mark, span) => this.drop(row, mark, span),
      onAction: (action, row) => this.action(action, row),
      onPick: (row, mark) => this.pick(row, mark),
      onMenu: (row, label) => this.rowMenu(row, label),
      onName: (row) => this.onName(row),
    });
    section.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.target.closest("dialog")) {
        event.preventDefault();
        onLeave();
      }
    });
  }

  show(ctx) {
    const app = this.app();
    const note = ctx.tree.get(app.currentId) ?? null;
    this.note = note && (note.kind === "project" || note.kind === "area") ? note : null;
    this.title.textContent = this.note ? `${this.note.title} · Plan` : "No plan here";
    this.scope.label.hidden = this.note?.kind !== "project";
    this.creep.hidden = true;
    if (!this.note) {
      this.roles.hidden = true;
      this.chart.draw({ rows: [], today: localDay(ctx.today ?? new Date()), empty: "Plans belong to projects and areas" });
      return;
    }
    this.draw(ctx, this.note);
    // Once a chart with rows is up, the page has opened: later redraws keep its scroll.
    if (this.opening && this.chart.rows.length) {
      this.chart.scrollToToday();
      this.opening = false;
    }
  }

  enter() {
    this.opening = true;
  }

  draw(ctx, note) {
    const app = this.app();
    const today = localDay(ctx.today ?? new Date());
    const archived = Boolean(note.archived_at);
    this.ctx = ctx;
    if (note.kind === "area") {
      this.roles.hidden = true;
      this.chart.draw({ rows: areaRows(ctx.tree, ctx.plan, note.id, today), today, tools: [], empty: "No projects in this area yet" });
      return;
    }
    const tools = archived ? [] : [
      tool("Add Phase", "A stretch of the work, with its tasks and notes (p)", () => newPhaseDialog(app, note)),
      tool("Add Milestone", "A dated point to reach (m)", () => newMilestoneDialog(app, note)),
      tool("Add Story", "A user story with its steps' days and who does them: its dates are worked out (a)", () => this.addStory(app, note)),
      tool("Roles", "Placeholders such as Dev 1, filled with people later", () => rolesDialog(app, note)),
      tool("Plan Settings", "The steps every story goes through, in order", () => planSettingsDialog(app, note)),
      tool("Apply Plan Template…", "Make phases, milestones and tasks from a plan template", () => applyTemplateDialog(app, note)),
      tool("Save as Plan Template…", "Keep this plan in the Templates area, to start other projects from", () => saveTemplateDialog(app, note)),
    ].map((button) => {
      button.addEventListener("click", () => app.guard(button.run()));
      return button;
    });
    const applied = ctx.plan.appliedTo(note.id);
    if (applied) tools.push(element("span", "gantt__note", `from “${applied.title}”`));
    // An archived project's story names are no links: nothing on its chart opens Edit Story.
    const rows = projectChartRows(ctx.tree, ctx.plan, note, today, { archived })
      .map((row) => (archived && row.nameLink ? { ...row, nameLink: null } : row));
    this.chart.draw({ rows, today, tools,
      empty: "No phases yet: Add Phase, or Apply Plan Template…" });
    this.drawRoles(app, note, archived);
    this.drawScope(ctx, note, today, archived);
    const scheduled = ctx.plan.tasksOf(note.id).length > 0;
    const unfilled = ctx.plan.rolesOf(note.id).some((role) => !role.person_id);
    this.legend.replaceChildren(...legendItems(note, { scheduled, unfilled }));
  }

  /** "Roles", then a pill per role: "Dev 1 · not filled · Fill…" (dashed) or "QA → Grace Liu". */
  drawRoles(app, note, archived) {
    const roles = this.ctx.plan.rolesOf(note.id);
    // Drawn again on every redraw: a pill that had the focus keeps it (found by its key).
    const kept = focusedKey(this.roles);
    this.roles.hidden = !roles.length;
    this.roles.replaceChildren(element("span", "plan-page__roles-label", "Roles"), ...roles.map((role) => {
      const pill = chip(roleText(role), "task", { tag: "button", title: archived ? "" : `Fill ${role.name}` });
      pill.classList.add("plan-page__role");
      pill.dataset.focusKey = `role:${role.id}`;
      if (!role.person_id) pill.classList.add("plan-page__role--unfilled");
      pill.disabled = archived;
      pill.addEventListener("click", () => app.guard(fillRoleDialog(app, role.id)));
      return pill;
    }));
    if (kept && !focusFirstKey(this.roles, [kept])) this.focus();
  }

  /** "Scope Finalized", and "· since 29 Nov" when it is on. */
  drawScope(ctx, note, today, archived) {
    const day = ctx.plan.scopeOf(note.id);
    this.scope.input.checked = ctx.plan.scopeFinal(note.id);
    this.scope.input.disabled = archived;
    this.scope.since.textContent = day ? `· since ${dayText(day, { today, weekday: false })}` : "";
    this.creep.hidden = !this.scope.input.checked;
    this.scope.label.title = this.scope.input.checked ? "Date moves are logged and counted. Off: back to planning"
      : "Still planning: date moves aren't logged. On: the dates now are the baseline";
  }

  /** A click (or Space) on the switch: the server decides, and the switch shows its answer. */
  toggleScope(event) {
    const app = this.app();
    const note = this.note;
    if (!note || note.kind !== "project") return;
    // The click has already flipped it; asking for the other state is what it means.
    const final = this.scope.input.checked;
    // No toggle of its own: the switch keeps showing the plan's state (on, all through "Back to
    // planning?", so Esc or Cancel leave it on with no flicker) until the server answers.
    event.preventDefault();
    const show = (on) => { this.scope.input.checked = on; };
    app.guard(setScopeFinal(app, note, final).then((changed) => show(changed ? final : !final), (error) => {
      show(!final);
      throw error;
    }));
  }

  /** The Scope Creep modal (the head button, c, :scope); the focus comes back to the chart, its
   * row still chosen. Before the scope is finalized there is nothing to ask the server for. */
  async scopeCreep() {
    const note = this.note;
    if (!note || note.kind !== "project" || !this.ctx) throw new Error(SCOPE_REFUSAL);
    const today = localDay(this.ctx.today ?? new Date());
    const report = this.ctx.plan.scopeFinal(note.id) ? await this.app().planApi.scopeCreep(note.id)
      : { project_title: note.title, scope_final_day: "", items: [] };
    return openScopeCreepDialog(scopeCreepView(report, today), { returnFocus: () => this.focus() });
  }

  /** Add Story in the chosen row's phase (a phase row, or a step's or story's phase), else the first. */
  addStory(app, note) {
    const row = this.chart.activeRow;
    const phaseId = row?.kind === "phase" ? row.id : row?.phaseId ?? null;
    return storyDialog(app, note, { phaseId });
  }

  /** Edit Story for a step row (or a story's row with no steps). */
  editStory(app, note, row) {
    const story = row?.storyId ? app.plan.story(row.storyId) : null;
    return story && !note.archived_at ? app.guard(storyDialog(app, note, { story })) : undefined;
  }

  /** A click on a row's story name: Edit Story (the row is chosen already). */
  onName(row) {
    const note = this.note;
    if (note?.kind !== "project") return undefined;
    return this.editStory(this.app(), note, row);
  }

  /** J (1) / K (-1): the chosen row's story past the next one of its phase that way; the dates
   * follow, and the chart keeps the same row chosen (by its key) when it is drawn again. */
  async moveStory(app, note, row, direction) {
    if (note.archived_at) return;
    const story = row?.storyId ? app.plan.story(row.storyId) : null;
    if (!story) {
      app.say(MOVE_HINT);
      return;
    }
    if (!moveTarget(app.plan, story, direction)) {
      app.say(endText(story, app.tree.get(story.phase_id)?.title, direction));
      return;
    }
    const answer = await app.planApi.moveStory(story.id, direction);
    app.changes.send({ type: "changed", what: ["plan", "tasks"] });
    await app.refreshTree();
    // moved false: the chart was stale and the server found the story at its phase's end already.
    const moved = app.plan.story(story.id) ?? story;
    app.say(answer?.moved === false ? endText(moved, app.tree.get(moved.phase_id)?.title, direction)
      : nowPriorityText(app.plan, moved));
  }

  /** A step row's menu (a right-click on its label): Edit Story, as E does. True when it opened. */
  rowMenu(row, label) {
    const app = this.app();
    const note = this.note;
    const story = row?.storyId ? app.plan.story(row.storyId) : null;
    if (!story || note?.kind !== "project" || note.archived_at) return false;
    openMenu(label, [{ label: "Edit Story…", run: () => this.editStory(app, note, row) }],
      // The label can't take the focus: Esc (and a choice) go back to the chart, its row still chosen.
      { label: story.code, fallbackFocus: () => this.focus(), back: () => this.focus() });
    return true;
  }

  /** The phase or milestone a row (or one of its diamonds) has a date history for, or null. */
  plannedOf(row, mark = null) {
    if (!row || this.note?.kind !== "project") return null;
    if (mark) return mark.key.startsWith("due:") ? null : mark.id;
    const marks = row.marks.filter((each) => !each.key.startsWith("due:"));
    return row.kind === "phase" ? row.id : marks.length === 1 ? marks[0].id : null;
  }

  /** A click on a bar or diamond: on a project's chart its date history; on an area's, its
   * project bars and diamonds open their note, as Enter does. A task bar opens its task. */
  pick(row, mark) {
    if (this.note?.kind === "area" || row?.kind === "task") return this.open(row, mark);
    return this.showHistory(this.plannedOf(row, mark));
  }

  showHistory(id) {
    if (id === null || !this.ctx) return undefined;
    const history = dateHistory(this.ctx.tree, this.ctx.plan, id, localDay(this.ctx.today ?? new Date()));
    return history ? openHistoryDialog(history) : undefined;
  }

  open(row, mark) {
    const app = this.app();
    if (mark?.key.startsWith("due:")) return undefined;
    if (mark) return app.guard(app.open(mark.id));
    if (row.kind === "milestone" || row.kind === "story") return undefined;
    if (row.kind === "task") return app.guard(app.showTask(row.id));
    return app.guard(app.open(row.id));
  }

  drop(row, mark, span) {
    const app = this.app();
    if (mark) return app.guard(dropDates(app, mark.id, { day: valueOf(this.chart.axis, span.start) }));
    return app.guard(dropDates(app, row.id, { start: valueOf(this.chart.axis, span.start), end: valueOf(this.chart.axis, span.end) }));
  }

  action(action, row) {
    const app = this.app();
    const note = this.note;
    if (!note || note.kind !== "project") return undefined;
    const marks = (row?.marks ?? []).filter((mark) => !mark.key.startsWith("due:"));
    const planned = this.plannedOf(row);
    if (row?.kind === "task") {
      if (action === "history") return app.guard(app.showTask(row.id));
      if (action === "edit") return note.archived_at ? undefined : app.guard(taskDialog(app, note, { task: app.plan.task(row.id) }));
      if (action === "done") return undefined;
    }
    if (row?.kind === "story" && ["history", "edit", "done"].includes(action)) return action === "edit" ? this.editStory(app, note, row) : undefined;
    switch (action) {
      case "addStory": return note.archived_at ? undefined : app.guard(this.addStory(app, note));
      case "editStory": return this.editStory(app, note, row);
      case "moveStoryDown": return app.guard(this.moveStory(app, note, row, 1));
      case "moveStoryUp": return app.guard(this.moveStory(app, note, row, -1));
      case "newPhase": return app.guard(newPhaseDialog(app, note));
      case "newMilestone": return app.guard(newMilestoneDialog(app, row?.kind === "phase" ? app.tree.get(row.id)
        : row?.phaseId ? app.tree.get(row.phaseId) ?? note : note));
      case "edit": return planned !== null ? app.guard(editDatesDialog(app, planned)) : undefined;
      case "history": return planned !== null ? app.guard(this.showHistory(planned)) : undefined;
      case "scopeCreep": return app.guard(this.scopeCreep());
      case "done": {
        const milestone = marks.find((each) => !each.done) ?? marks[0];
        return milestone ? app.guard(setMilestoneDone(app, milestone.id, !milestone.done)) : undefined;
      }
      default: return undefined;
    }
  }

  focus() {
    this.chart.focus();
  }
}

/** A real checkbox drawn as a switch: Tab reaches it, Space toggles it; no key of its own. */
function scopeSwitch() {
  const label = element("label", "plan-page__scope");
  const input = element("input", "plan-page__scope-input");
  input.type = "checkbox";
  input.setAttribute("role", "switch");
  const since = element("span", "plan-page__scope-since");
  label.append(input, element("span", "plan-page__scope-label", "Scope Finalized"), since);
  label.hidden = true;
  return { label, input, since };
}

/** The legend under the chart; the first-planned swatch is drawn with the chart's own ghost class.
 * A task and a role not filled (spec 061) are named only when the chart has them. */
export function legendItems(note, { scheduled = false, unfilled = false } = {}) {
  return [["bar", "a phase"], ["task", scheduled ? "a task" : ""], ["role", unfilled ? "a role not filled" : ""],
    ["baseline", "where it was first planned"], ["today", "today"],
    ["due", note.due ? `due ${note.due}` : ""]].filter(([, words]) => words).map(([kind, words]) => {
    const item = element("span", `plan-page__key plan-page__key--${kind}`);
    item.append(element("span", `plan-page__swatch${kind === "baseline" ? " gantt__ghost gantt__ghost--swatch" : ""}`), words);
    return item;
  });
}

function tool(text, title, run) {
  const button = element("button", "gantt__tool", text);
  button.type = "button";
  button.title = title;
  button.run = run;
  return button;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
