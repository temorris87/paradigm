// The Week's Worked On tab, drawn (static/js/week/worked-page.js, spec 107) with a fake API:
// the tab, its columns, its keys (j k h l, Enter, [ ] t), what Enter opens, and a redraw after
// the other window saved fetching the week again.
import { WeekPage } from "../../static/js/week/week-page.js";
import { WorkedPage } from "../../static/js/week/worked-page.js";
import { DAYS, NOTES, TODAY, opsLogs, sample } from "./worked-helpers.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = async () => {
  for (let i = 0; i < 5; i += 1) await tick();
};
const press = (target, key) => target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

function setUp() {
  const asked = [];
  const opened = [];
  let days = DAYS;
  const api = { worked: async (from, to) => {
    asked.push(`${from}..${to}`);
    return from === "2026-12-07" ? days : [];
  } };
  const app = { ...sample({ notes: [...NOTES, ...opsLogs(40)] }), guard: (promise) => promise, fail: (error) => { throw error; },
    showTask: async (id) => opened.push(`task ${id}`), openInNoteWindow: (id) => opened.push(`note window ${id}`),
    open: async (id) => opened.push(`open ${id}`) };
  const root = document.createElement("div");
  const bar = document.createElement("div");
  const node = () => {
    const each = document.createElement("div");
    each.tabIndex = -1;
    return each;
  };
  const parts = { plan: node(), time: node(), oncall: node(), worked: node() };
  root.append(bar, parts.plan, parts.time, parts.oncall, parts.worked);
  document.body.append(root);
  const week = new WeekPage({ root, bar, ...parts, today: () => TODAY });
  const worked = new WorkedPage({ root: parts.worked, api, app: () => app, today: () => TODAY, onMove: (step) => week.moveWeek(step) });
  const quiet = { show() {}, setMonday() {}, focus() {} };
  week.hold(quiet, quiet, quiet, worked);
  return { week, worked, body: parts.worked, tabs: parts, asked, opened, app, root, setDays: (list) => { days = list; } };
}

const heads = (body) => [...body.querySelectorAll(".worked__head .worked__date")].map((node) => node.textContent).join();
const selected = (body) => body.querySelector('.worked__row[aria-selected="true"]');

test("worked page: the fourth tab shows the week's days, fetched for that week", async () => {
  const { week, body, tabs, asked, root } = setUp();
  try {
    const tab = week.bar.tabs.at(-1);
    assertEqual(week.bar.tabs.map((each) => each.textContent).join(), "Plan,Timesheet,On Call,Worked On");
    tab.click();
    await settle();
    assertEqual(week.view, "worked");
    assertEqual(tab.getAttribute("aria-selected"), "true");
    assertTrue(!body.hidden && tabs.plan.hidden && tabs.time.hidden && tabs.oncall.hidden, "only Worked On shows");
    assertEqual(asked.at(-1), "2026-12-07..2026-12-13");
    assertEqual(heads(body), "Mon 7 Dec,Tue 8 Dec,Wed 9 Dec,Thu 10 Dec,Fri 11 Dec,Sat 12 Dec");
    assertEqual(body.querySelector(".worked__day--today .chip")?.textContent, "Today");
    assertEqual(body.querySelector('.worked__day[data-day="2026-12-08"] .worked__empty').textContent, "Nothing recorded.");
    assertEqual(selected(body).textContent, "NotesPlan rollout", "the cursor starts on today's first row");
    assertEqual(document.activeElement, selected(body), "and the focus with it");
    const rows = [...body.querySelectorAll(".worked__row")];
    assertTrue(rows.length && rows.every((row) => row.getAttribute("role") === "option"), "rows are options, so `f` reaches them");
    assertEqual(selected(body).parentElement.getAttribute("role"), "listbox");
  } finally {
    root.remove();
  }
});

test("worked page: j k h l move, Enter opens each kind as it should", async () => {
  const { week, body, opened, root } = setUp();
  try {
    week.show("worked");
    await settle();
    press(document.activeElement, "j");
    assertEqual(selected(body).textContent, "EditedSpec");
    press(document.activeElement, "Enter");
    press(document.activeElement, "k");
    press(document.activeElement, "Enter");
    for (let i = 0; i < 2; i += 1) press(document.activeElement, "j");
    assertEqual(selected(body).textContent, "MetStandup");
    press(document.activeElement, "Enter");
    press(document.activeElement, "j");
    press(document.activeElement, "Enter");
    assertEqual(opened.join(), "note window 20,task 2,open 21,open 23", "a note, a task, a meeting, a record");
    press(document.activeElement, "l");
    assertEqual(selected(body).closest(".worked__day").dataset.day, "2026-12-09", "l skips the empty Tuesday");
    assertEqual(selected(body).textContent, "EditedScratch", "the nearest row: the same place down the day");
    press(document.activeElement, "h");
    assertEqual(selected(body).closest(".worked__day").dataset.day, "2026-12-07");
    assertEqual(document.activeElement, selected(body));
    selected(body).parentElement.querySelector('.worked__row[data-kind="done"]').click();
    assertEqual(opened.at(-1), "task 1", "a click opens the row");
    assertEqual(selected(body).textContent, "DoneWrite docs", "and moves the cursor to it");
  } finally {
    root.remove();
  }
});

test("worked page: [ ] t move the week, and its days are fetched", async () => {
  const { week, body, asked, root } = setUp();
  try {
    week.show("worked");
    await settle();
    press(document.activeElement, "[");
    await settle();
    assertEqual(week.monday, "2026-11-30");
    assertEqual(asked.at(-1), "2026-11-30..2026-12-06");
    assertEqual(heads(body), "Mon 30 Nov,Tue 1 Dec,Wed 2 Dec,Thu 3 Dec,Fri 4 Dec");
    assertEqual(body.querySelectorAll(".worked__empty").length, 5, "each empty day says so");
    body.focus();
    press(body, "t");
    await settle();
    assertEqual(asked.at(-1), "2026-12-07..2026-12-13");
    press(body, "]");
    await settle();
    assertEqual(asked.at(-1), "2026-12-14..2026-12-20");
  } finally {
    root.remove();
  }
});

test("worked page: the app's redraw after the other window saved fetches the week again", async () => {
  const { week, body, asked, setDays, root } = setUp();
  try {
    week.show("worked");
    await settle();
    const before = asked.length;
    setDays([...DAYS, { day: "2026-12-10", notes: [13], tasks: [] }]);
    week.redraw({});
    await settle();
    assertEqual(asked.length, before + 1, "fetched again");
    assertTrue(body.querySelector('.worked__day[data-day="2026-12-10"]').textContent.includes("Style guide"), "the new row, no reload");
    assertEqual(selected(body).textContent, "NotesPlan rollout", "the cursor stays where it was");
    week.show("timesheet");
    week.redraw({});
    await settle();
    assertEqual(asked.length, before + 1, "another tab shown: no fetch");
  } finally {
    root.remove();
  }
});

test("worked page: a redraw keeps a long column's cursor row in sight", async () => {
  const { week, body, setDays, root } = setUp();
  const style = document.createElement("style");
  style.textContent = ".worked__rows { display: block; height: 120px; overflow-y: auto; } .worked__row { height: 24px; }";
  document.head.append(style);
  const logs = opsLogs(40).map((each) => each.id);
  setDays([{ day: "2026-12-07", notes: logs, tasks: [] }]);
  try {
    week.show("worked");
    await settle();
    body.querySelector(".worked__row").focus();
    for (let i = 0; i < 30; i += 1) press(document.activeElement, "j");
    assertEqual(selected(body).textContent, "EditedOps log 31", "j moved down the column");
    const column = () => body.querySelector('.worked__day[data-day="2026-12-07"] .worked__rows');
    const before = column().scrollTop;
    assertTrue(before > 0, "the column scrolled to follow the cursor");
    week.redraw({});
    await settle();
    const row = selected(body).getBoundingClientRect();
    const box = column().getBoundingClientRect();
    assertTrue(row.top >= box.top - 1 && row.bottom <= box.bottom + 1, "the cursor row is still in sight (a pixel for rounding)");
    assertEqual(document.activeElement, selected(body), "focus stays on it");
  } finally {
    style.remove();
    root.remove();
  }
});
