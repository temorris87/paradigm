// A project's (or an area's) full plan, in the main window (&plan, over its dashboard): the
// Gantt chart. A project's chart moves its phases and milestones (each drop is a recorded
// change); an area's has a bar per project. gp on a dashboard (or Gantt ↗ on its Plan
// strip) opens it; Escape goes back. Under each phase, its scheduled tasks (spec 061): a's
// Add Task, e's Edit Task on a task row, Enter its page; the Roles strip over the chart.
//
//   const page = new PlanPage(section, { app: () => notesApp, onLeave() });
//   page.show(ctx)      the open note's plan (app.currentId)
//   page.focus()
import { GanttView } from "../gantt/gantt-view.js";
import { valueOf } from "../gantt/gantt-model.js";
import { localDay } from "../meetings/meeting-days.js";
import { applyTemplateDialog, dropDates, editDatesDialog, historyDialog, newMilestoneDialog, newPhaseDialog,
  saveTemplateDialog, setMilestoneDone } from "./plan-commands.js";
import { areaRows, projectChartRows } from "./plan-rows.js";
import { fillRoleDialog, rolesDialog, taskDialog } from "./plan-task-commands.js";
import { roleText } from "./plan-tasks-model.js";
import { chip } from "../ui/chip.js";
import { daysBetween, shortDay } from "./plan-model.js";

export class PlanPage {
  constructor(section, { app, onLeave }) {
    this.section = section;
    this.app = app;
    this.note = null;
    section.classList.add("plan-page");
    section.tabIndex = -1;
    this.head = element("header", "plan-page__head");
    this.title = element("h1", "plan-page__title");
    const back = element("button", "plan-page__back", "‹ Dashboard");
    back.type = "button";
    back.title = "Back to the dashboard (Escape)";
    back.addEventListener("click", () => onLeave());
    this.head.append(back, this.title);
    // Over the chart: the project's roles, a pill each; a click opens Fill Role.
    this.roles = element("div", "plan-page__roles");
    this.roles.setAttribute("aria-label", "Roles");
    this.roles.hidden = true;
    this.chartBox = element("section", "plan-page__chart");
    // Beside the chart: the chosen phase's date history, newest first (the why of each move).
    this.history = element("aside", "plan-page__history");
    this.history.setAttribute("aria-label", "Date history");
    this.legend = element("p", "plan-page__legend");
    const body = element("div", "plan-page__body");
    const left = element("div", "plan-page__main");
    left.append(this.roles, this.chartBox, this.legend);
    body.append(left, this.history);
    section.replaceChildren(this.head, body);
    this.chart = new GanttView(this.chartBox, {
      label: "Plan",
      onOpen: (row, mark) => this.open(row, mark),
      onDrop: (row, mark, span) => this.drop(row, mark, span),
      onAction: (action, row) => this.action(action, row),
      onActive: (row) => this.drawHistory(row),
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
    this.title.textContent = this.note ? `${this.note.title} · plan` : "No plan here";
    if (!this.note) {
      this.roles.hidden = true;
      this.chart.draw({ rows: [], today: localDay(ctx.today ?? new Date()), empty: "Plans belong to projects and areas" });
      return;
    }
    this.draw(ctx, this.note);
  }

  draw(ctx, note) {
    const app = this.app();
    const today = localDay(ctx.today ?? new Date());
    const archived = Boolean(note.archived_at);
    if (note.kind === "area") {
      this.roles.hidden = true;
      this.chart.draw({ rows: areaRows(ctx.tree, ctx.plan, note.id, today), today, tools: [], empty: "No projects in this area yet" });
      return;
    }
    const tools = archived ? [] : [
      tool("Add Phase", "A stretch of the work, with its tasks and notes (p)", () => newPhaseDialog(app, note)),
      tool("Add Milestone", "A dated point to reach (m)", () => newMilestoneDialog(app, note)),
      tool("Add Task", "A task with a length and who does it: its dates are worked out (a)", () => this.addTask(app, note)),
      tool("Roles", "Placeholders such as Dev 1, filled with people later", () => rolesDialog(app, note)),
      tool("Apply plan template…", "Make phases, milestones and tasks from a plan template", () => applyTemplateDialog(app, note)),
      tool("Save as plan template…", "Keep this plan in the Templates area, to start other projects from", () => saveTemplateDialog(app, note)),
    ].map((button) => {
      button.addEventListener("click", () => app.guard(button.run()));
      return button;
    });
    const applied = ctx.plan.appliedTo(note.id);
    if (applied) tools.push(element("span", "gantt__note", `from “${applied.title}”`));
    this.ctx = ctx;
    this.chart.draw({ rows: projectChartRows(ctx.tree, ctx.plan, note, today, { archived }), today, tools,
      empty: "No phases yet: Add Phase, or Apply plan template…" });
    this.drawRoles(app, note, archived);
    const scheduled = ctx.plan.tasksOf(note.id).length > 0;
    this.legend.replaceChildren(...[["bar", "a phase"], ["task", scheduled ? "a task" : ""],
      ["role", ctx.plan.rolesOf(note.id).some((role) => !role.person_id) ? "a role not filled" : ""],
      ["baseline", "where it was first planned"], ["today", "today"],
      ["due", note.due ? `due ${note.due}` : ""]].filter(([, words]) => words).map(([kind, words]) => {
      const item = element("span", `plan-page__key plan-page__key--${kind}`);
      item.append(element("span", "plan-page__swatch"), words);
      return item;
    }));
    this.drawHistory(this.chart.activeRow);
  }

  /** "Roles", then a pill per role: "Dev 1 · not filled · Fill…" (dashed) or "QA → Grace Liu". */
  drawRoles(app, note, archived) {
    const roles = this.ctx.plan.rolesOf(note.id);
    this.roles.hidden = !roles.length;
    this.roles.replaceChildren(element("span", "plan-page__roles-label", "Roles"), ...roles.map((role) => {
      const pill = chip(roleText(role), "task", { tag: "button", title: archived ? "" : `Fill ${role.name}` });
      pill.classList.add("plan-page__role");
      if (!role.person_id) pill.classList.add("plan-page__role--unfilled");
      pill.disabled = archived;
      pill.addEventListener("click", () => app.guard(fillRoleDialog(app, role.id)));
      return pill;
    }));
  }

  /** Add Task in the chosen row's phase (a phase row, or a task row's phase), else the first. */
  addTask(app, note) {
    const row = this.chart.activeRow;
    const phaseId = row?.kind === "phase" ? row.id : row?.kind === "task" ? row.phaseId : null;
    return taskDialog(app, note, { phaseId });
  }

  /** The chosen phase's (or milestone's) moves, newest first, the baseline last. */
  drawHistory(row) {
    const ctx = this.ctx;
    const marks = (row?.marks ?? []).filter((mark) => !mark.key.startsWith("due:"));
    const id = row?.kind === "phase" ? row.id : marks.length === 1 ? marks[0].id : null;
    if (ctx && row?.kind === "task") {
      this.history.replaceChildren(element("h2", "plan-page__history-title", row.label),
        element("p", "plan-page__history-empty", `${row.detail}, worked out from its length. t opens its page's history.`));
      return;
    }
    if (!ctx || id === null) {
      this.history.replaceChildren(element("p", "plan-page__history-empty", "Choose a phase to see how its dates moved."));
      return;
    }
    const today = localDay(ctx.today ?? new Date());
    const title = ctx.tree.get(id)?.title ?? "";
    const changes = [...ctx.plan.changesOf(id)].reverse();
    const phase = ctx.plan.phase(id);
    const milestone = ctx.plan.milestone(id);
    const rows = changes.map((change) => {
      const line = element("div", "plan-page__move");
      const shift = daysBetween(change.old, change.new);
      line.append(element("span", "plan-page__move-day", shortDay(change.changed_at?.slice(0, 10) ?? "", today)),
        element("span", "plan-page__move-what", `${change.field === "start" ? "Start" : change.field === "end" ? "End" : "Day"} ${shift > 0 ? "+" : ""}${shift} d → ${shortDay(change.new, today)}`),
        element("span", "plan-page__move-why", change.reason || "no reason given"));
      return line;
    });
    const baseline = element("div", "plan-page__move plan-page__move--baseline");
    baseline.append(element("span", "plan-page__move-day", "first"), element("span", "plan-page__move-what",
      phase ? `${shortDay(phase.baseline_start, today)} → ${shortDay(phase.baseline_end, today)}` : shortDay(milestone?.baseline_day ?? "", today)),
    element("span", "plan-page__move-why", "the baseline"));
    this.history.replaceChildren(element("h2", "plan-page__history-title", `${title} · date history`), ...rows, baseline,
      element("p", "plan-page__history-foot", "Each why goes into the next Log status's suggestions."));
  }

  open(row, mark) {
    const app = this.app();
    if (mark?.key.startsWith("due:")) return undefined;
    if (mark) return app.guard(app.open(mark.id));
    if (row.kind === "milestone") return undefined;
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
    const planned = row && row.kind === "phase" ? row.id : marks.length === 1 ? marks[0].id : null;
    if (row?.kind === "task") {
      if (action === "history") return app.guard(app.showTask(row.id));
      if (action === "edit") return note.archived_at ? undefined : app.guard(taskDialog(app, note, { task: app.plan.task(row.id) }));
      if (action === "done") return undefined;
    }
    switch (action) {
      case "addTask": return note.archived_at ? undefined : app.guard(this.addTask(app, note));
      case "newPhase": return app.guard(newPhaseDialog(app, note));
      case "newMilestone": return app.guard(newMilestoneDialog(app, row?.kind === "phase" ? app.tree.get(row.id)
        : row?.kind === "task" ? app.tree.get(row.phaseId) ?? note : note));
      case "edit": return planned !== null ? app.guard(editDatesDialog(app, planned)) : undefined;
      case "history": return planned !== null ? app.guard(historyDialog(app, planned)) : undefined;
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
