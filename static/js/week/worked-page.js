// The Week page's Worked On tab (&week=worked, spec 107): a column per day of the week shown
// (Mon–Fri always, Sat and Sun when they have rows), each day's rows under their hub's title,
// a chip saying what happened (worked-model.js). Each column scrolls inside itself; the tab
// never makes the page scroll. Its keys live in worked-keys.js; a row's click or Enter opens it.
// It fetches /api/worked for the week whenever it draws: shown, the week moved, or the app
// redrawn after the other window saved.
//
//   const page = new WorkedPage({ root, api, app, onMove, today })
//     api: { worked(from, to) }; app(): the NotesApp (tree, tasks, meetings, records, guard,
//     showTask, openInNoteWindow, open); onMove(days): the Week page moves the week
//   page.show(); page.setMonday(monday); page.draw() -> a promise of the drawn tab; page.focus()
import { addDays, dateOf, localDay } from "../meetings/meeting-days.js";
import { weekOf } from "../calendar/week-model.js";
import { chip } from "../ui/chip.js";
import { firstCursor, keepCursor, moveCursor, rowAt, workedColumns } from "./worked-model.js";
import { workedAction } from "./worked-keys.js";

export class WorkedPage {
  constructor({ root, api, app, onMove = () => {}, today = () => new Date() }) {
    this.root = root;
    this.api = api;
    this.app = app;
    this.onMove = onMove;
    this.today = today;
    this.monday = weekOf(localDay(today()));
    this.columns = [];
    this.cursor = null;
    this.drawing = 0;
    root.classList.add("worked");
    root.addEventListener("keydown", (event) => this.onKey(event));
  }

  onKey(event) {
    const action = workedAction(event);
    if (!action) return;
    event.preventDefault();
    switch (action) {
      case "previousWeek": return this.onMove(-7);
      case "nextWeek": return this.onMove(7);
      case "thisWeek": return this.onMove(0);
      case "open": return this.open(rowAt(this.columns, this.cursor));
      default: return this.moveTo(moveCursor(this.columns, this.cursor, action));
    }
  }

  /** Whether the tab is on screen (the Week page and its Worked On tab both showing). */
  shown() {
    return !this.root.hidden && !this.root.closest("[hidden]");
  }

  setMonday(monday) {
    if (monday !== this.monday) this.cursor = null;
    this.monday = monday;
    if (this.shown()) return this.draw();
    return Promise.resolve();
  }

  show() {
    return this.draw();
  }

  focus() {
    (this.cursorNode(this.cursor) ?? this.root).focus({ preventScroll: true });
  }

  /** Fetches the week's edits, then draws; a later draw wins over one still on its way. */
  async draw() {
    const ticket = ++this.drawing;
    const monday = this.monday;
    let days = [];
    try {
      days = await this.api.worked(monday, localDay(addDays(dateOf(monday), 6)));
    } catch (error) {
      this.app().fail?.(error);
    }
    if (ticket !== this.drawing) return;
    const was = this.columns ? rowAt(this.columns, this.cursor)?.key : undefined;
    const app = this.app();
    const today = localDay(this.today());
    this.columns = workedColumns({ monday, today, tree: app.tree, tasks: app.tasks, meetings: app.meetings, records: app.records, days });
    const inside = this.root.contains(this.root.ownerDocument.activeElement);
    const kept = keepCursor(this.columns, this.cursor, was);
    this.cursor = kept ?? firstCursor(this.columns, today);
    const scrolled = this.columnScrolls();
    this.root.replaceChildren(...this.columns.map((column) => this.columnNode(column)));
    this.restoreScrolls(scrolled);
    this.markCursor();
    if (inside) this.focus();
    // Rebuilt columns start at the top; keep the cursor row in sight, as a move does.
    this.cursorNode(this.cursor)?.scrollIntoView?.({ block: "nearest" });
  }

  /** Each day's column scroll before a redraw, so the redraw does not jump it to the top. */
  columnScrolls() {
    const scrolls = new Map();
    for (const day of this.root.querySelectorAll(".worked__day")) {
      scrolls.set(day.dataset.day, day.querySelector(".worked__rows")?.scrollTop ?? 0);
    }
    return scrolls;
  }

  restoreScrolls(scrolls) {
    for (const day of this.root.querySelectorAll(".worked__day")) {
      const rows = day.querySelector(".worked__rows");
      if (rows && scrolls.get(day.dataset.day)) rows.scrollTop = scrolls.get(day.dataset.day);
    }
  }

  columnNode(column) {
    const node = element("section", `worked__day${column.today ? " worked__day--today" : ""}`);
    node.dataset.day = column.day;
    const head = element("h2", "worked__head");
    head.append(element("span", "worked__date", column.head));
    if (column.today) head.append(chip("Today", "info"));
    const body = element("div", "worked__rows");
    // A listbox of options, so follow mode (`f`) and screen readers both see the rows.
    body.setAttribute("role", "listbox");
    body.setAttribute("aria-label", column.head);
    if (!column.groups.length) body.append(element("p", "worked__empty", "Nothing recorded."));
    column.groups.forEach((group) => {
      body.append(element("h3", "worked__group", group.title));
      for (const row of group.rows) body.append(this.rowNode(row, column.day, column.rows.indexOf(row)));
    });
    node.append(head, body);
    return node;
  }

  /** The node of the row a cursor is on, or null. */
  cursorNode(cursor) {
    if (!cursor) return null;
    return this.root.querySelector(`.worked__day[data-day="${cursor.day}"] .worked__row[data-index="${cursor.index}"]`);
  }

  rowNode(row, day, index) {
    const node = element("div", `worked__row${row.archived ? " worked__row--muted" : ""}`);
    node.tabIndex = -1;
    node.setAttribute("role", "option");
    node.dataset.index = String(index);
    node.dataset.kind = row.kind;
    node.title = row.archived ? `${row.title} (archived)` : row.title;
    node.append(chip(row.word, row.tone), element("span", "worked__title", row.title));
    node.addEventListener("click", () => {
      this.moveTo({ day, index });
      this.open(row);
    });
    return node;
  }

  moveTo(cursor) {
    if (!cursor) return;
    this.cursor = cursor;
    this.markCursor();
    const node = this.cursorNode(cursor);
    node?.focus({ preventScroll: true });
    node?.scrollIntoView?.({ block: "nearest" });
  }

  markCursor() {
    for (const node of this.root.querySelectorAll(".worked__row[aria-selected]")) node.removeAttribute("aria-selected");
    this.cursorNode(this.cursor)?.setAttribute("aria-selected", "true");
  }

  /** A task's page; a note in the note window; a meeting or record as the Week's Plan opens them. */
  open(row) {
    if (!row) return;
    const app = this.app();
    const { type, id } = row.target;
    if (type === "task") return app.guard(app.showTask(id));
    if (type === "note") {
      try {
        app.openInNoteWindow(id);
      } catch (error) {
        app.fail?.(error);
      }
      return undefined;
    }
    return app.guard(app.open(id));
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
