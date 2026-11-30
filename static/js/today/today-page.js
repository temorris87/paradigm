// The Today page (the start page, &home), in place of a dashboard: three columns.
//   1. Now: the task block on now (time left, a bar, Done / Open note / +15 min), or the next
//      one; then the day: meetings, blocks, free gaps, and a Log status reminder.
//   2. Up next: one list ranked across every project (today-model.js upNext), under the
//      subheadings Follow Up (the follow-ups due today or carried from a day past), Late Tasks,
//      Due This Week, Later and Open questions, each with its count (spec 057); its keys are in the window's key-hint bar (layout/view-keys.js), which follows
//      the cursor (onCursor: a follow-up row has keys of its own). Tabs over it (spec 065,
//      tasks/task-tabs.js; < > or a click) show one group alone: Late Tasks, Follow Up, Due This
//      Week, Later, No Due Date, then Questions (the open questions; spec 074). The chosen tab
//      is kept in storage (UP_NEXT_TAB_STORE); with none, it opens on the first with items.
//      Plan the Week ↗ at the right of its heading opens the Week (as g w; mouse only).
//   3. Projects with their latest status, who is on call this week (the rota, oncall/), the
//      Inbox. Every part is a card (today.css, spec 079): Up next and the day run to their
//      column's foot, Projects takes the side column's free height, the Inbox sits at its foot.
// While today's calendar isn't imported (calendar/import-state.js showsPanel, today the only
// day), the Week's Import panel (calendar/import-panel.js) greys the day under the Now card:
// its rows take no clicks and drop out of the listbox. i or Import a file… picks .ics files, a
// drop anywhere on the page imports them (actions.importCalendar), and Not today (Esc) hides it for
// the rest of today, in the flag the Week's Plan without it sets (calendar/import-upload.js).
// It draws what today-model.js works out and reports what was asked (actions); the app runs
// it. The whole page is one focus stop: a listbox over Up next, the day, Projects, On call and
// the Inbox, in that order (} and { jump between them), starting on Up next; h l (and ← →)
// cross to the column beside, to its row nearest in height (ui/column-target.js).
//
//   const page = new TodayPage(section, { onOpen(id), onLeave(), today(), actions, storage?,
//                                         onCursor() });
//     actions: { done(taskId, done), schedule(taskId), delegate(taskId), snooze(taskId),
//                answer(questionId), extend(sessionId), log(), fileAll(), onCall(),
//                importCalendar(files), toFile(), planWeek(), followedUp(taskId), closeFollowUp(taskId),
//                followUpAgain(taskId) }
//     A row still to file (an import's new series) opens the Week, where To file files it.
//     storage: where Not today and Up next's tab are kept (localStorage by default)
//   page.show(ctx); page.focus(); page.activeItem() (the cursor's row's item, or null)
// The Now card's bar moves on once a minute while the page shows.
import { localDay } from "../meetings/meeting-days.js";
import { nextMeeting, inboxNotes } from "./today-facts.js";
import { todayAction } from "./today-keys.js";
import { UP_NEXT_GROUPS, dayTimeline, freeLeft, freeLeftText, nowBlock, projectRows, restIsFree, upNext } from "./today-model.js";
import { ImportPanel } from "../calendar/import-panel.js";
import { lastImportedText, showsPanel } from "../calendar/import-state.js";
import { calendarPicker, planWithoutDay, setPlanWithout } from "../calendar/import-upload.js";
import { hoursText } from "../week/capacity.js";
import { clock } from "../calendar/week-model.js";
import { dayText, whenText } from "../ui/dates.js";
import { shortTitle } from "../meetings/meetings-model.js";
import { cellPeople } from "../oncall/oncall-model.js";
import { chip } from "../ui/chip.js";
import { toneOf } from "../ui/chip-tones.js";
import { columnTarget, sideBySide } from "../ui/column-target.js";
import { survivorIndex } from "../ui/reselect.js";
import { restoreRowScrolls, revealInBox, saveRowScrolls } from "../ui/rows-scroll.js";
import { QUESTIONS_TAB, TASK_TABS, openingTab, stepTab, tabCounts } from "../tasks/task-groups.js";
import { taskTabs } from "../tasks/task-tabs.js";

export const UP_NEXT_TAB_STORE = "paradigm.today.upNextTab";
// Up next's tabs: every task list's, then its open questions (Today only).
export const UP_NEXT_TABS = Object.freeze([...TASK_TABS, QUESTIONS_TAB]);

const MINUTE_MS = 60 * 1000;
// Which column each part's rows sit in, left to right: h l move across them.
const PART_COLUMNS = { day: 0, next: 1, oncall: 2, projects: 2, inbox: 2 };

// The parts' rows boxes, which scroll inside their part (spec 077); a redraw keeps their scroll.
const ROWS_BOXES = ".today__rows, .today-next__rows";
const rowsKey = (box) => box.className;

export class TodayPage {
  constructor(section, { onOpen, onLeave, today = () => new Date(), actions = {}, storage = window.localStorage,
    onCursor = () => {} }) {
    this.section = section;
    this.onCursor = onCursor;
    this.onOpen = onOpen;
    this.onLeave = onLeave;
    this.today = today;
    this.actions = actions;
    this.storage = storage;
    this.ctx = null;
    this.options = []; // [{ key, part, item }]
    this.active = 0;
    section.classList.add("today");
    this.list = element("div", "today__grid");
    this.list.id = "today-list";
    this.list.tabIndex = 0;
    this.list.setAttribute("role", "listbox");
    this.list.setAttribute("aria-label", "Today");
    this.list.addEventListener("keydown", (event) => this.onKey(event));
    this.list.addEventListener("click", (event) => this.onClick(event));
    this.picker = calendarPicker((files) => this.importFiles(files));
    // The day and the panel over it share one grid cell (css/today.css), kept across redraws.
    this.dayCell = element("div", "today-daycell");
    this.panel = new ImportPanel({ cell: this.dayCell, grid: this.dayCell, onPick: () => this.pickFiles(),
      onPlanWithout: () => this.notToday(), withoutLabel: "Not Today" });
    section.replaceChildren(this.list, this.picker);
    for (const type of ["dragover", "drop"]) {
      section.addEventListener(type, (event) => {
        if (![...(event.dataTransfer?.types ?? [])].includes("Files")) return;
        event.preventDefault();
        if (type === "drop") this.importFiles(event.dataTransfer.files);
      });
    }
    setInterval(() => {
      if (!section.hidden && this.ctx) this.show(this.ctx);
    }, MINUTE_MS);
  }

  show(ctx) {
    this.ctx = ctx;
    const now = this.today();
    const before = this.options;
    const was = this.active;
    const next = upNext(ctx, now);
    const timeline = dayTimeline(ctx, now);
    const projects = projectRows(ctx, now);
    const inbox = inboxNotes(ctx.tree);
    const day = localDay(now);
    const covered = showsPanel({ days: [day], today: day, status: ctx.importStatus, planWithout: planWithoutDay(this.storage) });
    // Redrawing moves the panel, which drops a focus inside it: put it back after.
    const panelHadFocus = this.panel.node.contains(document.activeElement);
    const listHadFocus = this.list.contains(document.activeElement) && !panelHadFocus;
    const scrolled = saveRowScrolls(this.list, ROWS_BOXES, rowsKey);
    // A panel coming up with the focus nowhere takes it; on the list, the list routes its Esc.
    const takes = !this.panel.shown && !this.section.hidden && (!document.activeElement || document.activeElement === document.body);
    this.options = [];
    // Options are numbered in key order (Up next first), whatever the column they sit in; the
    // side column's follow it top to bottom.
    const order = ["next", "day", "projects", "oncall", "inbox"];
    const parts = Object.fromEntries(order.map((part) => [part, []]));
    const register = (part, key, item) => {
      parts[part].push({ key, part, item });
      return parts[part].length - 1;
    };
    const nowColumn = element("div", "today__col today__col--now");
    const dayPart = this.dayPart(ctx, now, timeline, covered ? null : register);
    this.dayCell.replaceChildren(dayPart, this.panel.node);
    this.panel.grid = dayPart;
    this.panel.draw({ shown: covered, lastText: lastImportedText(ctx.importStatus, day, "today") });
    nowColumn.append(this.nowCard(ctx, now), this.dayCell);
    const nextColumn = element("div", "today__col today__col--next");
    nextColumn.append(this.upNextPart(next, register));
    const sideColumn = element("div", "today__col today__col--side");
    // Projects takes the free height; On call and the Inbox keep theirs, the Inbox at the foot.
    sideColumn.append(this.projectsPart(projects, register), this.onCallPart(ctx, now, register), this.inboxPart(inbox, register));
    this.list.replaceChildren(nowColumn, nextColumn, sideColumn);
    restoreRowScrolls(this.list, ROWS_BOXES, rowsKey, scrolled);
    this.options = order.flatMap((part) => parts[part]);
    // Number the nodes now that the order is known.
    const offsets = {};
    order.reduce((at, part) => {
      offsets[part] = at;
      return at + parts[part].length;
    }, 0);
    for (const node of this.list.querySelectorAll("[data-part]")) {
      const index = offsets[node.dataset.part] + Number(node.dataset.at);
      node.id = `today-row-${index}`;
      node.dataset.index = String(index);
    }
    // A row that went (a ticked task) hands the cursor to the next row of its part, else the one above.
    const again = survivorIndex(before.map((option) => option.key), was, this.options.map((option) => option.key),
      (index) => before[index].part === before[was]?.part);
    this.active = Math.max(0, again);
    this.markActive();
    // Keys pressed while the page redraws moved the cursor in the old rows: keep it in view in
    // its part, never by scrolling the page.
    if (listHadFocus) revealInBox(this.list.querySelector(`[data-index="${this.active}"]`), this.list);
    if (panelHadFocus || takes) {
      if (this.panel.shown) this.panel.focus();
      else if (panelHadFocus) this.focus();
    }
  }

  // ---- column 1 ----

  nowCard(ctx, now) {
    const block = nowBlock(ctx, now);
    if (!block) return this.emptyCard(ctx, now);
    const card = element("section", "today-now");
    card.setAttribute("aria-label", block.next ? "Next" : "Now");
    const head = element("div", "today-now__head");
    head.append(element("span", "today-now__label", block.next ? "NEXT" : "NOW"),
      element("span", "today-now__time", `${clock(block.start)}–${clock(block.end)}`),
      element("span", "today-now__left", block.next ? `in ${hoursText(block.start - minuteOf(now))}` : `${hoursText(block.left)} left`));
    const bar = element("div", "today-now__bar");
    const fill = element("div", "today-now__fill");
    // CSSOM, never style="" (the CSP).
    fill.style.setProperty("--done", String(block.next ? 0 : block.elapsed / Math.max(1, block.end - block.start)));
    bar.append(fill);
    const { task, hub, note } = block.entry;
    const meta = element("div", "today-now__meta");
    meta.append([hub?.title, note.id !== hub?.id ? note.title : ""].filter(Boolean).join(" · "));
    if (task.due && task.due < localDay(now)) {
      const days = Math.round((Date.parse(localDay(now)) - Date.parse(task.due)) / 86400000);
      meta.append(" · ", element("span", "today-now__late", `overdue ${days} d`));
    }
    const buttons = element("div", "today-now__buttons");
    buttons.append(
      cardButton("Done", "today-now__button--done", () => this.actions.done?.(task.id, !task.done)),
      cardButton("Open Note", "", () => this.onOpen(note.id)),
      cardButton("+15 min", "", () => this.actions.extend?.(block.session.id)),
    );
    card.append(head, bar, element("h2", `today-now__title${task.done ? " today-now__title--done" : ""}`, task.title), meta, buttons);
    return card;
  }

  emptyCard(ctx, now) {
    const card = element("section", "today-now today-now--empty");
    card.setAttribute("aria-label", "Now");
    card.append(element("span", "today-now__label today-now__label--empty", "NOTHING PLANNED"),
      element("h2", "today-now__title", restIsFree(ctx, now) ? "The rest of today is free" : `${weekdayName(now)} is clear.`));
    const next = ctx.meetings ? nextMeeting(ctx.tree, ctx.meetings, now) : null;
    const due = upNext(ctx, now).filter((item) => item.kind === "task").length;
    const line = element("p", "today-now__meta");
    if (next) line.append(`Next: ${shortTitle(next.note, next.meeting)}, ${whenText(next.meeting, now)}. `);
    if (due) {
      const plan = element("button", "today-now__link", `${due} item${due === 1 ? " is" : "s are"} up next — plan the day`);
      plan.type = "button";
      // The page is one focus stop (as the card's buttons): a redraw would drop a focus here.
      plan.tabIndex = -1;
      plan.addEventListener("click", () => this.moveTo(0));
      line.append(plan);
    }
    card.append(line);
    return card;
  }

  /** The day's rows; register null while the Import panel greys it (no row is an option then). */
  dayPart(ctx, now, { rows }, register) {
    const part = element("section", "today-day");
    part.setAttribute("role", "group");
    const heading = element("h2", "today__heading", dayText(localDay(now), { today: now }));
    heading.id = "today-heading-day";
    part.setAttribute("aria-labelledby", heading.id);
    heading.append(element("span", "today__detail", freeLeftText(freeLeft(ctx, now))));
    // The rows scroll under the heading (spec 077: the page fits the window).
    const list = element("div", "today__rows today-day__rows");
    part.append(heading, list);
    if (!rows.length) list.append(element("p", "today__empty", "Nothing on the calendar today"));
    for (const row of rows) {
      const classes = ["today-day__row", `today-day__row--${row.kind}`, row.past && "today-day__row--past",
        row.current && "today-day__row--current", row.muted && "today-day__row--muted"].filter(Boolean).join(" ");
      const node = element("div", classes);
      const title = element("span", "today-day__title");
      if (row.kind === "task") title.append(element("span", "today-day__box", row.done ? "☑" : "☐"), " ");
      title.append(row.title);
      if (row.current && row.kind === "task") title.append(element("span", "today-day__detail", " · now"));
      else if (row.detail) title.append(element("span", "today-day__detail", ` · ${row.detail}`));
      node.append(element("span", "today-day__time", row.time || "—"), title);
      list.append(register ? this.option(node, register("day", row.key, row), "day") : node);
    }
    return part;
  }

  // ---- column 2 ----

  /** Up next's chosen tab: the one remembered (a tab gone empty stays chosen), else, as with a
   *  stored "all" from before, the first with items as last drawn. */
  get upNextTab() {
    let key = null;
    try {
      key = this.storage?.getItem(UP_NEXT_TAB_STORE) ?? null;
    } catch {
      // Storage off: the default tab.
    }
    return openingTab(key, this.upNextCounts ?? {}, UP_NEXT_TABS);
  }

  /** < >, or a click on a tab: Up next shows that group, and the cursor goes to its first row. */
  chooseTab(key) {
    try {
      this.storage?.setItem(UP_NEXT_TAB_STORE, key);
    } catch {
      // Not remembered; the tab still shows.
    }
    if (this.ctx) this.show(this.ctx);
    const first = this.options.findIndex((option) => option.part === "next");
    if (first >= 0) this.moveTo(first);
    this.focus();
  }

  upNextPart(allItems, register) {
    const countOf = (key) => allItems.filter((item) => item.group === key).length;
    const counts = { ...tabCounts(UP_NEXT_GROUPS.map(({ key }) => ({ key, count: countOf(key) }))), [QUESTIONS_TAB.key]: countOf(QUESTIONS_TAB.key) };
    this.upNextCounts = counts;
    const chosen = this.upNextTab;
    // A tab shows its rows alone, under no subheading.
    const items = allItems.filter((item) => item.group === chosen);
    const part = element("section", "today-next");
    part.setAttribute("role", "group");
    const heading = element("h2", "today-next__heading", "Up Next");
    heading.id = "today-heading-next";
    part.setAttribute("aria-labelledby", heading.id);
    const ranked = allItems.filter((item) => item.group !== "follow");
    heading.append(element("span", "today__detail", `ranked across every project · ${ranked.length}`), this.planWeekButton());
    part.append(heading, taskTabs({ chosen, counts, tabs: UP_NEXT_TABS, label: "Up next: task groups", onChoose: (key) => this.chooseTab(key) }));
    const rows = element("div", "today-next__rows");
    if (!items.length) {
      rows.append(element("p", "today__empty", allItems.length ? "Nothing here" : "Nothing urgent: nothing overdue, due soon or waiting on you."));
    }
    rows.append(...items.map((item) => this.upNextRow(item, register)));
    part.append(rows);
    return part;
  }

  /** Plan the Week ↗: the Week page, as g w. Mouse only, like the Now card's buttons (the page
   *  is one focus stop). */
  planWeekButton() {
    const button = element("button", "today-next__plan", "Plan the Week ↗");
    button.type = "button";
    button.tabIndex = -1;
    button.title = "Open the Week (g w)";
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      this.actions.planWeek?.();
    });
    return button;
  }

  upNextRow(item, register) {
    const node = element("div", `today-next__row today-next__row--${item.reasonKind}`);
    const title = element("span", "today-next__title", item.title);
    // A story's step ("US1 · Build"): two steps of one story share its title.
    if (item.chip) title.append(" ", chip(item.chip.text, item.chip.tone));
    if (item.detail) title.append(element("span", "today-next__detail", ` · ${item.detail}`));
    const glyph = element("span", "today-next__glyph", item.glyph);
    // A follow-up's → opens Followed up… (onClick reads data-action).
    if (item.kind === "followup") {
      glyph.classList.add("today-next__glyph--action");
      glyph.dataset.action = "done";
      glyph.title = "Followed up… (Space)";
    }
    // A late task's "was due Tue" is quiet text, never a red chip (spec 057); the rest are chips.
    const reason = item.reasonKind === "overdue" ? element("span", "today-next__was", item.reason)
      : chip(item.reason.toUpperCase(), toneOf(item.reasonKind));
    node.append(reason, glyph,
      title, element("span", "today-next__estimate", item.estimate || ""),
      element("span", `today-next__place${item.placed ? " today-next__place--placed" : ""}`, item.place));
    return this.option(node, register("next", item.key, item), "next");
  }

  // ---- column 3 ----

  /** This week's rota: a row per name ("Primary · Tom Reyes"); none: nothing shows. */
  onCallPart({ onCall, tree }, now, register) {
    const part = element("section", "today-oncall");
    const entries = onCall?.of(localDay(now)) ?? [];
    part.hidden = !entries.length;
    if (!entries.length) return part;
    part.setAttribute("role", "group");
    const heading = element("h2", "today__heading", "On Call This Week");
    heading.id = "today-heading-oncall";
    part.setAttribute("aria-labelledby", heading.id);
    part.append(heading);
    for (const { role, name } of entries) {
      for (const { text, person } of cellPeople(tree, name)) {
        const node = element("div", "today-oncall__row");
        node.append(element("span", "today-oncall__role", role), element("span", person ? "today-oncall__name" : "today-oncall__name today-oncall__name--text", person?.title ?? text));
        // A name not in People opens the rota instead.
        const item = person ? { id: person.id, kind: "person" } : { id: null, kind: "oncall" };
        part.append(this.option(node, register("oncall", `oncall:${role}:${text}`, item), "oncall"));
      }
    }
    return part;
  }

  projectsPart(projects, register) {
    const part = element("section", "today-projects");
    part.setAttribute("role", "group");
    const heading = element("h2", "today__heading", "Projects");
    heading.id = "today-heading-projects";
    part.setAttribute("aria-labelledby", heading.id);
    heading.append(element("span", "today__detail", "latest status"));
    const list = element("div", "today__rows today-projects__rows");
    part.append(heading, list);
    if (!projects.length) list.append(element("p", "today__empty", "No live projects"));
    for (const row of projects) {
      const node = element("div", `today-projects__row${row.health === "on_hold" ? " today-projects__row--hold" : ""}`);
      const top = element("div", "today-projects__top");
      top.append(element("span", "today-projects__title", row.title));
      if (row.label !== "—") top.append(chip(row.label.toUpperCase(), toneOf(row.health), { dot: true }));
      const line = element("div", "today-projects__line");
      if (row.stale && row.health !== "on_hold") {
        line.append(element("span", "today-projects__dot", "● "),
          row.never ? "No status yet · " : `No update for ${row.age} d · `, element("span", "today-projects__log", "log one"));
      } else if (row.line) {
        line.append(row.line, element("span", "today-projects__day", ` · ${dayText(row.day, { today: this.today() })}`));
      }
      node.append(top, line);
      list.append(this.option(node, register("projects", `project:${row.id}`, { id: row.id, kind: "project", stale: row.stale }), "projects"));
    }
    return part;
  }

  inboxPart(notes, register) {
    const part = element("section", "today-inbox");
    part.setAttribute("role", "group");
    const heading = element("h2", "today__heading", "Inbox");
    heading.id = "today-heading-inbox";
    part.setAttribute("aria-labelledby", heading.id);
    heading.append(element("span", "today__detail", String(notes.length)));
    if (notes.length && this.actions.fileAll) {
      const file = element("button", "today__file-all", "File All…");
      file.type = "button";
      file.tabIndex = -1;
      file.title = "Go through the Inbox one note at a time (F)";
      file.addEventListener("click", (event) => {
        event.stopPropagation();
        this.actions.fileAll();
      });
      heading.append(file);
    }
    const list = element("div", "today__rows today-inbox__rows");
    part.append(heading, list);
    if (!notes.length) list.append(element("p", "today__empty", "Inbox is empty"));
    for (const note of notes) {
      list.append(this.option(element("div", "today-inbox__row", note.title), register("inbox", `note:${note.id}`, { id: note.id, kind: "note" }), "inbox"));
    }
    return part;
  }

  // ---- the import ----

  /** i, or the panel's Import a file…: the browser's file picker, .ics only, several at once. */
  pickFiles() {
    this.picker.click();
  }

  importFiles(files) {
    this.actions.importCalendar?.(files);
  }

  /** Not today: no panel for the rest of today in this browser, here and on the Week. */
  notToday() {
    setPlanWithout(this.storage, localDay(this.today()));
    if (this.ctx) this.show(this.ctx);
    this.focus();
  }

  // ---- the listbox ----

  option(node, at, part) {
    node.setAttribute("role", "option");
    node.dataset.part = part;
    node.dataset.at = String(at);
    return node;
  }

  onClick(event) {
    const node = event.target.closest?.("[role=option]");
    if (!node) return;
    this.moveTo(Number(node.dataset.index));
    this.focus();
    this.run(event.target.closest?.("[data-action]")?.dataset.action ?? "open");
  }

  onKey(event) {
    const action = todayAction(event);
    if (!action) return;
    // Enter and Space on the panel's buttons are the buttons' own.
    if (event.target !== this.list && event.target.closest?.("button") && (action === "open" || action === "done")) return;
    event.preventDefault();
    event.stopPropagation();
    const last = this.options.length - 1;
    switch (action) {
      case "next": return this.moveTo(Math.min(this.active + 1, last));
      case "previous": return this.moveTo(Math.max(this.active - 1, 0));
      case "first": return this.moveTo(0);
      case "last": return this.moveTo(last);
      case "nextSection": return this.moveTo(this.partStart(1));
      case "previousSection": return this.moveTo(this.partStart(-1));
      case "nextColumn": return this.moveTo(this.columnStep(1));
      case "previousColumn": {
        // From the leftmost column (or stacked) h does nothing.
        const to = this.columnStep(-1);
        return to === this.active ? undefined : this.moveTo(to);
      }
      // Esc with the panel over the day closes it (as Not today), not the page behind.
      case "leave": return this.panel.shown ? this.notToday() : this.onLeave();
      case "pending": return undefined;
      case "nextTab": return this.chooseTab(stepTab(this.upNextTab, 1, UP_NEXT_TABS));
      case "previousTab": return this.chooseTab(stepTab(this.upNextTab, -1, UP_NEXT_TABS));
      case "fileAll": return this.actions.fileAll?.();
      case "import": return this.pickFiles();
      default: return this.run(action);
    }
  }

  /** What a key or a click asks of the active row. */
  run(action) {
    const option = this.options[this.active];
    const item = option?.item;
    if (!item) return undefined;
    const taskId = item.taskId;
    switch (action) {
      case "open":
        if (item.kind === "suggest") return this.actions.log?.();
        if (item.kind === "oncall") return this.actions.onCall?.();
        if (item.kind === "pending") return this.actions.toFile?.();
        return item.id !== null && item.id !== undefined ? this.onOpen(item.id) : undefined;
      case "done":
        if (item.questionId) return this.actions.answer?.(item.questionId);
        // A follow-up isn't ticked: it is logged (closed, or followed up again).
        if (item.kind === "followup") return this.actions.followedUp?.(taskId);
        return taskId ? this.actions.done?.(taskId, !(item.done ?? false)) : undefined;
      case "closeFollowUp": return item.kind === "followup" ? this.actions.closeFollowUp?.(taskId) : undefined;
      case "followUpAgain": return item.kind === "followup" ? this.actions.followUpAgain?.(taskId) : undefined;
      // A follow-up is someone else's work: nothing of mine to place.
      case "schedule": return taskId && item.kind !== "followup" ? this.actions.schedule?.(taskId) : undefined;
      case "delegate": return taskId ? this.actions.delegate?.(taskId) : undefined;
      case "snooze": return taskId ? this.actions.snooze?.(taskId) : undefined;
      default: return undefined;
    }
  }

  partStart(direction) {
    const here = this.options[this.active]?.part;
    const starts = this.options.map((option, index) => index)
      .filter((index) => index === 0 || this.options[index - 1].part !== this.options[index].part);
    if (here === undefined) return this.active;
    if (direction > 0) return starts.find((index) => index > this.active) ?? this.active;
    return starts.filter((index) => index < this.active).pop() ?? this.active;
  }

  /** h l: the row beside in the next (1) or previous (-1) column, nearest in height. Under
   * 1400 px the columns stack (today.css draws them display: contents, so they have no box):
   * nothing is beside, and h l stay put rather than go up or down. */
  columnStep(direction) {
    const columns = [...this.list.querySelectorAll(":scope > .today__col")].map((node) => node.getBoundingClientRect());
    if (!sideBySide(columns)) return this.active;
    const nodes = new Map([...this.list.querySelectorAll("[role=option]")].map((node) => [Number(node.dataset.index), node]));
    const rows = this.options.map((option, index) => ({ column: PART_COLUMNS[option.part] ?? 0,
      top: nodes.get(index)?.getBoundingClientRect().top ?? 0 }));
    return columnTarget(rows, this.active, direction);
  }

  moveTo(index) {
    if (index < 0 || index >= this.options.length) return;
    this.active = index;
    this.markActive({ reveal: true });
  }

  activeItem() {
    return this.options[this.active]?.item ?? null;
  }

  /** Only a move by a key or a click scrolls the row into view: the page's first draw or a
   * redraw leaves its scroll be (spec 047). */
  markActive({ reveal = false } = {}) {
    const nodes = [...this.list.querySelectorAll("[role=option]")];
    for (const node of nodes) node.setAttribute("aria-selected", String(Number(node.dataset.index) === this.active));
    const node = nodes.find((each) => Number(each.dataset.index) === this.active);
    if (node) {
      this.list.setAttribute("aria-activedescendant", node.id);
      if (reveal) node.scrollIntoView?.({ block: "nearest" });
    } else {
      this.list.removeAttribute("aria-activedescendant");
    }
    this.onCursor();
  }

  focus() {
    this.list.focus({ preventScroll: true });
  }
}

function minuteOf(now) {
  return now.getHours() * 60 + now.getMinutes();
}

function weekdayName(now) {
  return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][now.getDay()];
}

function cardButton(text, className, run) {
  const node = element("button", `today-now__button ${className}`.trim(), text);
  node.type = "button";
  node.tabIndex = -1;
  node.addEventListener("click", (event) => {
    event.stopPropagation();
    run();
  });
  return node;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
