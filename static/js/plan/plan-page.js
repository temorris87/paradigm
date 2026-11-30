// A project's (or an area's) full plan, in the main window (&plan, over its dashboard): the
// Gantt chart. A project's chart has a bar per phase and a diamond per milestone, and moves
// them (each drop is a logged change); an area's has a bar per project. gp on a dashboard (or
// Gantt ↗ on its Plan strip) opens it; Escape goes back. The chart spans the page; a phase's or
// milestone's date history opens in a modal (t, or a click on its bar or diamond:
// history-dialog.js). On an area's chart a click on a project's bar or diamond opens that
// project, as Enter does.
//
//   const page = new PlanPage(section, { app: () => notesApp, onLeave() });
//   page.show(ctx)      the open note's plan (app.currentId)
//   page.enter()        the page is opening: the next draw scrolls the chart to today
//   page.focus()
import { GanttView } from "../gantt/gantt-view.js";
import { valueOf } from "../gantt/gantt-model.js";
import { localDay } from "../meetings/meeting-days.js";
import { applyTemplateDialog, dropDates, editDatesDialog, newMilestoneDialog, newPhaseDialog,
  saveTemplateDialog, setMilestoneDone } from "./plan-commands.js";
import { dateHistory, openHistoryDialog } from "./history-dialog.js";
import { areaRows, projectChartRows } from "./plan-rows.js";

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
    this.head.append(back, this.title);
    this.chartBox = element("section", "plan-page__chart");
    this.legend = element("p", "plan-page__legend");
    const body = element("div", "plan-page__body");
    const main = element("div", "plan-page__main");
    main.append(this.chartBox, this.legend);
    body.append(main);
    section.replaceChildren(this.head, body);
    this.chart = new GanttView(this.chartBox, {
      label: "Plan",
      onOpen: (row, mark) => this.open(row, mark),
      onDrop: (row, mark, span) => this.drop(row, mark, span),
      onAction: (action, row) => this.action(action, row),
      onPick: (row, mark) => this.pick(row, mark),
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
    if (!this.note) {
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
      this.chart.draw({ rows: areaRows(ctx.tree, ctx.plan, note.id, today), today, tools: [], empty: "No projects in this area yet" });
      return;
    }
    const tools = archived ? [] : [
      tool("Add Phase", "A stretch of the work, with its tasks and notes (p)", () => newPhaseDialog(app, note)),
      tool("Add Milestone", "A dated point to reach (m)", () => newMilestoneDialog(app, note)),
      tool("Apply Plan Template…", "Make phases, milestones and tasks from a plan template", () => applyTemplateDialog(app, note)),
      tool("Save as Plan Template…", "Keep this plan in the Templates area, to start other projects from", () => saveTemplateDialog(app, note)),
    ].map((button) => {
      button.addEventListener("click", () => app.guard(button.run()));
      return button;
    });
    const applied = ctx.plan.appliedTo(note.id);
    if (applied) tools.push(element("span", "gantt__note", `from “${applied.title}”`));
    const rows = projectChartRows(ctx.tree, ctx.plan, note, today, { archived });
    this.chart.draw({ rows, today, tools, empty: "No phases yet: Add Phase, or Apply Plan Template…" });
    this.legend.replaceChildren(...legendItems(note));
  }

  /** The phase or milestone a row (or one of its diamonds) has a date history for, or null. */
  plannedOf(row, mark = null) {
    if (!row || this.note?.kind !== "project") return null;
    if (mark) return mark.key.startsWith("due:") ? null : mark.id;
    const marks = row.marks.filter((each) => !each.key.startsWith("due:"));
    return row.kind === "phase" ? row.id : marks.length === 1 ? marks[0].id : null;
  }

  /** A click on a bar or diamond: on a project's chart its date history; on an area's, its
   * project bars and diamonds open their note, as Enter does. */
  pick(row, mark) {
    if (this.note?.kind === "area") return this.open(row, mark);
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
    if (row.kind === "milestone") return undefined;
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
    switch (action) {
      case "newPhase": return app.guard(newPhaseDialog(app, note));
      case "newMilestone": return app.guard(newMilestoneDialog(app, row?.kind === "phase" ? app.tree.get(row.id) : note));
      case "edit": return planned !== null ? app.guard(editDatesDialog(app, planned)) : undefined;
      case "history": return planned !== null ? app.guard(this.showHistory(planned)) : undefined;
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

/** The legend under the chart; the first-planned swatch is drawn with the chart's own ghost class. */
export function legendItems(note) {
  return [["bar", "a phase"], ["baseline", "where it was first planned"], ["today", "today"],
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
