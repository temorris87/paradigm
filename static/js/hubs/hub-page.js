// The page around the open note's text: the card under the breadcrumb (hub-line.js), the
// label over each text box (fields.js), and the sections under the text (hub-sections.js).
// A hub, a person, a meeting, a phase or a milestone gets the card and its sections (a person
// in the main window: the sections only, its dashboard head taking the card's place); a
// decision or question the card; any other note its Tasks and Files. It knows the tree, the
// people, the meetings, the records, the plan and the section table, and tells the page which
// note to open; it never opens notes itself.
//
//   const hub = new HubPage({ page: mainElement, line, section, labels, onOpen(id, at?),
//                             onLeave(), controls, tabActions, renderSnippet(markdown),
//                             hideSections: [...], dashboard: true, sheet });
//     dashboard: the main window: a hub's or a person's sections in two lanes (Act, Know:
//             hub-sections.js DASHBOARD_LAYOUT), the plan drawn as a chart instead; a tabbed
//             card (spec 078) drawn as one section, its chosen tab's (tabbed-card.js), every
//             tab's rows worked out for the counts
//     labels: { main, agenda, agendaField }: the label elements over the text boxes, and the
//             agenda's wrapper (shown on a meeting only)
//     controls: the card's buttons (hub-actions.js hubLineControls)
//     tabActions: { add(sectionKey, owner), menu(sectionKey, owner, anchorButton, back),
//             row(key, sectionKey, owner, row), command(action, owner) }
//             (hub-actions.js); menu: a heading's "···" button (back() refocuses the list); command: "logStatus", "plan",
//             "newTask", "editOutcome", "projectHistory" (with the History tab to open on),
//             "applyTemplate" (a project's Phases), on a phase "phaseDone", "previousPhase", "nextPhase",
//             and on a person "oweTask" (+ Task) and "oneOnOne";
//             row keys besides the row's buttons: "addSubtask", "openFile", "openFolder",
//             "openTemplate", "openTask", "snooze" (z on a person's task)
//     at: { field, line } when a row points into the text (a mention)
//     sheet: the note window's .sheet around the sections (section-sheet.js): they slide up
//             over the text from a bar of counts; closed whenever another note opens
//   hub.show(ctx, currentId)    after every redraw; ctx: { tree, people, meetings, records, tasks, sessions,
//                               links, mentions, today, body: { id, text } (the open note's text) }
//   hub.focus()                 :hub: the sections (the sheet opened first)
//   hub.hub                     the open hub, person, meeting, decision or question, or null
//   hub.hasPanel                it has sections
//
// page carries data-page (project, area, resource, person, meeting, decision, question,
// note) for the CSS: how tall each text box is.
import { Tasks } from "../tasks/tasks-model.js";
import { PERSON_TASK_TABS, TASK_TABS, allRows, filterGroup, groupCounts, openingTab, withAllCount } from "../tasks/task-groups.js";
import { Meetings } from "../meetings/meetings-model.js";
import { hubOf, isDecisionOrQuestion, isHub, isMeeting, isMilestone, isPerson, isPhase } from "../notes/hub-groups.js";
import { Links } from "../notes/links.js";
import { People } from "../people/people-model.js";
import { Records } from "../records/records-model.js";
import { fieldsFor } from "./fields.js";
import { chosenTab, foldKey, isFolded, loadFolds, rememberFold, tabKey } from "./hub-folds.js";
import { showHubLine } from "./hub-line.js";
import { NO_CONTROLS } from "./hub-line-controls.js";
import { HubPanel } from "./hub-panel.js";
import { dashboardFor, sectionsFor } from "./hub-sections.js";
import { cardTabs, openingCardTab } from "./tabbed-card.js";
import { SectionSheet } from "./section-sheet.js";
import { sectionSummary } from "./section-summary.js";

const NO_LABELS = { main: null, agenda: null, agendaField: null };

export class HubPage {
  constructor({ page, line, section, labels = NO_LABELS, onOpen, onLeave, controls = NO_CONTROLS,
                tabActions = { add() {}, row() {} }, renderSnippet = () => "", hideSections = [], dashboard = false, sheet = null }) {
    this.hideSections = new Set(hideSections);
    this.dashboard = dashboard;
    this.lanes = null;
    this.expanded = new Set(); // tasks shown with their subtasks
    this.page = page;
    this.line = line;
    this.section = section;
    this.labels = labels;
    this.onOpen = onOpen;
    this.onLeave = onLeave;
    this.controls = controls;
    this.tabActions = tabActions;
    this.ctx = { tree: null, people: new People(), meetings: new Meetings(), records: new Records(), links: new Links(), mentions: [],
      tasks: new Tasks(), sessions: [] };
    this.hub = null;
    this.sections = [];
    this.folds = loadFolds();
    this.revealed = false; // a person's Archived, unfolded under Together
    this.panel = new HubPanel(section, {
      onRow: (sectionDef, row) => this.onRow(sectionDef, row),
      onToggle: (sectionDef) => this.toggle(sectionDef),
      onTab: (sectionDef, key) => this.chooseTab(sectionDef, key),
      onExpand: (sectionDef, row) => this.expand(row),
      // A split section ("openQuestions") adds and acts as the section it is cut from.
      onAdd: (sectionDef) => this.tabActions.add(sectionDef.base ?? sectionDef.key, this.hub),
      // The menu (and any dialog from it) gives the focus back to the list, so the sheet stays open.
      onMenu: (sectionDef, anchor) => this.tabActions.menu?.(sectionDef.base ?? sectionDef.key, this.hub, anchor,
        () => this.panel.focus()),
      onRowAction: (sectionDef, row, key) => this.tabActions.row(key, sectionDef.base ?? sectionDef.key, this.hub, row),
      // Keys about the page's owner, not a row: S (Log status…), gp (the full plan), n (a new
      // task on a project, 1:1 notes on a person), a (a topic, on a person), gh (its History),
      // e on the Outcome.
      onCommand: (action) => this.tabActions.command?.(action, this.hub),
      // A section's History ↗: the project's History page, on that section's tab.
      onHistory: (tab) => this.tabActions.command?.("projectHistory", this.hub, tab),
      onLeave: () => this.leave(),
      renderSnippet,
    });
    this.sheet = sheet && new SectionSheet(sheet, { onEnter: () => this.panel.focus(), onLeave: () => this.onLeave() });
  }

  leave() {
    this.sheet?.close();
    this.onLeave();
  }

  get hasPanel() {
    return this.sections.length > 0;
  }

  // The text is never hidden under the sections now; kept for the app's focus rules.
  get editorHidden() {
    return false;
  }

  show(ctx, currentId) {
    this.ctx = { people: new People(), meetings: new Meetings(), records: new Records(), links: new Links(), mentions: [],
      tasks: new Tasks(), sessions: [], ...ctx, expanded: this.expanded };
    const { tree } = this.ctx;
    // A person in the main window has no card: their dashboard head shows the role, org and
    // email, and the note menu's Edit details… changes them.
    const carded = [isHub, isPerson, isMeeting, isDecisionOrQuestion, isPhase, isMilestone].some((is) => is(tree, currentId))
      && !(this.dashboard && isPerson(tree, currentId));
    const note = tree.get(currentId) ?? null;
    if (this.hub?.id !== note?.id) {
      this.revealed = false;
      this.expanded.clear();
      this.sheet?.close();
      this.panel.reset();
    }
    // Read by a person's Together: its archived list under the "Archived n" line.
    this.ctx.revealed = this.revealed;
    // hub: the page's owner, whose sections these are (any note but a template).
    this.hub = note && note.kind !== "template" ? note : null;
    const shown = (sections) => sections.filter((section) => section && !this.hideSections.has(section.key)
      && (!section.reveal || this.revealed));
    // A tabbed card keeps the tabs shown; with none left it goes.
    const entries = (list) => list.flatMap((entry) => {
      if (!entry?.card) return shown([entry]);
      const tabs = shown(entry.tabs);
      return tabs.length ? [{ ...entry, tabs }] : [];
    });
    const lanes = this.dashboard ? dashboardFor(this.hub, this.ctx) : null;
    this.lanes = lanes && { wide: entries(lanes.wide), cards: entries(lanes.cards), act: entries(lanes.act), know: entries(lanes.know),
      emptyLine: lanes.emptyLine, foot: lanes.foot, main: lanes.main, stops: lanes.stops };
    // Every section on the page, a tabbed card's tabs each one (their rows give the counts).
    this.sections = this.lanes ? [...this.lanes.wide, ...this.lanes.cards, ...this.lanes.act, ...this.lanes.know]
      .flatMap((entry) => (entry.card ? entry.tabs : [entry])) : shown(sectionsFor(this.hub));
    this.page.dataset.page = this.hub?.kind ?? "note";
    this.showLabels(note);
    // A project's and a phase's dashboards have their head's facts row instead of the card (dash-head.js).
    const headed = this.dashboard && ((note?.kind === "project" && tree.parentId(note.id) === null) || isPhase(tree, note?.id));
    showHubLine(this.line, this.ctx, carded && !headed ? note : null, (id) => this.onOpen(id), this.controls);
    this.section.hidden = !this.hasPanel;
    this.redraw();
  }

  showLabels(note) {
    const fields = fieldsFor(note, Boolean(note && hubOf(this.ctx.tree, note.id)));
    setLabel(this.labels.main, fields.main);
    if (this.labels.agendaField) this.labels.agendaField.hidden = !fields.agenda;
    if (fields.agenda) setLabel(this.labels.agenda, fields.agenda);
  }

  drawn(section, rows) {
    const hub = this.hub;
    // A grouped task list with any rows has tabs; the chosen group's rows alone are drawn (no
    // subheading, no Done: those are on History; spec 065, 074). With nothing remembered it opens
    // on the first group with tasks. A chosen tab keeps the row even once the list has emptied
    // (its last open task ticked): it stays chosen. Every row is drawn: a long list scrolls inside
    // its card (spec 077). With an All tab (a person's Tasks, spec 088) the tabs are always there,
    // All first, and it opens on All: every open task, no subheadings.
    const list = section.allTab ? PERSON_TASK_TABS : TASK_TABS;
    const stored = section.tabs ? chosenTab(this.folds, hub.id, section, list) : null;
    const counts = section.tabs ? (section.allTab ? withAllCount(groupCounts(rows)) : groupCounts(rows)) : null;
    const tabs = section.tabs && (rows.length || stored || section.allTab)
      ? { chosen: openingTab(stored, counts, list), counts, ...(section.allTab ? { tabs: list } : {}) } : null;
    const all = tabs?.chosen === "all";
    return {
      key: section.key,
      base: section.base ?? null,
      label: typeof section.label === "function" ? section.label(hub) : section.label,
      columns: section.columns ?? null,
      detail: section.detail ? section.detail(rows, this.ctx, hub) : String(rows.length),
      footer: footerOf(section, rows, this.ctx, hub),
      // Captions are the dashboard's (a person's Backlinks and They Owe Me).
      caption: this.dashboard && section.caption && rows.length ? section.caption(hub, this.ctx) : "",
      reveal: Boolean(section.reveal),
      history: section.history ?? null,
      folded: isFolded(this.folds, hub.kind, section),
      rows: all ? allRows(rows) : tabs ? filterGroup(rows, tabs.chosen) : rows,
      // The lane's main list card takes the height the lane's other cards leave.
      main: this.lanes?.main === section.key,
      empty: tabs && !all ? "Nothing here" : section.empty(hub),
      tabs,
      // live: nothing is added to an archived owner (a project's Phases).
      add: section.live && hub.archived_at ? null : section.add?.label ?? null,
      strip: Boolean(section.strip),
      addPlain: Boolean(section.add?.plain),
      tools: section.tools ? section.tools(hub, rows) : null,
      menu: section.menu?.label ?? null,
    };
  }

  /**
   * A tabbed card as one drawn section: its chosen tab's, with card: { key, chosen, tabs }. The
   * tab: the one remembered for this hub, else Questions while one is open beside Decisions, else
   * the first. In a lane it is the lane's main card; wide (an area's Projects), it keeps the cap.
   */
  drawnCard(entry, rows, { wide = false } = {}) {
    const hub = this.hub;
    const tabs = cardTabs(entry.tabs, (section) => rows.get(section), this.ctx, hub);
    const chosen = openingCardTab(chosenTab(this.folds, hub.id, entry, tabs), tabs);
    const section = entry.tabs.find((each) => each.key === chosen);
    return { ...this.drawn(section, rows.get(section)), folded: isFolded(this.folds, hub.kind, entry), main: !wide,
      card: { key: entry.key, chosen, tabs: tabs.map(({ kind, ...tab }) => tab) } };
  }

  redraw() {
    if (!this.hasPanel) return this.sheet?.setSummary([]);
    const rows = new Map(this.sections.map((section) => [section, section.rows(this.ctx, this.hub)]));
    const drawn = (entries, options) => entries.map((entry) => (entry.card ? this.drawnCard(entry, rows, options)
      : this.drawn(entry, rows.get(entry))));
    this.panel.draw(this.lanes ? { wide: drawn(this.lanes.wide, { wide: true }), cards: drawn(this.lanes.cards), act: drawn(this.lanes.act),
      know: drawn(this.lanes.know), emptyLine: this.lanes.emptyLine, foot: this.lanes.foot, page: this.hub.kind, stops: this.lanes.stops }
      : drawn(this.sections));
    this.sheet?.setSummary(sectionSummary(this.sections.map((section) => ({
      key: section.key, label: typeof section.label === "function" ? section.label(this.hub) : section.label,
      rows: rows.get(section) }))));
  }

  onRow(sectionDef, row) {
    if (row.addSubtask !== undefined) return this.tabActions.row("addSubtask", sectionDef.key, this.hub, row);
    if (row.folder !== undefined) return this.tabActions.row("openFolder", sectionDef.key, this.hub, row);
    if (row.file !== undefined) return this.tabActions.row("openFile", sectionDef.key, this.hub, row);
    if (row.template !== undefined) return this.tabActions.row("openTemplate", sectionDef.key, this.hub, row);
    if (row.statusEntry !== undefined || row.statusHistory) return this.tabActions.row("statusHistory", sectionDef.key, this.hub, row);
    if (row.digest) return this.tabActions.add("digest", this.hub);
    if (row.inert) return undefined;
    // A person's Notes: written in the note window, as its Edit ↗ does.
    if (row.doc !== undefined) return this.tabActions.add(sectionDef.key, this.hub);
    if (row.reveal) {
      this.revealed = !this.revealed;
      return this.show(this.ctx, this.hub.id);
    }
    // A task (Tasks, Waiting on, I owe, a subtask opened in place) opens its own page.
    if (row.task !== undefined) return this.tabActions.row("openTask", sectionDef.key, this.hub, row);
    return this.onOpen(row.id, row.at);
  }

  /** z on a task in Tasks: its notes, every level of subtasks and + Add subtask, in place. */
  expand(row) {
    if (this.expanded.has(row.task)) this.expanded.delete(row.task);
    else this.expanded.add(row.task);
    this.redraw();
  }

  toggle(sectionDef) {
    // A tabbed card folds whole, under its own key ("project:projectCard").
    const section = sectionDef.card ? this.cardEntry(sectionDef.card.key) : this.sections.find((each) => each.key === sectionDef.key);
    if (!section) return;
    this.folds = loadFolds();
    this.folds = rememberFold(foldKey(this.hub.kind, section), !isFolded(this.folds, this.hub.kind, section));
    this.redraw();
  }

  /** A tabbed card of the lanes, by its key. */
  cardEntry(key) {
    if (!this.lanes) return null;
    return [...this.lanes.wide, ...this.lanes.cards, ...this.lanes.act, ...this.lanes.know].find((entry) => entry.card && entry.key === key) ?? null;
  }

  /** A click on a task tab, or < >: that group alone, remembered for this hub's section. On a
   * tabbed card: that section, remembered for this hub's card ("tab:13:projectCard"). */
  chooseTab(sectionDef, key) {
    if (sectionDef.card) {
      const entry = this.cardEntry(sectionDef.card.key);
      if (!entry?.tabs.some((tab) => tab.key === key)) return;
      this.folds = rememberFold(tabKey(this.hub.id, entry), key);
      this.redraw();
      return;
    }
    const section = this.sections.find((each) => each.key === sectionDef.key);
    if (!section?.tabs) return;
    this.folds = rememberFold(tabKey(this.hub.id, section), key);
    this.redraw();
  }

  /** The cursor on a note's row in the sections, where they list it; false when none does. */
  selectNote(id) {
    return this.panel.selectNote(id);
  }

  focus() {
    if (!this.hasPanel) return;
    this.sheet?.open();
    this.panel.focus();
  }
}

/** A section's footer; with no rows, only while History has some (Tasks with every task done). */
function footerOf(section, rows, ctx, hub) {
  const footer = section.footer ? section.footer(ctx, hub) : null;
  return footer && (rows.length || footer.count) ? footer : null;
}

/** The label over a text box: "OUTCOME" and, while the box is empty, its hint. */
function setLabel(node, { label, hint }) {
  if (!node) return;
  node.replaceChildren(text("field-label__name", label), ...(hint ? [text("field-label__hint", hint)] : []));
}

function text(className, value) {
  const node = document.createElement("span");
  node.className = className;
  node.textContent = value;
  return node;
}
