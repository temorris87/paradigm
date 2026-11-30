// A Gantt chart: a label column and a track per row, bars for phases (and projects), diamonds
// for milestones, the baseline as a dashed outline behind a bar or diamond that moved, today as
// one line over every row, and any other days the page marks (lines) the same way. It draws what it is given and reports what the pointer and keys did;
// the page decides the rest.
//
//   const chart = new GanttView(element, { label, onOpen(row, mark?), onDrop(row, mark, { start, end }),
//                                          onAction(action, row), onActive(row), onPick(row, mark?),
//                                          onMenu(row, labelNode), onName(row) });
//     onMenu: a right-click on a row's label, or the context-menu key (Shift+F10) on the chart,
//       chooses the row (the key: the chosen one); the page may open that row's menu under its label
//     onName: a click on a row's row.nameLink, the start of its label drawn as its own span
//       (spec 083: a step row's "US2 Choose items and reason" of "US2 Choose items and reason ·
//       Build"): the row is chosen, then onName(row) (Edit Story); the rest of the label only
//       chooses the row. Without onName (or row.nameLink) the label is one plain name.
//     row.note: a second line under its label, in its tone (row.noteTone: done | late | warn)
//     row.done: a phase marked done, its bar in the done colour
//     row.kind "task" (spec 061): a scheduled task, indented under its phase; row.role { text,
//       filled } its role's chip (dashed when not filled), row.unfilled its bar dashed and pale;
//       row.follows the keys of the rows it comes after (one key or a list; spec 076: a step's
//       previous step, a story's waited-for stories' last steps): a thin elbow line from each
//       bar's end
//     row.queued { start, end } (spec 080): the days a step waited for its worker, free of other
//       work: a hollow outlined span in front of its bar, a thin line joining it to the bar
//     mark.missed (spec 081): a milestone the work ends after, its diamond filled red
//   chart.draw({ rows, mode: "dates" | "offsets", today, tools: [button nodes], empty, lines })
//     lines: [{ at, label }] (day numbers): each a line over every row like today's, labelled at
//       the top (the Plan page's "Work ends"); one outside the chart's days is left out
//   chart.focus()
//   chart.scrollToToday()   sideways, so today sits a quarter of the way in (the plan's start
//                           when today is before it): the page calls it when it opens
//
// The track fills the box's width at 12 px a day or more; a longer plan stays at 12 and
// scrolls sideways, its labels held at the left. A change of the box's width draws it again.
// Dragging a bar moves it, dragging either end changes that end, by whole days; dragging a
// diamond moves the milestone. Each drop is one change (the page records it). A click with no
// drag on a bar or diamond chooses the row and calls onPick (a plan's date history); a click on
// a label only chooses it. The chart is one focus stop (a listbox of its rows); its keys are in
// gantt-keys.js.
import { barBox, chartAxis, dayAt, dragged, elbowSegments, fitDayPx, markLeft, ticksFor } from "./gantt-model.js";
import { chip } from "../ui/chip.js";
import { toneOf } from "../ui/chip-tones.js";
import { ganttAction } from "./gantt-keys.js";

const LABEL_PX = 220;
// Where today sits in the visible track when the chart opens: a quarter of the way in.
const TODAY_AT = 0.25;
const EDGE_PX = 6;
const DRAG_THRESHOLD_PX = 4;
// The room between a waiting span and its bar, where the joining line runs.
const QUEUE_GAP_PX = 4;

// About how wide one character of a milestone's label is, in pixels (--fs-xs).
const LABEL_CHARS_PX = 6.5;

export class GanttView {
  constructor(root, { label = "Plan", onOpen = () => {}, onDrop = () => {}, onAction = () => {}, onActive = () => {},
    onPick = () => {}, onMenu = null, onName = null } = {}) {
    this.root = root;
    this.handlers = { onOpen, onDrop, onAction, onActive, onPick, onMenu, onName };
    this.rows = [];
    this.active = 0;
    root.classList.add("gantt");
    this.tools = element("div", "gantt__tools");
    this.scroll = element("div", "gantt__scroll");
    this.list = element("div", "gantt__grid");
    this.list.setAttribute("role", "listbox");
    this.list.setAttribute("aria-label", label);
    this.list.tabIndex = 0;
    this.scroll.append(this.list);
    root.replaceChildren(this.tools, this.scroll);
    this.list.addEventListener("keydown", (event) => this.onKey(event));
    this.list.addEventListener("contextmenu", (event) => this.onContextMenu(event));
    this.scroll.addEventListener("scroll", () => this.hideTodayUnderLabels(), { passive: true });
    this.last = null;
    this.watchWidth();
  }

  /** A wider or narrower box draws the chart again to fit, at most once a frame. */
  watchWidth() {
    if (typeof ResizeObserver !== "function") return;
    let width = 0;
    let pending = false;
    new ResizeObserver(() => {
      const now = this.scroll.clientWidth;
      if (!now || now === width) return;
      width = now;
      if (pending || !this.last) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        if (this.last && this.trackRoom() !== this.drawnRoom) this.draw(this.last);
      });
    }).observe(this.scroll);
  }

  /** The track's room: the box's width less the label column. */
  trackRoom() {
    return Math.max((this.scroll.clientWidth || this.root.clientWidth || 900) - LABEL_PX, 200);
  }

  draw(state) {
    const { rows, mode = "dates", today = null, tools = [], empty = "Nothing planned yet", lines = [] } = state;
    this.last = state;
    // A redraw (after a save, or the window taking the focus back) replaces the tool buttons:
    // one that had the focus keeps it, by its text, rather than the focus jumping to the grid.
    const focused = document.activeElement;
    const toolText = focused && focused !== this.tools && this.tools.contains(focused) ? focused.textContent : null;
    const hadFocus = toolText === null && this.root.contains(focused);
    const activeKey = this.rows[this.active]?.key;
    this.rows = rows;
    this.tools.replaceChildren(...tools);
    if (toolText !== null) this.refocusTool(toolText);
    this.axis = chartAxis(rows, { mode, today });
    this.drawnRoom = this.trackRoom();
    this.dayPx = fitDayPx(this.axis, this.drawnRoom);
    // Rounded down, so a fitted track never pokes a pixel past the box and brings a scrollbar.
    this.list.style.setProperty("--gantt-track", `${Math.floor(this.axis.days * this.dayPx)}px`);
    this.list.style.setProperty("--gantt-label", `${LABEL_PX}px`);
    const head = [element("div", "gantt__corner"), this.axisNode()];
    if (!rows.length) {
      this.list.classList.remove("gantt__grid--today");
      this.list.replaceChildren(...head, element("div", "gantt__empty", empty));
      this.list.removeAttribute("aria-activedescendant");
      return;
    }
    this.bars = new Map();
    // Today first: one line over the whole track column, under every bar and diamond.
    const todayNodes = this.axis.today !== null ? [this.todayLine()] : [];
    this.list.classList.toggle("gantt__grid--today", todayNodes.length > 0);
    const lineNodes = lines.filter((line) => line.at >= this.axis.first && line.at < this.axis.first + this.axis.days)
      .map((line) => this.dayLine(line));
    this.list.replaceChildren(...todayNodes, ...lineNodes, ...head, ...rows.flatMap((row, index) => this.rowNodes(row, index)));
    this.drawLinks();
    const again = rows.findIndex((row) => row.key === activeKey);
    this.active = Math.max(0, Math.min(again >= 0 ? again : this.active, rows.length - 1));
    this.markActive();
    this.hideTodayUnderLabels();
    if (hadFocus) this.focus();
  }

  /** The new tool with that text takes the focus; with none (it went away), the grid does. */
  refocusTool(text) {
    const same = [...this.tools.querySelectorAll("button, select, input")].find((node) => node.textContent === text && !node.disabled);
    if (same) same.focus({ preventScroll: true });
    else this.focus();
  }

  /** Today scrolled under the sticky label column is hidden, line and label: the labels would
   * cover it only where their own boxes are, leaving bits of it in the head and between rows. */
  hideTodayUnderLabels() {
    for (const line of this.list.querySelectorAll(".gantt__line")) {
      line.classList.toggle("gantt__line--under-labels", markLeft(this.axis, Number(line.dataset.at), this.dayPx) - 1 < this.scroll.scrollLeft);
    }
    const line = this.list.querySelector(".gantt__today");
    if (!line || this.axis?.today == null) return;
    const left = markLeft(this.axis, this.axis.today, this.dayPx);
    // The line is 2 px wide, centred on its x: hidden once any of it is under the labels.
    line.classList.toggle("gantt__today--under-labels", left - 1 < this.scroll.scrollLeft);
  }

  axisNode() {
    const axis = element("div", "gantt__axis");
    for (const tick of ticksFor(this.axis, this.dayPx)) {
      const node = element("span", `gantt__tick${tick.major ? " gantt__tick--major" : ""}`, tick.label);
      node.style.setProperty("left", `${(tick.at - this.axis.first) * this.dayPx}px`);
      axis.append(node);
    }
    return axis;
  }

  /** Today: placed in the grid, past the label column, from the head's top to the last row. */
  todayLine() {
    const line = element("div", "gantt__today");
    line.setAttribute("aria-hidden", "true");
    line.style.setProperty("left", `${LABEL_PX + markLeft(this.axis, this.axis.today, this.dayPx)}px`);
    line.append(element("span", "gantt__today-label", "Today"));
    return line;
  }

  /** A page's line (its "Work ends"): placed as today's is, its label at the top beside it. */
  dayLine({ at, label = "" }) {
    const line = element("div", "gantt__line");
    line.setAttribute("aria-hidden", "true");
    line.dataset.at = String(at);
    line.style.setProperty("left", `${LABEL_PX + markLeft(this.axis, at, this.dayPx)}px`);
    if (label) line.append(element("span", "gantt__line-label", label));
    return line;
  }

  /** Sideways only: today a quarter of the way into the visible track, or the plan's start. */
  scrollToToday() {
    if (!this.axis || !this.rows.length) return;
    const starts = this.rows.flatMap((row) => [row.start, ...row.marks.map((mark) => mark.at)]).filter(Number.isFinite);
    const start = starts.length ? Math.min(...starts) : this.axis.first;
    const today = this.axis.today;
    const room = this.trackRoom();
    const left = today === null || today < start ? (start - this.axis.first) * this.dayPx
      : markLeft(this.axis, today, this.dayPx) - room * TODAY_AT;
    this.scroll.scrollLeft = Math.max(0, left);
    this.hideTodayUnderLabels();
  }

  /** Brings a row's bar (or its first diamond) into the visible track when it is off to the side. */
  revealSideways(row) {
    if (!row || !this.axis) return;
    const box = Number.isFinite(row.start) ? barBox(this.axis, row, this.dayPx)
      : row.marks.length ? { left: markLeft(this.axis, row.marks[0].at, this.dayPx), width: 0 } : null;
    if (!box) return;
    const room = this.scroll.clientWidth - LABEL_PX;
    const seen = this.scroll.scrollLeft;
    if (room <= 0) return;
    if (box.left < seen) this.scroll.scrollLeft = Math.max(0, box.left - EDGE_PX);
    else if (box.left + box.width > seen + room) this.scroll.scrollLeft = Math.max(0, Math.min(box.left - EDGE_PX, box.left + box.width - room + EDGE_PX));
  }

  rowNodes(row, index) {
    const label = element("div", `gantt__label gantt__label--${row.kind}${row.muted ? " gantt__label--muted" : ""}`);
    label.id = `${this.root.id || "gantt"}-row-${index}`;
    label.setAttribute("role", "option");
    label.dataset.index = String(index);
    label.append(this.nameNode(row, index));
    // A row that keeps slipping says so in a danger chip; any other slip stays a quiet line.
    if (row.badge) label.append(row.late ? chip(row.badge, toneOf("late")) : element("span", "gantt__badge", row.badge));
    const note = row.note ? element("span", `gantt__note-line gantt__note-line--${row.noteTone ?? "dim"}`, row.note) : null;
    if (row.role) {
      const role = chip(row.role.text, "task", { title: row.role.filled ? "A role of the project, filled" : "A role of the project, not filled yet" });
      if (!row.role.filled) role.classList.add("gantt__role--unfilled");
      role.classList.add("gantt__role");
      // The chip shares the second line with "8 d · after …", so a role's row is no taller.
      const meta = element("span", "gantt__meta");
      meta.append(role, ...(note ? [note] : []));
      label.append(meta);
    } else if (note) label.append(note);
    label.title = [row.label, row.detail, row.badge].filter(Boolean).join("\n");
    label.addEventListener("click", () => this.choose(index));
    const track = element("div", `gantt__track gantt__track--${row.kind}`);
    if (row.baseline && (row.baseline.start !== row.start || row.baseline.end !== row.end)) {
      const ghost = element("div", "gantt__ghost");
      place(ghost, barBox(this.axis, { start: row.baseline.start, end: row.baseline.end }, this.dayPx));
      ghost.title = "Where it was first planned (the baseline)";
      track.append(ghost);
    }
    if (row.queued && Number.isFinite(row.start)) track.append(...this.queuedNodes(row));
    if (row.kind !== "milestone" && Number.isFinite(row.start)) {
      const bar = element("div", `gantt__bar gantt__bar--${row.kind}${row.muted ? " gantt__bar--muted" : ""}${row.late ? " gantt__bar--late" : ""}${row.done ? " gantt__bar--done" : ""}${row.unfilled ? " gantt__bar--unfilled" : ""}`);
      place(bar, barBox(this.axis, row, this.dayPx));
      this.bars.set(row.key, { track, bar, row });
      bar.title = [row.label, row.detail].filter(Boolean).join("\n");
      bar.append(element("span", "gantt__bar-text", row.label));
      if (row.draggable) {
        bar.append(element("span", "gantt__edge gantt__edge--start"), element("span", "gantt__edge gantt__edge--end"));
        bar.addEventListener("pointerdown", (event) => this.startDrag(event, row, null, bar, index));
      } else {
        bar.addEventListener("click", () => this.pick(index, row));
      }
      track.append(bar);
    }
    // After the bar, so a milestone's first-planned square in a phase's row is not hidden by it.
    for (const mark of row.marks) {
      if (!Number.isFinite(mark.baseline) || mark.baseline === mark.at) continue;
      const ghost = element("div", "gantt__ghost gantt__ghost--mark");
      ghost.style.setProperty("left", `${markLeft(this.axis, mark.baseline, this.dayPx)}px`);
      ghost.title = "Where it was first planned (the baseline)";
      track.append(ghost);
    }
    for (const mark of row.marks) {
      const node = element("div", `gantt__mark${mark.done ? " gantt__mark--done" : ""}${mark.late ? " gantt__mark--late" : ""}${mark.missed ? " gantt__mark--missed" : ""}`);
      node.style.setProperty("left", `${markLeft(this.axis, mark.at, this.dayPx)}px`);
      node.title = [mark.label, mark.detail].filter(Boolean).join("\n");
      node.setAttribute("aria-hidden", "true");
      const name = element("span", "gantt__mark-label", mark.label);
      node.append(name);
      // A label that would run past the chart's right edge goes on the diamond's left.
      const left = markLeft(this.axis, mark.at, this.dayPx);
      if (left + LABEL_CHARS_PX * mark.label.length + 24 > this.axis.days * this.dayPx) node.classList.add("gantt__mark--flip");
      if (mark.draggable) node.addEventListener("pointerdown", (event) => this.startDrag(event, row, mark, node, index));
      else node.addEventListener("click", () => this.pick(index, row, mark));
      track.append(node);
    }
    return [label, track];
  }

  /** Waiting in the queue: the span from the day it was ready to the day before it starts, a
   * little short of the bar so the line joining them shows. */
  queuedNodes(row) {
    const box = barBox(this.axis, row.queued, this.dayPx);
    const barLeft = barBox(this.axis, row, this.dayPx).left;
    const gap = Math.min(QUEUE_GAP_PX, Math.max(box.width - 2, 0));
    const span = element("div", "gantt__queued");
    place(span, { left: box.left, width: Math.max(barLeft - box.left - gap, 2) });
    span.setAttribute("aria-hidden", "true");
    const line = element("div", "gantt__queued-line");
    place(line, { left: barLeft - gap, width: gap });
    line.setAttribute("aria-hidden", "true");
    return [span, line];
  }

  /** The label's name; a row's nameLink part a link of its own when the page takes onName. */
  nameNode(row, index) {
    const name = element("span", "gantt__name");
    const link = this.handlers.onName && row.nameLink && row.label.startsWith(row.nameLink) ? row.nameLink : null;
    if (!link) {
      name.textContent = row.label;
      return name;
    }
    // Split in two so a long story name is cut short on its own and " · Build" stays in view:
    // where the link ends must be seen. The full label shows on hover.
    name.classList.add("gantt__name--split");
    name.title = row.label;
    const part = element("span", "gantt__name-link", link);
    part.addEventListener("click", (event) => {
      event.stopPropagation();
      this.choose(index);
      this.handlers.onName(this.rows[index]);
    });
    name.append(part, element("span", "gantt__name-rest", row.label.slice(link.length)));
    return name;
  }

  /** After lines: drawn once the rows are laid out, over the tracks (under the sticky labels). */
  drawLinks() {
    const links = [...this.bars.values()].flatMap((to) => [to.row.follows ?? []].flat()
      .filter((key) => this.bars.has(key)).map((key) => ({ to, from: this.bars.get(key) })));
    if (!links.length) return;
    const layer = element("div", "gantt__links");
    layer.setAttribute("aria-hidden", "true");
    layer.style.setProperty("left", `${LABEL_PX}px`);
    const middle = ({ track, bar }) => track.offsetTop + bar.offsetTop + bar.offsetHeight / 2;
    for (const { to, from } of links) {
      const fromBox = barBox(this.axis, from.row, this.dayPx);
      const toBox = barBox(this.axis, to.row, this.dayPx);
      const below = to.track.offsetTop > from.track.offsetTop;
      const edge = to.track.offsetTop + to.bar.offsetTop + (below ? 0 : to.bar.offsetHeight);
      for (const segment of elbowSegments({ x: fromBox.left + fromBox.width, y: middle(from) }, { x: toBox.left, y: edge })) {
        const line = element("span", `gantt__link gantt__link--${segment.kind}`);
        line.style.setProperty("left", `${segment.left}px`);
        line.style.setProperty("top", `${segment.top}px`);
        line.style.setProperty(segment.kind === "h" ? "width" : "height", `${segment.length}px`);
        layer.append(line);
      }
    }
    this.list.append(layer);
  }

  /** A click on a label: the row is chosen, nothing more. */
  choose(index) {
    this.active = index;
    this.markActive({ reveal: true });
    this.focus();
  }

  /** A click on a bar or diamond: chosen, then the page's onPick (a date history). */
  pick(index, row, mark) {
    this.choose(index);
    this.handlers.onPick(row, mark);
  }

  startDrag(event, row, mark, node, index) {
    if (event.button !== 0) return;
    event.preventDefault();
    const rect = node.getBoundingClientRect();
    const part = mark ? "body" : event.clientX - rect.left <= EDGE_PX ? "start" : rect.right - event.clientX <= EDGE_PX ? "end" : "body";
    const from = mark ? { start: mark.at, end: mark.at } : { start: row.start, end: row.end };
    const x0 = event.clientX;
    let moved = false;
    let span = from;
    node.setPointerCapture?.(event.pointerId);
    const move = (each) => {
      if (Math.abs(each.clientX - x0) >= DRAG_THRESHOLD_PX) moved = true;
      if (!moved) return;
      const delta = Math.round((each.clientX - x0) / this.dayPx);
      span = dragged(from, part, delta);
      if (mark) node.style.setProperty("left", `${markLeft(this.axis, span.start, this.dayPx)}px`);
      else place(node, barBox(this.axis, span, this.dayPx));
      node.classList.add("gantt--dragging");
    };
    const up = () => {
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", up);
      node.removeEventListener("pointercancel", up);
      node.classList.remove("gantt--dragging");
      if (!moved) return this.pick(index, row, mark);
      if (span.start === from.start && span.end === from.end) return undefined;
      return this.handlers.onDrop(row, mark, span);
    };
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
  }

  onKey(event) {
    const action = ganttAction(event);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    const last = this.rows.length - 1;
    const moves = { next: Math.min(this.active + 1, last), previous: Math.max(this.active - 1, 0), first: 0, last };
    if (action in moves) {
      this.active = Math.max(0, moves[action]);
      this.markActive({ reveal: true });
      return;
    }
    const row = this.rows[this.active] ?? null;
    if (action === "open") {
      if (row) this.handlers.onOpen(row);
      return;
    }
    this.handlers.onAction(action, row);
  }

  /** A right-click on a row's label opens that row's menu; the context-menu key (or Shift+F10)
   * fires at the focused grid itself, so it opens the chosen row's. Anywhere else (a track) the
   * browser's own menu stays, as does a row the page has no menu for. */
  onContextMenu(event) {
    if (!this.handlers.onMenu) return;
    const labels = [...this.list.querySelectorAll("[role=option]")];
    const clicked = event.target.closest?.("[role=option]");
    const label = clicked && labels.includes(clicked) ? clicked : event.target === this.list ? labels[this.active] : null;
    const index = labels.indexOf(label);
    if (index < 0 || !this.rows[index]) return;
    this.choose(index);
    if (this.handlers.onMenu(this.rows[index], label)) event.preventDefault();
  }

  /** Only a move by a key or a click scrolls the row into view: a first draw or a redraw leaves
   * the page's scroll be (spec 047). */
  markActive({ reveal = false } = {}) {
    const nodes = this.list.querySelectorAll("[role=option]");
    nodes.forEach((node, index) => node.setAttribute("aria-selected", String(index === this.active)));
    const node = nodes[this.active];
    if (node) {
      this.list.setAttribute("aria-activedescendant", node.id);
      if (reveal) {
        // Up and down only: the label is sticky, so the browser's sideways pick is the grid's edge.
        const left = this.scroll.scrollLeft;
        node.scrollIntoView?.({ block: "nearest", inline: "nearest" });
        this.scroll.scrollLeft = left;
        this.revealSideways(this.rows[this.active]);
      }
    }
    this.handlers.onActive(this.rows[this.active] ?? null);
  }

  /** The row under the keyboard (the page's Edit dates… uses it). */
  get activeRow() {
    return this.rows[this.active] ?? null;
  }

  focus() {
    this.list.focus({ preventScroll: true });
  }

  /** The day under a pointer x (for a drop from outside); null outside the tracks. */
  dayUnder(clientX) {
    const track = this.list.querySelector(".gantt__track");
    if (!track) return null;
    const rect = track.getBoundingClientRect();
    return dayAt(this.axis, clientX - rect.left, this.dayPx);
  }
}

function place(node, { left, width }) {
  node.style.setProperty("left", `${left}px`);
  node.style.setProperty("width", `${width}px`);
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
