// The Week page's Plan (in the main window, &week; static/js/week/week-page.js holds it): a
// week of meetings and task blocks with each day's capacity and what is due, the tray of tasks
// to plan onto it, and the Outlook import: a calendar file (.ics) picked (i) or dropped. While
// today's calendar isn't imported, the week holding today greys out under the Import panel
// (import-panel.js, import-state.js) until a file comes in or Plan without it (Esc) is chosen. It
// loads what it shows from the server and tells the other windows what it changed (connection/changes.js); a note opens in the note window
// (openNote); a task's own page opens over its dashboard here (openTask, the block menu).
//
//   const page = new CalendarPage({ root, bar, side, week, api: { notes, meetings, tasks, calendar,
//                                   plan?, time? }, changes, openNote(id), openTask?(id), isShown(),
//                                   today, onMove?(days), onDrawn?() });
//     onMove: the week page moves the week (days: -7, 7, or 0 for this one); without it the
//             page has its own ‹ Today › in its bar
//   page.show() / page.focus()      when its page comes into view (loads it the first time)
//   page.focusTray() / page.focusCalendar()   gt / gc
//   page.setMonday(day)             show that week
//   page.data, page.settings, page.days()    what it shows (the week page's summary);
//                                   settings.off: the days off (week/capacity.js timeOffDays),
//                                   settings.offBlocks: the time blocks off (timeOffBlocks),
//                                   the shown week's from /api/time/week's pto
// Its keys work while the focus is inside root (calendar-keys.js).
//
// What the pointer does (week-model.js, grid-view.js, drag.js):
//   drag a task from the list     a block of it there, 30 minutes (another each time)
//   drag a block                  moves it (another day too); a meeting from "all day" gets a time
//   drag a block's bottom edge    makes it longer or shorter (15-minute steps)
//   click a block (or right-click)  its menu: open, done, edit time, remove / cancel
//   click an empty slot           New… at that time: a meeting, or Time Off or Sick (the hours
//                                 to the day's end); the all-day row too (a whole day)
//   drag Time Off or Sick         from the tray's Days Off: a whole day on a day's head or
//                                 all-day row; on a time, a block from there to the day's end
//                                 (spec 073), moved and resized as other blocks; Undo (u)
//   click a day off's chip        its menu: Edit… (the same dialog), Remove
//   click a day off's block       its menu: Edit… (Starts and Ends), Remove; Undo (u) after a
//                                 drop, a move or a Remove puts it back
import { NoteTree } from "../notes/tree-model.js";
import { Meetings } from "../meetings/meetings-model.js";
import { Tasks } from "../tasks/tasks-model.js";
import { addDays, dateOf, localDay, whenText } from "../meetings/meeting-days.js";
import { weekRange } from "../ui/dates.js";
import { groupForKind, isArchived, isHub } from "../notes/hub-groups.js";
import { formDialog, confirmDialog } from "../ui/dialog.js";
import { openMenu } from "../ui/menu.js";
import { calendarAction } from "./calendar-keys.js";
import { ImportPanel } from "./import-panel.js";
import { hasError, lastImportedText, quietNote, showsPanel, uploadText } from "./import-state.js";
import { ONLY_CALENDAR_FILES, calendarPicker, planWithoutDay, setPlanWithout, uploadCalendarFiles } from "./import-upload.js";
import { trackDrag } from "./drag.js";
import { GridView } from "./grid-view.js";
import { TaskSidebar } from "./task-sidebar.js";
import { DAY_MINUTES, DEFAULT_LENGTH, STEP, calendarBlocks, clock, shownDays, snap, weekDays, weekOf } from "./week-model.js";
import { Plan } from "../plan/plan-model.js";
import { dayCapacity, dayOff, firstFreeSlot, isWorkingDay, offChip, timeOffBlocks, timeOffDays } from "../week/capacity.js";
import { dueChips } from "../week/tray-model.js";
import { dayText } from "../ui/dates.js";
import { OFF_KINDS, blockRefusal, dayEndMinute, dropRefusal, entryFor, hoursToDayEnd, hoursValue, loggedText, movedText, newestEntry, offName,
  offTimes, parseHours } from "../week/time-off-model.js";

// Blocks are read this far ahead of today too: how much of a task is placed already.
const PLACED_AHEAD_DAYS = 60;

const START_HOUR = 7;
const SHORTEST = STEP;

export class CalendarPage {
  constructor({ root, bar, side, week, api, changes, openNote = () => {}, openTask = null, isShown = () => true, today = () => new Date(),
                location = window.location, onMove = null, onDrawn = () => {}, storage = window.localStorage }) {
    this.onMove = onMove;
    this.onDrawn = onDrawn;
    this.settings = {};
    this.root = root;
    this.openNoteIn = openNote;
    this.openTask = openTask;
    this.isShown = isShown;
    this.started = false;
    this.api = api;
    this.changes = changes;
    this.today = today;
    this.monday = weekOf(localDay(today()));
    this.weekend = false;
    this.selected = null;
    this.data = { tree: new NoteTree(), meetings: new Meetings(), tasks: new Tasks(), sessions: [], pending: [], plan: new Plan() };
    this.blocks = [];
    this.status = null;
    // The settings' time_off entries (ids, hours a day, notes) and the last drop's (a day off
    // block's move or Remove too) Undo: { text, title, kind, day, id?, run }.
    this.timeOff = [];
    this.undo = null;
    this.location = location;
    this.storage = storage;
    this.bar = this.makeBar(bar);
    this.side = new TaskSidebar(side, {
      onTaskDown: (entry, event) => this.dragTask(entry, event),
      onToggle: (entry) => this.run(this.setDone(entry.task.id, !entry.task.done)),
      onOpen: (entry) => this.run(this.openNote(entry.note.id)),
      onFile: (ids, hubId, after) => this.run(this.file(ids, hubId).then(() => this.side.focusPending(after))),
      onIgnore: (ids, after) => this.run(this.ignore(ids).then(() => this.side.focusPending(after))),
      onFilter: () => this.drawSide(),
      onOffDown: (kind, event) => this.dragOff(kind, event),
    });
    this.grid = new GridView(week, {
      onBlockDown: (block, event, part) => this.blockDown(block, event, part),
      onSlotClick: (day, minute) => this.run(this.newMeetingAt(day, snap(minute - STEP / 2))),
      onBlockMenu: (block, node) => this.blockMenu(block, node),
      onChip: (chip) => this.run(this.openNote(chip.noteId)),
      onFocusLost: () => this.focus(),
      onAllDayClick: (day) => this.run(this.newMeetingAt(day, null)),
      onOffChip: (day, node) => this.offMenu(day, node),
    });
    this.weekNode = week;
    // The panel shares the week's grid cell (css/import-panel.css), over it.
    this.panel = new ImportPanel({ cell: week.parentElement ?? root, grid: week, onPick: () => this.pickFiles(),
      onPlanWithout: () => this.planWithout() });
    root.addEventListener("keydown", (event) => this.onKey(event));
    changes.listen((message) => {
      if (message.type === "changed" && this.started) this.run(this.load());
    });
    for (const type of ["dragover", "drop"]) {
      root.addEventListener(type, (event) => {
        if (![...(event.dataTransfer?.types ?? [])].includes("Files")) return;
        event.preventDefault();
        if (type === "drop") this.run(this.uploadFiles(event.dataTransfer.files));
      });
    }
  }

  async start() {
    this.started = true;
    await this.load();
    this.grid.scrollToMinute(START_HOUR * 60);
  }

  /** Its page came into view: loaded the first time, read again after. */
  show() {
    if (!this.started) this.run(this.start());
    else this.run(this.load());
  }

  /** The page's focus: the Import panel's while it greys the grid, so its Esc reaches it. */
  focus() {
    if (this.panel.shown) this.panel.focus();
    else this.root.focus({ preventScroll: true });
  }

  /** gt: the tray's task under the focus, else its first. */
  focusTray() {
    this.side.focusRow(0) || this.root.focus({ preventScroll: true });
  }

  /** gc: the chosen block, else the first shown; the panel's Import a file… while it greys the grid. */
  focusCalendar() {
    if (this.panel.shown) return this.panel.focus();
    const keys = this.blockOrder();
    const key = keys.includes(this.selected) ? this.selected : keys[0];
    if (key === undefined) return this.focus();
    this.select(key);
    return this.grid.blockNodeFor(key)?.focus({ preventScroll: true });
  }

  /** j / k: the next or previous task in the tray, or block in the calendar, as the focus is. */
  move(step) {
    if (this.side.focusedTask() !== null) return this.side.focusRow(step);
    if (this.panel.shown) return undefined;
    const keys = this.blockOrder();
    if (!keys.length) return undefined;
    const at = keys.indexOf(this.grid.focusedKey() ?? this.selected);
    const key = keys[at < 0 ? 0 : Math.max(0, Math.min(keys.length - 1, at + step))];
    this.select(key);
    return this.grid.blockNodeFor(key)?.focus({ preventScroll: true });
  }

  /** The keys of the blocks drawn, by day then time (all day first). */
  blockOrder() {
    return this.blocks.filter((block) => this.grid.blockNodeFor(block.key))
      .sort((a, b) => a.day.localeCompare(b.day) || Number(a.timed) - Number(b.timed) || (a.start ?? 0) - (b.start ?? 0))
      .map((block) => block.key);
  }

  // ---- loading and drawing ----------------------------------------------------------

  setMonday(monday) {
    this.monday = monday;
    this.selected = null;
    if (this.started) this.run(this.load());
  }

  days() {
    return weekDays(this.monday);
  }

  async load() {
    const days = weekDays(this.monday);
    const today = localDay(this.today());
    const first = days[0] < today ? days[0] : today;
    const ahead = localDay(addDays(dateOf(today), PLACED_AHEAD_DAYS));
    const last = days[6] > ahead ? days[6] : ahead;
    const [notes, meetings, tasks, sessions, pending, status, plan, time, report] = await Promise.all([
      this.api.notes.list(), this.api.meetings.list(), this.api.tasks.list(),
      this.api.tasks.sessions(first, last), this.api.calendar.pending(), this.api.calendar.status(),
      this.api.plan?.list() ?? undefined, this.api.time?.settings().catch(() => null) ?? null,
      this.api.time?.week(this.monday).catch(() => null) ?? null,
    ]);
    this.data = { tree: new NoteTree(notes), meetings: new Meetings(meetings), tasks: new Tasks(tasks), sessions, pending,
      plan: new Plan(plan) };
    // The days off replace Today's upcoming holidays here, so a past week shows its own.
    this.settings = { ...(time?.settings ?? {}), off: timeOffDays(time, report?.pto ?? null, days),
      offBlocks: timeOffBlocks(time, report?.pto ?? null, days) };
    this.timeOff = time?.time_off ?? [];
    this.status = status;
    this.draw();
  }

  draw() {
    const days = weekDays(this.monday);
    this.blocks = calendarBlocks({ ...this.data, off: this.settings.offBlocks }, days);
    const shown = shownDays(days, this.blocks, this.weekend, localDay(this.today()));
    const now = this.today();
    const capacity = Object.fromEntries(shown.filter((day) => isWorkingDay(day, this.settings))
      .map((day) => [day, dayCapacity(this.data, day, this.settings)]));
    const off = Object.fromEntries(shown.map((day) => [day, dayOff(day, this.settings)]).filter(([, each]) => each)
      .map(([day, each]) => [day, { ...offChip(each), whole: each.whole, kind: each.kind, id: each.id, timed: each.timed }]));
    this.grid.draw({ days: shown, blocks: this.blocks, today: localDay(now), now: now.getHours() * 60 + now.getMinutes(),
      selected: this.selected, capacity, chips: dueChips(this.data, days), off });
    if (this.bar.week) this.bar.week.textContent = weekLabel(days);
    this.bar.weekend.setAttribute("aria-pressed", String(this.weekend));
    // Off, a weekend day still shows when something is on it; on, both always show.
    this.bar.weekend.textContent = this.weekend ? "Hide Weekend" : "Show Weekend";
    this.drawStatus();
    this.drawImport(days);
    this.drawSide();
    this.onDrawn();
  }

  drawImport(days = weekDays(this.monday)) {
    const today = localDay(this.today());
    const planWithout = this.planWithoutDay();
    const active = document.activeElement;
    const gridHadFocus = this.weekNode.contains(active);
    const panelHadFocus = this.panel.node.contains(active);
    // The page on screen with the focus on it or nowhere: a panel that comes up takes it.
    const takes = !this.panel.shown && this.isShown() && (this.root.contains(active) || !active || active === document.body);
    this.panel.draw({ shown: showsPanel({ days, today, status: this.status, planWithout }),
      lastText: lastImportedText(this.status, today) });
    this.bar.note.textContent = quietNote({ status: this.status, today, planWithout });
    // The grid went inert under the focus, or the panel hid with the focus in it (an import
    // from its own button): the page keeps it, so its keys (and the Plan tab's g t) still work.
    if (this.panel.shown ? gridHadFocus || takes : panelHadFocus) this.focus();
  }

  planWithoutDay() {
    return planWithoutDay(this.storage);
  }

  /** Plan without it: no panel for the rest of today in this browser; tomorrow it is back. */
  planWithout() {
    setPlanWithout(this.storage, localDay(this.today()));
    this.drawImport();
    this.focus();
  }

  drawSide() {
    this.side.draw({ tree: this.data.tree, tasks: this.data.tasks, sessions: this.data.sessions, pending: this.data.pending,
      hubs: liveHubs(this.data.tree), today: localDay(this.today()), monday: this.monday, plan: this.data.plan });
  }

  // A message replaces the last drop's Undo; without one, the Undo stays (a redraw keeps it).
  drawStatus(message = "") {
    const status = this.status;
    if (message) this.undo = null;
    // Not imported, the panel (or the quiet note once planned without) says so.
    const text = message || this.undo?.text || (status?.imported_today ? "Calendar imported today" : "");
    this.bar.status.replaceChildren(text);
    if (!message && this.undo) {
      const undo = element("button", "cal-button cal-bar__undo", "Undo");
      Object.assign(undo, { type: "button", title: this.undo.title ?? "Remove the day off just logged (u)" });
      undo.addEventListener("click", () => this.run(this.undoDrop()));
      this.bar.status.append(" ", undo);
    }
    this.bar.status.classList.toggle("cal-bar__status--due", hasError(text));
  }

  makeBar(bar) {
    const make = (text, title, onClick) => {
      const node = element("button", "cal-button", text);
      Object.assign(node, { type: "button", title });
      node.addEventListener("click", onClick);
      return node;
    };
    const week = element("h1", "cal-bar__week");
    const weekend = make("Show Weekend", "Show or hide Saturday and Sunday (w)", () => this.toggleWeekend());
    const picker = calendarPicker((files) => this.run(this.uploadFiles(files)));
    this.picker = picker;
    const importButton = make("Import", "Import a calendar file (.ics) saved from Outlook (i)", () => this.pickFiles());
    const status = element("span", "cal-bar__status");
    status.setAttribute("role", "status");
    const note = element("span", "cal-bar__note");
    // Held by the week page, the week's own controls are its; alone, the page has them.
    const navigation = this.onMove ? [] : [
      make("‹", "The week before ([)", () => this.moveWeek(-7)),
      make("Today", "This week (t)", () => this.goToday()),
      make("›", "The week after (])", () => this.moveWeek(7)),
      week];
    bar.replaceChildren(
      ...navigation, weekend, importButton, picker, status, note,
    );
    return { week: this.onMove ? null : week, weekend, status, note };
  }

  // ---- the week ---------------------------------------------------------------------

  moveWeek(days) {
    if (this.onMove) return this.onMove(days);
    this.monday = localDay(addDays(dateOf(this.monday), days));
    this.selected = null;
    this.run(this.load());
  }

  goToday() {
    if (this.onMove) return this.onMove(0);
    this.monday = weekOf(localDay(this.today()));
    this.run(this.load());
  }

  toggleWeekend() {
    this.weekend = !this.weekend;
    this.draw();
  }

  // ---- dragging -----------------------------------------------------------------------

  dragTask(entry, down) {
    const title = entry.task.title;
    let target = null;
    trackDrag(down, {
      onMove: (event) => {
        const slot = this.grid.slotAt(event.clientX, event.clientY);
        if (!slot) {
          target = null;
          return this.grid.hideGhost();
        }
        const start = Math.min(snap(slot.minute - DEFAULT_LENGTH / 2), DAY_MINUTES - DEFAULT_LENGTH);
        target = { day: slot.day, start, end: start + DEFAULT_LENGTH };
        return this.grid.showGhost(slot.day, target.start, target.end, title);
      },
      onDrop: () => {
        this.grid.hideGhost();
        if (target) this.run(this.addBlock(entry.task.id, target));
      },
      onClick: () => this.run(this.openNote(entry.note.id)),
      onCancel: () => this.grid.hideGhost(),
    });
  }

  blockDown(block, down, part) {
    const grabbed = this.grid.slotAt(down.clientX, down.clientY);
    const offset = block.timed && grabbed ? grabbed.minute - block.start : DEFAULT_LENGTH / 2;
    const length = block.timed ? block.end - block.start : DEFAULT_LENGTH;
    let target = null;
    trackDrag(down, {
      onMove: (event) => {
        const slot = this.grid.slotAt(event.clientX, event.clientY);
        if (!slot) {
          target = null;
          return this.grid.hideGhost();
        }
        if (part === "end") {
          const end = Math.min(DAY_MINUTES, Math.max(block.start + SHORTEST, snap(slot.minute)));
          target = { day: block.day, start: block.start, end };
        } else {
          const start = Math.max(0, Math.min(snap(slot.minute - offset), DAY_MINUTES - length));
          target = { day: slot.day, start, end: start + length };
        }
        return this.grid.showGhost(target.day, target.start, target.end, block.title);
      },
      onDrop: () => {
        this.grid.hideGhost();
        if (target) this.run(this.placeBlock(block, target));
      },
      onClick: () => this.blockMenu(block, this.grid.blockNodeFor(block.key)),
      onCancel: () => this.grid.hideGhost(),
    });
  }

  async addBlock(taskId, { day, start, end }) {
    await this.api.tasks.addSession(taskId, day, clock(start), clock(end));
    await this.changed(["tasks"]);
  }

  async placeBlock(block, { day, start, end }) {
    if (block.kind === "off") return this.moveOff(block, { day, start, end });
    if (block.kind === "task") await this.api.tasks.moveSession(block.id, day, clock(start), clock(end));
    else if (block.kind === "meeting") await this.api.meetings.update(block.id, day, clock(start), clock(end));
    await this.changed(["tasks", "meetings"]);
  }

  /** s: the task's estimate (or 30 min) in the first free slot from now on, before its due day. */
  async schedule(taskId) {
    const task = this.data.tasks.get(taskId);
    if (!task) return;
    const now = this.today();
    const day = localDay(now);
    const length = task.estimate_min || DEFAULT_LENGTH;
    const until = task.due && task.due >= day ? task.due : "";
    const slot = firstFreeSlot(this.data, { length, from: { day, minute: now.getHours() * 60 + now.getMinutes() }, until,
      settings: this.settings });
    if (!slot) {
      this.say(`No free ${length} min${until ? " before it is due" : " in the next two weeks"} for "${task.title}"`);
      return;
    }
    await this.api.tasks.addSession(taskId, slot.day, clock(slot.start), clock(slot.end));
    await this.changed(["tasks"]);
    this.say(`"${task.title}" placed ${whenText({ day: slot.day, time: clock(slot.start), end_time: clock(slot.end) })}`);
  }

  // ---- a block's menu -------------------------------------------------------------------

  blockMenu(block, node) {
    if (!node) return;
    this.select(block.key);
    const entries = block.kind === "task" ? [
      { label: "Open Its Note", run: () => this.stayOn(block, this.openNote(block.noteId)) },
      ...(this.openTask ? [{ label: "Open Task", run: () => this.openTask(block.taskId) }] : []),
      { label: block.done ? "Open It Again" : "Mark Done", run: () => this.stayOn(block, this.setDone(block.taskId, !block.done)) },
      { label: "Edit Time…", run: () => this.run(this.editTime(block)) },
      "separator",
      { label: "Remove from Calendar", danger: true, run: () => this.stayOn(block, this.removeBlock(block)) },
    ] : block.kind === "meeting" ? [
      { label: "Open the Meeting", run: () => this.stayOn(block, this.openNote(block.noteId)) },
      ...(this.data.meetings.get(block.id).join_url ? [{ label: "Join ↗", run: () => this.stayOn(block, window.open(this.data.meetings.get(block.id).join_url, "_blank", "noopener")) }] : []),
      { label: "Edit Time…", run: () => this.run(this.editTime(block)) },
      "separator",
      block.cancelled ? { label: "Not Cancelled", run: () => this.stayOn(block, this.cancelMeeting(block, false)) }
        : { label: "Cancel the Meeting", danger: true, run: () => this.run(this.cancelMeeting(block, true)) },
    ] : block.kind === "off" ? [
      { label: "Edit…", run: () => this.run(this.editOffBlock(block)) },
      "separator",
      { label: "Remove", danger: true, run: () => this.stayOn(block, this.removeOffBlock(block)) },
    ] : [
      { label: "File It…", run: () => this.side.show("file") },
      { label: "Don't Import", danger: true, run: () => this.stayOn(block, this.ignore([block.id])) },
    ];
    // The week redraws when the window regains focus or another window changes something.
    openMenu(node, entries, { label: block.title, fallbackFocus: () => this.focusBlock(block) });
  }

  select(key) {
    this.selected = key;
    for (const node of document.querySelectorAll(".cal-block--selected")) node.classList.remove("cal-block--selected");
    this.grid.blockNodeFor(key)?.classList.add("cal-block--selected");
  }

  // A menu's choice removes the menu, so the focus is on the page body when a dialog opens:
  // without this it would stay there once the dialog closes. The block may have been redrawn.
  focusBlock(block) {
    (this.grid.blockNodeFor(block.key) ?? this.root).focus({ preventScroll: true });
  }

  // A menu choice with no dialog: the menu took the focus with it, so the block gets it now and
  // again once the choice is done (the calendar, if it removed the block). The second time only
  // when nothing else took the focus meanwhile.
  stayOn(block, work) {
    this.focusBlock(block);
    this.run(Promise.resolve(work).finally(() => {
      const active = document.activeElement;
      if (!active || active === document.body) this.focusBlock(block);
    }));
  }

  editTime(block) {
    return formDialog({
      title: `When is "${block.title}"?`,
      fallbackFocus: () => this.focusBlock(block),
      fields: [
        { key: "day", label: "Date", type: "date", value: block.day },
        { key: "start", label: "Starts", type: "time", value: block.timed ? clock(block.start) : "", optional: block.kind === "meeting" },
        { key: "end", label: "Ends", type: "time", value: block.timed ? clock(block.end) : "", optional: block.kind === "meeting" },
      ],
      submit: "Save",
      run: async ({ day, start, end }) => {
        if (block.kind === "task") await this.api.tasks.moveSession(block.id, day, start, end);
        else await this.api.meetings.update(block.id, day, start, start ? end : "");
        await this.changed(["tasks", "meetings"]);
      },
    });
  }

  async removeBlock(block) {
    await this.api.tasks.removeSession(block.id);
    this.selected = null;
    await this.changed(["tasks"]);
  }

  cancelMeeting(block, cancelled) {
    const run = async () => {
      await this.api.meetings.cancel(block.id, cancelled);
      await this.changed(["meetings"]);
    };
    // Not cancelled has no dialog to hand the focus back, and the menu that chose it is gone.
    if (!cancelled) return run().then(() => this.focusBlock(block));
    return confirmDialog({ title: `Cancel "${block.title}"?`, text: "It stays on the calendar, struck through, and is not counted as time worked.",
      confirm: "Cancel the Meeting", cancel: "Keep the Meeting", danger: true, run, fallbackFocus: () => this.focusBlock(block) });
  }

  async setDone(taskId, done) {
    await this.api.tasks.setDone(taskId, done);
    await this.changed(["tasks", "notes"]);
  }

  /** New… on a day: a meeting (as it always was), or Time Off or Sick. minute null: the
   * all-day row (a meeting with no time, a whole day off). */
  newMeetingAt(day, minute) {
    const hubs = liveHubs(this.data.tree);
    const timed = minute !== null;
    const start = timed ? Math.max(0, Math.min(minute, DAY_MINUTES - DEFAULT_LENGTH)) : 0;
    const meeting = (values) => values.kind === "meeting";
    const away = (values) => values.kind !== "meeting";
    return formDialog({
      title: `New on ${dayText(day)}`,
      fields: [
        { key: "kind", label: "", ariaLabel: "What it is", type: "choice", tabEach: true, value: "meeting",
          options: [["meeting", "Meeting"], ...OFF_KINDS] },
        { key: "hub", label: "Hub", type: "select", shown: meeting,
          options: hubs.map((hub) => [String(hub.id), `${hub.title} (${groupForKind(hub.kind).label})`]) },
        { key: "title", label: "Title", shown: meeting },
        { key: "day", label: "Date", type: "date", value: day, shown: meeting },
        { key: "start", label: "Starts", type: "time", value: timed ? clock(start) : "", optional: !timed, shown: meeting },
        { key: "end", label: "Ends", type: "time", value: timed ? clock(start + DEFAULT_LENGTH) : "", optional: true, shown: meeting },
        ...offFields({ kind: "time_off", first: day, last: day, hours: timed ? hoursToDayEnd(start, this.settings) : 0, note: "" }, away),
      ],
      submit: (values) => (meeting(values) ? "Make It" : "Save"),
      run: async (values) => {
        // Starts and Ends there are the meeting's: Time Off and Sick here go by Hours a Day.
        if (away(values)) return this.saveOff({ ...values, start: "", end: "" });
        if (!hubs.length) throw new Error("Make a project or an area first: a meeting goes in one");
        await this.api.meetings.create(Number(values.hub), values.title.trim(), values.day, values.start, values.start ? values.end : "");
        await this.changed(["meetings"]);
        return true;
      },
    });
  }

  // ---- days off: logged, dropped, changed -------------------------------------------------

  /** The dialog's Time Off or Sick: added; editing, the old entry goes once the new one is in. */
  async saveOff({ kind, first, last, hours, note, start, end }, replaces = null) {
    // A timed one (a block) is one day; the server works out its hours from the times.
    const times = offTimes(start, end);
    // A block edited keeps its id, so its key and the focus stay on it after the redraw.
    if (times && replaces !== null) {
      await this.api.time.updateTimeOff(replaces, kind, first, first, 0, (note ?? "").trim(), times);
      await this.changed(["time"]);
      return true;
    }
    if (times) await this.api.time.addTimeOff(kind, first, first, 0, (note ?? "").trim(), times);
    else await this.api.time.addTimeOff(kind, first, last || first, parseHours(hours), (note ?? "").trim());
    if (replaces !== null) await this.api.time.removeTimeOff(replaces);
    await this.changed(["time"]);
    return true;
  }

  /** The tray's Time Off or Sick chip, dragged as a task is. */
  dragOff(kind, down) {
    const name = offName(kind);
    const end = dayEndMinute(this.settings);
    let target = null;
    const clear = () => {
      this.grid.hideGhost();
      this.grid.markDay(null);
    };
    trackDrag(down, {
      onMove: (event) => {
        const day = this.grid.dayAt(event.clientX, event.clientY);
        if (day) {
          target = { day, minute: null };
          this.grid.hideGhost();
          return this.grid.markDay(day);
        }
        this.grid.markDay(null);
        const slot = this.grid.slotAt(event.clientX, event.clientY);
        target = slot ? { day: slot.day, minute: snap(slot.minute) } : null;
        if (!target || target.minute >= end) return this.grid.hideGhost();
        return this.grid.showGhost(target.day, target.minute, end, name);
      },
      onDrop: () => {
        clear();
        if (target) this.run(this.dropOff(kind, target));
      },
      onCancel: clear,
    });
  }

  async dropOff(kind, { day, minute }) {
    const refused = minute === null ? dropRefusal(day, this.settings) : blockRefusal(day, this.settings);
    if (refused) return this.say(refused);
    const end = dayEndMinute(this.settings);
    if (minute !== null && minute >= end) return this.say("That's after the working day");
    // On a time: a block from there to the day's end, which can then be moved and resized.
    const times = minute === null ? null : { start: clock(minute), end: clock(end) };
    const after = await this.api.time.addTimeOff(kind, day, day, 0, "", ...(times ? [times] : []));
    const id = after?.off?.id ?? newestEntry(after?.time_off ?? [], { kind, first: day, last: day });
    await this.changed(["time"]);
    this.undo = id === null ? null : { id, kind, day, text: loggedText(kind, day), run: () => this.api.time.removeTimeOff(id) };
    return this.undo ? this.drawStatus() : this.say(loggedText(kind, day));
  }

  /** u, or the message's Undo: the day off just dropped goes again (a moved block goes back, a
   * removed one comes back). */
  async undoDrop() {
    const undo = this.undo;
    if (!undo) return;
    this.undo = null;
    await (undo.run ? undo.run() : this.api.time.removeTimeOff(undo.id));
    await this.changed(["time"]);
    // A moved block went back: name the day it is on now, not the one it was moved to.
    this.say(`${offName(undo.kind)} on ${dayText(undo.undoneDay ?? undo.day)} undone`);
  }

  /** A day off's block dragged (or its foot): the same entry, another day or time. */
  async moveOff(block, { day, start, end }) {
    if (block.id === null) return undefined;
    const refused = blockRefusal(day, this.settings);
    if (refused) return this.say(refused);
    const before = { day: block.day, start: clock(block.start), end: clock(block.end) };
    await this.api.time.moveTimeOff(block.id, day, clock(start), clock(end));
    await this.changed(["time"]);
    this.undo = { id: block.id, kind: block.offKind, day, undoneDay: before.day, text: movedText(block.offKind, day, start, end), title: "Put it back (u)",
      run: () => this.api.time.moveTimeOff(block.id, before.day, before.start, before.end) };
    return this.drawStatus();
  }

  /** The day off a block stands for (a day can have several). */
  offBlockEntry(block) {
    return (this.settings.offBlocks?.[block.day] ?? []).find((entry) => entry.id === block.id) ?? null;
  }

  /** A day off's block: its entry, Edit… with Starts and Ends. */
  editOffBlock(block) {
    const entry = entryFor(this.offBlockEntry(block), this.timeOff);
    return entry ? this.editOff(entry, () => this.focusBlock(block)) : undefined;
  }

  /** A day off's block's Remove: Undo (u) logs it again, times and note kept. */
  async removeOffBlock(block) {
    const entry = entryFor(this.offBlockEntry(block), this.timeOff);
    if (!entry) return;
    await this.api.time.removeTimeOff(entry.id);
    this.selected = null;
    await this.changed(["time"]);
    const times = { start: clock(block.start), end: clock(block.end) };
    this.undo = { kind: entry.kind, day: block.day, text: `${offName(entry.kind)} removed`, title: "Bring it back (u)",
      run: () => this.api.time.addTimeOff(entry.kind, block.day, block.day, 0, entry.note ?? "", times) };
    this.drawStatus();
  }

  /** A day off's chip: Edit… and Remove, for the whole entry (every day it spans). */
  offMenu(day, node) {
    const entry = entryFor(this.settings.off?.[day], this.timeOff);
    if (!entry || !node) return;
    const back = () => (this.root.contains(node) ? node : this.root).focus({ preventScroll: true });
    openMenu(node, [
      { label: "Edit…", run: () => this.run(this.editOff(entry)) },
      "separator",
      { label: "Remove", danger: true, run: () => this.run(this.removeOff(entry).finally(back)) },
    ], { label: offName(entry.kind), fallbackFocus: back });
  }

  editOff(entry, fallbackFocus = () => this.focus()) {
    return formDialog({
      title: `Edit on ${dayText(entry.first)}`,
      fallbackFocus,
      fields: [
        { key: "kind", label: "", ariaLabel: "What it is", type: "choice", tabEach: true, value: entry.kind, options: OFF_KINDS },
        ...(entry.start ? timedOffFields(entry) : offFields(entry)),
      ],
      submit: "Save",
      run: (values) => this.saveOff(values, entry.id),
    });
  }

  async removeOff(entry) {
    await this.api.time.removeTimeOff(entry.id);
    await this.changed(["time"]);
    this.say(`${offName(entry.kind)} removed`);
  }

  // ---- the import ---------------------------------------------------------------------

  /** i, or Import a file…: the browser's file input, .ics only, several at once. */
  pickFiles() {
    this.picker.click();
  }

  // Each file is its own upload (import-upload.js). A file that fails leaves the status as it
  // was, so the panel stays until one goes in.
  async uploadFiles(files) {
    const results = await uploadCalendarFiles((file) => this.api.calendar.upload(file), files);
    if (!results) return this.say(ONLY_CALENDAR_FILES);
    await this.load();
    this.drawStatus(uploadText(results));
    if (results.some((each) => !each.error)) this.changes.send({ type: "changed", what: ["meetings"] });
    return undefined;
  }

  async file(ids, hubId) {
    await this.api.calendar.file(ids, hubId);
    await this.changed(["meetings", "notes"]);
    this.drawStatus(`${ids.length === 1 ? "1 meeting" : `${ids.length} meetings`} filed in ${this.data.tree.get(hubId)?.title ?? "the hub"}`);
  }

  async ignore(ids) {
    await this.api.calendar.ignore(ids);
    // As file() does: Today's "to file" rows drop the event without a reload.
    await this.changed(["meetings"]);
  }

  // ---- notes, keys, errors ----------------------------------------------------------------

  /** Opens a note in the note window. */
  async openNote(id) {
    if (id !== null) this.openNoteIn(id);
  }

  async changed(what) {
    await this.load();
    this.changes.send({ type: "changed", what });
  }

  onKey(event) {
    const action = calendarAction(event);
    if (!action) return;
    // Enter on a button (the bar's, the panel's) is the button's own.
    if (action === "menu" && event.target?.closest?.("button")) return;
    const block = this.blocks.find((each) => each.key === (this.grid.focusedKey() ?? this.selected)) ?? null;
    event.preventDefault();
    if (action === "pending") return;
    switch (action) {
      case "previousWeek": return this.moveWeek(-7);
      case "nextWeek": return this.moveWeek(7);
      case "today": return this.goToday();
      case "weekend": return this.toggleWeekend();
      case "tray": return this.focusTray();
      case "calendar": return this.focusCalendar();
      case "next": return this.move(1);
      case "previous": return this.move(-1);
      case "nextTab": return this.side.stepTab(1);
      case "previousTab": return this.side.stepTab(-1);
      case "import": return this.pickFiles();
      case "undo": return this.undo ? this.run(this.undoDrop()) : undefined;
      case "menu": return block ? this.blockMenu(block, this.grid.blockNodeFor(block.key)) : undefined;
      case "remove": return block?.kind === "task" ? this.run(this.removeBlock(block)) : undefined;
      case "schedule": {
        const taskId = this.side.focusedTask();
        return taskId !== null ? this.run(this.schedule(taskId)) : this.say("Choose a task in the tray first (Tab to it), then s");
      }
      // Esc with the panel up (the focus beside it, in the tray or on the page) closes it too.
      case "deselect": return this.panel.shown ? this.planWithout() : this.select(null);
      default: return undefined;
    }
  }

  run(promise) {
    Promise.resolve(promise).catch((error) => this.say(error?.message ?? String(error)));
  }

  say(text) {
    this.drawStatus(text);
  }
}

/** From, To, Hours a day and Note: a day off's fields (shown: while Time Off or Sick is chosen). */
function offFields({ first, last, hours, note }, shown = undefined) {
  return [
    { key: "first", label: "From", type: "date", value: first, shown },
    { key: "last", label: "To", type: "date", value: last && last !== first ? last : first, optional: true, shown },
    { key: "hours", label: "Hours a Day (empty: the whole day)", type: "number", value: hoursValue(hours), optional: true,
      min: "0.25", max: "24", step: "0.25", shown },
    { key: "note", label: "Note (optional)", value: note ?? "", optional: true, shown },
  ];
}

/** A timed day off's fields (a block on the Week): one Date, Starts, Ends and Note. */
function timedOffFields({ first, start, end, note }) {
  return [
    { key: "first", label: "Date", type: "date", value: first },
    { key: "start", label: "Starts", type: "time", value: start },
    { key: "end", label: "Ends", type: "time", value: end },
    { key: "note", label: "Note (optional)", value: note ?? "", optional: true },
  ];
}

function liveHubs(tree) {
  return tree.children(null).filter((note) => isHub(tree, note.id) && !isArchived(tree, note.id))
    .sort((a, b) => a.title.localeCompare(b.title));
}

function weekLabel(days) {
  return weekRange(days[0]);
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
