// The Gantt chart's look (spec 062): one today line over every row, the day width that fits
// the box (12 px at least), the first-planned outline and its legend swatch, a row's Date
// History modal, and the plan page's clicks and t.
import { chartAxis, fitDayPx, MIN_DAY_PX } from "../../static/js/gantt/gantt-model.js";
import { GanttView } from "../../static/js/gantt/gantt-view.js";
import { dateHistory, openHistoryDialog } from "../../static/js/plan/history-dialog.js";
import { dayNumber } from "../../static/js/plan/plan-model.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { legendItems, PlanPage } from "../../static/js/plan/plan-page.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const T = "2026-11-21T12:00:00.000Z";
const TODAY = "2026-11-25";
const tree = () => new NoteTree([
  { id: 1, parent_id: null, title: "Acme rollout", kind: "project", status: "active", updated_at: T },
  { id: 2, parent_id: 1, title: "Design", kind: "phase", updated_at: T },
  { id: 3, parent_id: 1, title: "Build", kind: "phase", updated_at: T },
  { id: 4, parent_id: 1, title: "Go-live", kind: "milestone", updated_at: T },
]);
const plan = () => new Plan({
  phases: [
    { id: 2, start: "2026-11-23", end: "2026-12-04", baseline_start: "2026-11-23", baseline_end: "2026-11-30" },
    { id: 3, start: "2026-12-07", end: "2026-12-18", baseline_start: "2026-12-07", baseline_end: "2026-12-18" },
  ],
  milestones: [{ id: 4, day: "2026-12-21", baseline_day: "2026-12-18", done_day: "" }],
  changes: [
    { id: 1, note_id: 2, field: "end", old: "2026-11-30", new: "2026-12-02", changed_at: "2026-11-24T10:00:00Z", reason: "vendor late" },
    { id: 2, note_id: 2, field: "end", old: "2026-12-02", new: "2026-12-04", changed_at: "2026-11-26T10:00:00Z", reason: "" },
  ],
});

const rows = () => [
  { key: "a", label: "A", kind: "phase", start: dayNumber("2026-11-23"), end: dayNumber("2026-12-04"),
    baseline: { start: dayNumber("2026-11-23"), end: dayNumber("2026-11-30") }, marks: [] },
  { key: "b", label: "B", kind: "phase", start: dayNumber("2026-12-07"), end: dayNumber("2026-12-18"), marks: [] },
  { key: "c", label: "C", kind: "phase", start: dayNumber("2026-12-07"), end: dayNumber("2026-12-11"), marks: [] },
  { key: "m", label: "Milestones", kind: "milestone", start: NaN, end: NaN,
    marks: [{ key: "milestone:4", id: 4, label: "Go-live", at: dayNumber("2026-12-21"), baseline: dayNumber("2026-12-18"), done: false }] },
];

// The test page loads no stylesheets: the layout checks bring in the chart's own while they run.
// The theme comes too, so the colours the borders are drawn in resolve.
async function withChart(width, run) {
  const sheets = await Promise.all(["themes/nord-light.css", "gantt.css"].map((name) => {
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL(`../../static/css/${name}`, import.meta.url).href;
    const loaded = new Promise((resolve, reject) => {
      sheet.onload = () => resolve(sheet);
      sheet.onerror = reject;
    });
    document.head.append(sheet);
    return loaded;
  }));
  const theme = document.documentElement.getAttribute("data-theme");
  document.documentElement.setAttribute("data-theme", "nord-light");
  const root = document.createElement("div");
  root.style.setProperty("width", `${width}px`);
  document.body.append(root);
  try {
    return await run(new GanttView(root), root);
  } finally {
    root.remove();
    for (const sheet of sheets) sheet.remove();
    if (theme === null) document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", theme);
  }
}

test("gantt: the day width fits the box, never under 12 px, and is not rounded down", () => {
  assertEqual(MIN_DAY_PX, 12);
  assertEqual(fitDayPx({ days: 1000 }, 900), 12);
  assertEqual(fitDayPx({ days: 42 }, 1000), 1000 / 42);
  const axis = chartAxis(rows(), { today: TODAY });
  assertTrue(fitDayPx(axis, 1000) * axis.days === 1000, "a short plan's track ends at the box's edge");
});

test("gantt: today is one line over every row, under the bars, with its label in the head", async () => {
  await withChart(1200, (chart, root) => {
    chart.draw({ rows: rows(), today: TODAY });
    const lines = root.querySelectorAll(".gantt__today");
    assertEqual(lines.length, 1);
    assertEqual(lines[0].parentElement, chart.list, "in the grid, not in a row or the head");
    assertEqual(chart.list.firstElementChild, lines[0], "first, so bars are drawn over it");
    assertEqual(lines[0].textContent, "Today");
    assertEqual(root.querySelectorAll(".gantt__axis .gantt__today, .gantt__track .gantt__today").length, 0);
    const line = lines[0].getBoundingClientRect();
    const grid = chart.list.getBoundingClientRect();
    assertEqual(Math.round(line.top), Math.round(grid.top));
    assertEqual(Math.round(line.bottom), Math.round(grid.bottom));
  });
});

test("gantt: a template's chart has no today line", async () => {
  await withChart(1200, (chart, root) => {
    chart.draw({ rows: [{ key: "a", label: "A", kind: "phase", start: 0, end: 4, marks: [] }], mode: "offsets" });
    assertEqual(root.querySelectorAll(".gantt__today").length, 0);
  });
});

test("gantt: a short plan fills the width; a long one scrolls sideways at 12 px a day", async () => {
  await withChart(1200, (chart) => {
    chart.draw({ rows: rows(), today: TODAY });
    assertTrue(chart.dayPx > 12, `fitted: ${chart.dayPx}`);
    assertTrue(chart.scroll.scrollWidth <= chart.scroll.clientWidth, "no sideways scroll");
    const long = [{ key: "l", label: "Long", kind: "phase", start: dayNumber("2026-06-01"), end: dayNumber("2027-03-01"), marks: [] }];
    chart.draw({ rows: long, today: TODAY });
    assertEqual(chart.dayPx, 12);
    assertTrue(chart.scroll.scrollWidth > chart.scroll.clientWidth, "scrolls sideways");
    chart.scrollToToday();
    const todayX = (dayNumber(TODAY) - chart.axis.first + 0.5) * 12;
    const room = chart.scroll.clientWidth - 220;
    assertTrue(Math.abs(chart.scroll.scrollLeft - (todayX - room / 4)) <= 1, `today a quarter in: ${chart.scroll.scrollLeft}`);
  });
});

test("gantt: on a long plan the labels stay at the left all the way to the end", async () => {
  await withChart(1200, (chart, root) => {
    const long = [{ key: "l", label: "Long", kind: "phase", start: dayNumber("2026-06-01"), end: dayNumber("2027-03-01"), marks: [] }];
    chart.draw({ rows: long, today: TODAY });
    assertTrue(chart.list.scrollWidth <= chart.list.getBoundingClientRect().width + 1, "the grid is as wide as its columns");
    chart.scroll.scrollLeft = chart.scroll.scrollWidth;
    const box = chart.scroll.getBoundingClientRect();
    const label = root.querySelector(".gantt__label").getBoundingClientRect();
    assertTrue(Math.abs(label.left - box.left) <= 1, `label held at the left: ${label.left - box.left}`);
  });
});

test("gantt: today's label sits above the axis, over no week's date, and the line over the rows' rules", async () => {
  await withChart(1200, (chart, root) => {
    chart.draw({ rows: rows(), today: TODAY });
    const label = root.querySelector(".gantt__today-label").getBoundingClientRect();
    const axis = root.querySelector(".gantt__axis").getBoundingClientRect();
    assertTrue(label.bottom <= axis.top + 0.5, `label ${label.bottom} above axis ${axis.top}`);
    const line = getComputedStyle(root.querySelector(".gantt__today"));
    assertEqual(line.zIndex, "1");
    assertEqual(getComputedStyle(root.querySelector(".gantt__bar")).zIndex, "1", "bars still over the line");
  });
});

test("gantt: a moved phase and milestone get a dashed outline where they were first planned", async () => {
  await withChart(1200, (chart, root) => {
    chart.draw({ rows: rows(), today: TODAY });
    assertEqual(root.querySelectorAll(".gantt__ghost").length, 2);
    assertEqual(root.querySelectorAll(".gantt__ghost--mark").length, 1);
    const ghost = root.querySelector(".gantt__ghost:not(.gantt__ghost--mark)");
    assertEqual(getComputedStyle(ghost).borderTopStyle, "dashed");
    assertEqual(getComputedStyle(ghost).opacity, "1");
    const bar = ghost.nextElementSibling;
    assertTrue(bar.classList.contains("gantt__bar"), "the outline comes before the bar, behind it");
  });
});

test("gantt: a step waiting in the queue gets a hollow span up to its bar, joined by a thin line (spec 080)", async () => {
  await withChart(1200, (chart, root) => {
    const waiting = [{ key: "t", label: "US2 · Build", kind: "task", start: dayNumber("2026-11-30"), end: dayNumber("2026-12-03"),
      queued: { start: dayNumber("2026-11-23"), end: dayNumber("2026-11-29") }, detail: "waited 5 working days for Ben Ortiz", marks: [] }];
    chart.draw({ rows: waiting, today: TODAY });
    const span = root.querySelector(".gantt__queued");
    const line = root.querySelector(".gantt__queued-line");
    const bar = root.querySelector(".gantt__bar");
    const style = getComputedStyle(span);
    assertEqual([style.borderTopStyle, style.borderTopWidth, style.backgroundColor].join(), "solid,1px,rgba(0, 0, 0, 0)");
    const [s, l, b] = [span, line, bar].map((node) => node.getBoundingClientRect());
    assertTrue(Math.abs(s.height - (b.height - 4)) < 0.6, `the bar's height less 4 px: ${s.height} vs ${b.height}`);
    assertTrue(Math.abs(s.right - l.left) < 0.6 && Math.abs(l.right - b.left) < 0.6, "the line joins the span to the bar");
    assertTrue(bar.title.includes("waited 5 working days for Ben Ortiz"), "the bar's tooltip says how long it waited");
    chart.draw({ rows: [{ ...waiting[0], queued: null }], today: TODAY });
    assertEqual(root.querySelectorAll(".gantt__queued, .gantt__queued-line").length, 0);
  });
});

test("gantt: today scrolled under the label column is hidden, line and label", async () => {
  await withChart(1200, (chart, root) => {
    const long = [{ key: "l", label: "Long", kind: "phase", start: dayNumber("2026-06-01"), end: dayNumber("2027-03-01"), marks: [] }];
    chart.draw({ rows: long, today: TODAY });
    chart.scrollToToday();
    const line = root.querySelector(".gantt__today");
    assertTrue(line.getBoundingClientRect().height > 0, "in view at a quarter in");
    chart.scroll.scrollLeft = chart.scroll.scrollWidth;
    chart.hideTodayUnderLabels();
    assertEqual(getComputedStyle(line).display, "none");
    chart.scrollToToday();
    assertTrue(getComputedStyle(line).display !== "none", "shown again once back in the track");
  });
});

test("gantt: a milestone's first-planned square in a phase's row is drawn over the bar", async () => {
  await withChart(1200, (chart, root) => {
    const both = [{ key: "p", label: "P", kind: "phase", start: dayNumber("2026-11-23"), end: dayNumber("2026-12-11"),
      marks: [{ key: "milestone:9", id: 9, label: "M", at: dayNumber("2026-12-09"), baseline: dayNumber("2026-12-02") }] }];
    chart.draw({ rows: both, today: TODAY });
    const ghost = root.querySelector(".gantt__ghost--mark");
    assertTrue(ghost.previousElementSibling.classList.contains("gantt__bar"), "after the bar");
    assertEqual(getComputedStyle(ghost).zIndex, "1");
    assertTrue(ghost.nextElementSibling.classList.contains("gantt__mark"), "under the diamond");
  });
});

test("gantt: a click on a label only chooses the row; one on a bar picks it", () => {
  const picked = [];
  const opened = [];
  const root = document.createElement("div");
  document.body.append(root);
  try {
    const chart = new GanttView(root, { onPick: (row) => picked.push(row.key), onOpen: (row) => opened.push(row.key) });
    chart.draw({ rows: rows(), today: TODAY });
    root.querySelectorAll(".gantt__label")[1].click();
    assertEqual(chart.activeRow.key, "b");
    assertEqual(picked.length + opened.length, 0);
    const bars = root.querySelectorAll(".gantt__bar");
    bars[2].click();
    assertEqual(chart.activeRow.key, "c");
    assertEqual(picked.join(), "c");
    assertEqual(opened.length, 0);
  } finally {
    root.remove();
  }
});

test("gantt: a click on a row's nameLink calls onName after choosing it; the rest of the label only chooses (spec 083)", () => {
  const named = [];
  const root = document.createElement("div");
  document.body.append(root);
  try {
    const story = { key: "s", label: "US2 Choose items · Build", nameLink: "US2 Choose items", kind: "task", start: dayNumber("2026-11-23"),
      end: dayNumber("2026-11-24"), marks: [] };
    const chart = new GanttView(root, { onName: (row) => named.push(row.key) });
    chart.draw({ rows: [...rows(), story], today: TODAY });
    const label = root.querySelectorAll(".gantt__label")[4];
    const link = label.querySelector(".gantt__name-link");
    assertEqual(JSON.stringify([link.textContent, label.querySelector(".gantt__name").textContent]), JSON.stringify(["US2 Choose items", "US2 Choose items · Build"]));
    label.querySelector(".gantt__name").click();
    assertEqual(JSON.stringify([chart.activeRow.key, named.length]), JSON.stringify(["s", 0]), "the step part only chooses");
    root.querySelectorAll(".gantt__label")[0].click();
    link.click();
    assertEqual(JSON.stringify([chart.activeRow.key, named.join()]), JSON.stringify(["s", "s"]), "chosen first, then onName");
    assertEqual(root.querySelectorAll(".gantt__name-link").length, 1, "rows without a nameLink stay plain");
    const plain = new GanttView(root);
    plain.draw({ rows: [story], today: TODAY });
    assertEqual(root.querySelectorAll(".gantt__name-link").length, 0, "without onName the label is one plain name");
  } finally {
    root.remove();
  }
});

test("plan page: the legend's first-planned swatch uses the chart's ghost class", () => {
  const items = legendItems({ due: "" });
  const swatch = items.find((item) => item.classList.contains("plan-page__key--baseline")).querySelector(".plan-page__swatch");
  assertTrue(swatch.classList.contains("gantt__ghost"), swatch.className);
  assertEqual(items.map((item) => item.textContent).join(), "a phase,where it was first planned,today");
});

test("date history: newest first, the reason on its own line, the baseline last", () => {
  const history = dateHistory(tree(), plan(), 2, TODAY);
  assertEqual(history.title, "Design · Date History");
  assertEqual(JSON.stringify(history.rows), JSON.stringify([
    { day: "26 Nov", what: "End +2 d → Fri 4 Dec", why: "no reason given" },
    { day: "24 Nov", what: "End +2 d → Wed 2 Dec", why: "vendor late" },
  ]));
  assertEqual(history.baseline, "First planned 23 Nov – 30 Nov · the baseline");
  assertEqual(dateHistory(tree(), plan(), 4, TODAY).baseline, "First planned 18 Dec · the baseline");
  assertEqual(dateHistory(tree(), plan(), 1, TODAY), null, "a project has no date history");
  assertEqual(history.notice, "", "a finalized scope needs no notice");
});

test("date history: before the scope is finalized the modal says moves aren't logged yet (specs 061, 062)", async () => {
  const shaping = new Plan({ phases: [{ id: 3, start: "2026-12-07", end: "2026-12-18", baseline_start: "2026-12-07",
    baseline_end: "2026-12-18" }], scope: { 1: "" } });
  const history = dateHistory(tree(), shaping, 3, TODAY);
  assertEqual(history.notice, "Scope not finalized: date moves aren't logged yet.");
  const closed = openHistoryDialog(history);
  const dialog = document.querySelector("dialog.history-dialog");
  assertEqual(dialog.querySelector(".history-dialog__empty").textContent, history.notice);
  dialog.querySelector(".dialog__button").click();
  await closed;
});

test("date history: the modal lists the rows; with none it says so; Escape closes it", async () => {
  const before = document.createElement("button");
  document.body.append(before);
  before.focus();
  try {
    const closed = openHistoryDialog(dateHistory(tree(), plan(), 2, TODAY));
    const dialog = document.querySelector("dialog.history-dialog");
    assertEqual(dialog.querySelector(".dialog__title").textContent, "Design · Date History");
    assertEqual([...dialog.querySelectorAll(".history-dialog__move .history-dialog__what")].map((node) => node.textContent).join(" | "),
      "End +2 d → Fri 4 Dec | End +2 d → Wed 2 Dec");
    assertEqual(dialog.querySelector(".history-dialog__list").lastElementChild.className, "history-dialog__baseline");
    dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await closed;
    assertEqual(document.querySelector("dialog.history-dialog"), null);
    assertEqual(document.activeElement, before, "the focus is back");

    const none = openHistoryDialog(dateHistory(tree(), plan(), 3, TODAY));
    const empty = document.querySelector("dialog.history-dialog");
    assertEqual(empty.querySelector(".history-dialog__empty").textContent, "No date changes yet.");
    empty.querySelector(".dialog__button").click();
    await none;
  } finally {
    before.remove();
  }
});

const frames = (count) => new Promise((resolve) => {
  const step = (left) => (left ? requestAnimationFrame(() => step(left - 1)) : resolve());
  step(count);
});

test("gantt: a change of the box's width draws the chart again to fit", async () => {
  await withChart(1200, async (chart, root) => {
    chart.draw({ rows: rows(), today: TODAY });
    await frames(3);
    const wide = chart.dayPx;
    // Still wide enough for 12 px a day: the 42-day plan fills it, not scrolls.
    root.style.setProperty("width", "900px");
    for (let tries = 0; tries < 30 && chart.dayPx === wide; tries += 1) await frames(1);
    assertTrue(chart.dayPx < wide, `redrawn narrower: ${wide} → ${chart.dayPx}`);
    assertTrue(chart.scroll.scrollWidth <= chart.scroll.clientWidth,
      `still fits, no sideways scroll: ${chart.scroll.scrollWidth} > ${chart.scroll.clientWidth}`);
    assertEqual(Math.floor(chart.axis.days * chart.dayPx), 900 - 220, "the track ends at the narrower box's edge");
  });
});

test("gantt: j and k scroll a chosen row's bar into view when it is off to the side", async () => {
  await withChart(900, (chart) => {
    const far = [
      { key: "early", label: "Early", kind: "phase", start: dayNumber("2026-06-01"), end: dayNumber("2026-06-10"), marks: [] },
      { key: "late", label: "Late", kind: "phase", start: dayNumber("2027-02-15"), end: dayNumber("2027-03-01"), marks: [] },
    ];
    chart.draw({ rows: far, today: TODAY });
    chart.scroll.scrollLeft = 0;
    chart.focus();
    const press = (key) => chart.list.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    const seen = (key) => {
      const bar = [...chart.list.querySelectorAll(".gantt__bar")].find((node) => node.textContent === key);
      const box = bar.getBoundingClientRect();
      const track = chart.scroll.getBoundingClientRect();
      return box.left >= track.left + 220 - 1 && box.right <= track.right + 1;
    };
    press("j");
    assertEqual(chart.activeRow.key, "late");
    assertTrue(chart.scroll.scrollLeft > 0 && seen("Late"), `scrolled to the late bar: ${chart.scroll.scrollLeft}`);
    press("k");
    assertEqual(chart.activeRow.key, "early");
    assertTrue(seen("Early"), `scrolled back to the early bar: ${chart.scroll.scrollLeft}`);
  });
});

// The plan page on sample notes: a project's chart (tree 1) and an area's (note 10, project 1 in it).
function withPlanPage(currentId, body) {
  const notes = new NoteTree([
    { id: 10, parent_id: null, title: "Northwind ops", kind: "area", updated_at: T },
    { id: 1, parent_id: null, title: "Acme rollout", kind: "project", area_id: 10, status: "active", updated_at: T },
    { id: 2, parent_id: 1, title: "Design", kind: "phase", updated_at: T },
    { id: 3, parent_id: 1, title: "Build", kind: "phase", updated_at: T },
    { id: 4, parent_id: 1, title: "Go-live", kind: "milestone", updated_at: T },
  ]);
  const opened = [];
  const app = { currentId, tree: notes, guard: (promise) => promise, open: (id) => opened.push(id) };
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const page = new PlanPage(section, { app: () => app, onLeave: () => {} });
    page.show({ tree: notes, plan: plan(), today: new Date(2026, 10, 25) });
    return body({ page, section, opened, dialog: () => document.querySelector("dialog.history-dialog") });
  } finally {
    document.querySelectorAll("dialog.history-dialog").forEach((node) => node.remove());
    section.remove();
  }
}

test("plan page: a click on a phase's bar, or t on its row, opens its Date History modal", () => {
  withPlanPage(1, ({ page, section, opened, dialog }) => {
    const design = [...section.querySelectorAll(".gantt__bar")].find((node) => node.textContent === "Design");
    design.setPointerCapture = () => {}; // a made-up pointer has nothing to capture
    design.dispatchEvent(new PointerEvent("pointerdown", { button: 0, clientX: design.getBoundingClientRect().left + 20, bubbles: true }));
    design.dispatchEvent(new PointerEvent("pointerup", { button: 0, bubbles: true }));
    assertEqual(dialog()?.querySelector(".dialog__title").textContent, "Design · Date History");
    assertEqual(opened.length, 0, "a click is the history, not the note");
    dialog().remove();
    page.focus();
    page.chart.list.dispatchEvent(new KeyboardEvent("keydown", { key: "t", bubbles: true, cancelable: true }));
    assertEqual(dialog()?.querySelector(".dialog__title").textContent, "Design · Date History");
  });
});

test("plan page: on an area's chart a click on a project's bar opens the project", () => {
  withPlanPage(10, ({ section, opened, dialog }) => {
    const bar = section.querySelector(".gantt__bar--project");
    assertTrue(Boolean(bar), "the project's bar is drawn");
    bar.click();
    assertEqual(opened.join(), "1");
    assertEqual(dialog(), null, "an area's chart has no date history");
  });
});

test("date history: before the scope is finalized, only the notice, no first-planned line", async () => {
  const shown = openHistoryDialog({ title: "Build · Date History", rows: [], baseline: "First planned 23 Nov – 4 Dec · the baseline",
    notice: "Scope not finalized: date moves aren't logged yet." });
  const dialog = document.querySelector("dialog.history-dialog");
  assertEqual(dialog.querySelectorAll(".history-dialog__baseline").length, 0);
  assertTrue(dialog.textContent.includes("Scope not finalized"), "the notice shows");
  dialog.querySelector(".dialog__button").click();
  await shown;
});

// changed_at is a UTC moment: its row says the local day the move was made on.
test("BUG-1 date history: a move is dated by its local day, not its UTC day", () => {
  const late = new Date(2026, 10, 29, 23, 30).toISOString();
  const early = new Date(2026, 10, 29, 0, 30).toISOString();
  const moved = new Plan({ phases: [...plan().phases.values()],
    changes: [{ id: 1, note_id: 2, field: "end", old: "2026-11-30", new: "2026-12-02", changed_at: early, reason: "" },
      { id: 2, note_id: 2, field: "end", old: "2026-12-02", new: "2026-12-04", changed_at: late, reason: "" }] });
  assertEqual(dateHistory(tree(), moved, 2, TODAY).rows.map((row) => row.day).join(), "29 Nov,29 Nov");
});

// Working days (weekends and the timesheet's holidays skipped), as the Scope Creep report counts.
test("BUG-2 date history: a move's shift counts working days", () => {
  const moved = new Plan({ phases: [{ id: 2, start: "2026-11-23", end: "2026-11-30", baseline_start: "2026-11-23", baseline_end: "2026-11-25" }],
    changes: [{ id: 1, note_id: 2, field: "end", old: "2026-11-25", new: "2026-11-30", changed_at: "2026-11-24T10:00:00Z", reason: "" }],
    holidays: ["2026-11-26"] });
  assertEqual(dateHistory(tree(), moved, 2, TODAY).rows[0].what, "End +2 d → Mon 30 Nov", "Thu 26 a holiday, Sat and Sun skipped");
});

// ---- spec 081: the forecast ----------------------------------------------------------------
test("gantt: a page's line is drawn over every row with its label; a missed diamond is filled red", async () => {
  await withChart(1200, (chart, root) => {
    const marked = rows();
    marked[3].marks[0].missed = true;
    chart.draw({ rows: marked, today: TODAY, lines: [{ at: dayNumber("2026-12-16"), label: "Work ends" }, { at: dayNumber("2027-06-01"), label: "Off" }] });
    const lines = root.querySelectorAll(".gantt__line");
    assertEqual(lines.length, 1, "a line outside the chart's days is left out");
    assertEqual(lines[0].parentElement, chart.list);
    assertEqual(lines[0].querySelector(".gantt__line-label").textContent, "Work ends");
    const line = lines[0].getBoundingClientRect();
    const grid = chart.list.getBoundingClientRect();
    assertEqual(Math.round(line.top), Math.round(grid.top));
    assertEqual(Math.round(line.bottom), Math.round(grid.bottom));
    const mark = root.querySelector(".gantt__mark");
    assertTrue(mark.classList.contains("gantt__mark--missed"));
    assertEqual(getComputedStyle(mark).backgroundColor, getComputedStyle(mark).borderTopColor, "filled in its border's red");
    chart.draw({ rows: rows(), today: TODAY });
    assertEqual(root.querySelectorAll(".gantt__line, .gantt__mark--missed").length, 0, "no lines given, none drawn");
  });
});

test("gantt: a page's line scrolled under the label column is hidden", async () => {
  await withChart(500, (chart, root) => {
    const long = [{ key: "a", label: "A", kind: "phase", start: dayNumber("2026-11-02"), end: dayNumber("2027-03-01"), marks: [] }];
    chart.draw({ rows: long, today: TODAY, lines: [{ at: dayNumber("2026-11-10"), label: "Work ends" }] });
    const line = root.querySelector(".gantt__line");
    assertTrue(!line.classList.contains("gantt__line--under-labels"));
    chart.scroll.scrollLeft = 2000;
    chart.hideTodayUnderLabels();
    assertTrue(line.classList.contains("gantt__line--under-labels"));
  });
});

// The Plan page's head line on its own sample: Build's open step ends Thu 24 Dec, Go-live Fri 11 Dec.
function withForecastPage({ due = "", tasks, milestoneDone = "" }, body) {
  const notes = new NoteTree([
    { id: 1, parent_id: null, title: "Self-service returns", kind: "project", status: "active", due, updated_at: T },
    { id: 2, parent_id: 1, title: "Build", kind: "phase", updated_at: T },
    { id: 3, parent_id: 2, title: "Go-live", kind: "milestone", updated_at: T },
  ]);
  const forecastPlan = new Plan({
    phases: [{ id: 2, start: "2026-11-30", end: "2026-12-11", baseline_start: "2026-11-30", baseline_end: "2026-12-11" }],
    milestones: [{ id: 3, day: "2026-12-11", baseline_day: "2026-12-11", done_day: milestoneDone }],
    tasks: tasks ?? [{ id: 9, project_id: 1, phase_id: 2, title: "Build US1", start: "2026-12-14", end: "2026-12-24", done: false }],
    holidays: ["2026-12-25"],
  });
  const app = { currentId: 1, tree: notes, plan: forecastPlan, guard: (promise) => promise, open: () => {} };
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const page = new PlanPage(section, { app: () => app, onLeave: () => {} });
    page.show({ tree: notes, plan: forecastPlan, today: new Date(2026, 10, 29) });
    const line = section.querySelector(".plan-page__forecast");
    return body({ section, line, chip: line.querySelector(".chip"), text: line.querySelector(".plan-page__forecast-text") });
  } finally {
    section.remove();
  }
}

test("plan page: the forecast line, late, with a work-ends line on the chart", () => {
  withForecastPage({}, ({ section, line, chip, text }) => {
    assertTrue(!line.hidden);
    // In the head line under the title row, before 080's booked work.
    assertEqual(line.parentElement.previousElementSibling, section.querySelector(".plan-page__head"), "under the title row");
    assertEqual(line.nextElementSibling, section.querySelector(".plan-page__work"), "before the booked work");
    assertEqual(chip.textContent, "9 working days late");
    assertTrue(chip.classList.contains("chip--danger"));
    assertEqual(text.textContent, "Work ends Thu 24 Dec · Go-live Fri 11 Dec");
    assertEqual(section.querySelector(".gantt__line-label")?.textContent, "Work ends");
    assertTrue(section.querySelector(".gantt__mark").classList.contains("gantt__mark--missed"));
  });
});

test("plan page: the forecast line, spare against the Due, and with no target", () => {
  withForecastPage({ due: "2026-12-29" }, ({ chip, text }) => {
    assertEqual(chip.textContent, "2 d spare");
    assertTrue(chip.classList.contains("chip--caution"));
    assertEqual(text.textContent, "Work ends Thu 24 Dec · Due Tue 29 Dec");
  });
  withForecastPage({ milestoneDone: "2026-12-11" }, ({ chip, text }) => {
    assertEqual(chip, null, "no target: no chip");
    assertEqual(text.textContent, "Work ends Thu 24 Dec");
  });
});

test("plan page: with every step done the forecast line and the work-ends line are gone", () => {
  const done = [{ id: 9, project_id: 1, phase_id: 2, title: "Build US1", start: "2026-12-14", end: "2026-12-24", done: true }];
  withForecastPage({ tasks: done }, ({ section, line }) => {
    assertTrue(line.hidden);
    assertEqual(section.querySelectorAll(".gantt__line").length, 0);
  });
});
