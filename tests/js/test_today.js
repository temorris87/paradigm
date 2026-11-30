// Today: the Now block, the day's timeline with free gaps, the ranked Up Next, project status,
// capacity and the first free slot, and the page's keys.
import { Meetings } from "../../static/js/meetings/meetings-model.js";
import { prepFor, prepText } from "../../static/js/meetings/prep-model.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { Records } from "../../static/js/records/records-model.js";
import { StatusLogs } from "../../static/js/status/status-model.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { TODAY_KEYS } from "../../static/js/today/today-keys.js";
import { hintsOf } from "../../static/js/ui/key-hints.js";
import { dayTimeline, nowBlock, projectRows, upNext } from "../../static/js/today/today-model.js";
import { TodayPage } from "../../static/js/today/today-page.js";
import { todayActions } from "../../static/js/today/today-actions.js";
import { dayCapacity, firstFreeSlot, hoursText, workingSpans } from "../../static/js/week/capacity.js";
import { countingReveals } from "./reveals.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const T = "2026-11-01T12:00:00.000Z";
// Monday 23 November 2026, 10:00.
const NOW = new Date(2026, 10, 23, 10, 0);
const NOTES = [
  { id: 1, parent_id: null, title: "Event bus", kind: "project", status: "active", updated_at: T },
  { id: 2, parent_id: null, title: "Gateway", kind: "project", status: "active", updated_at: T },
  { id: 3, parent_id: null, title: "Cache", kind: "project", status: "on_hold", updated_at: T },
  { id: 4, parent_id: null, title: "Priya Shah", kind: "person", updated_at: T },
  { id: 5, parent_id: 1, title: "Architecture review", kind: "meeting", updated_at: T },
  { id: 6, parent_id: 1, title: "Exactly-once?", kind: "question", updated_at: T },
  { id: 7, parent_id: 2, title: "Owner?", kind: "question", updated_at: T },
  { id: 8, parent_id: null, title: "Auth", kind: "project", status: "active", updated_at: T },
];
const task = (id, noteId, title, more = {}) => ({ id, note_id: noteId, parent_id: null, title, notes: "", due: "", delegate_id: null,
  follow_up: "", done: false, done_day: "", position: id, snoozed_until: "", ...more });
const TASKS = [
  task(10, 1, "Draft ADR", { due: "2026-11-20" }),
  task(11, 1, "Load-test numbers", { delegate_id: 4, follow_up: "2026-11-19" }),
  task(12, 2, "Rate-limit review", { due: "2026-11-23" }),
  task(13, 1, "Retry semantics", { due: "2026-11-25" }),
  task(14, 8, "Pick token store"),
  task(15, 3, "Cache thing", { due: "2026-11-20" }),
  task(16, 2, "Snoozed", { due: "2026-11-20", snoozed_until: "2026-11-24" }),
  task(17, 1, "Done one", { due: "2026-11-20", done: true }),
  task(18, 2, "Sunset plan", { due: "2026-12-20" }),
];
const SESSIONS = [{ id: 1, task_id: 10, day: "2026-11-23", start: "09:30", end: "11:00" },
  { id: 2, task_id: 12, day: "2026-11-23", start: "15:00", end: "16:30" }];
const MEETINGS = [{ id: 5, day: "2026-11-23", time: "11:00", end_time: "12:00", cancelled: false, attendees: [4] }];
const RECORDS = [{ id: 6, kind: "question", day: "2026-11-02", people: [4], answered: "" },
  { id: 7, kind: "question", day: "2026-11-20", people: [], answered: "" }];
const SETTINGS = { settings: { day_start: "08:00", day_end: "17:00", lunch_start: "12:00", lunch_end: "13:00" }, upcoming: [] };
const ctx = (more = {}) => ({ tree: new NoteTree(NOTES), tasks: new Tasks(TASKS), sessions: SESSIONS, meetings: new Meetings(MEETINGS),
  records: new Records(RECORDS), timeSettings: SETTINGS, statusLogs: new StatusLogs([
    { id: 1, note_id: 1, day: "2026-11-20", health: "at_risk", text: "Design slipped. ADR waits.", created_at: T },
    { id: 2, note_id: 2, day: "2026-11-01", health: "on_track", text: "Fine.", created_at: T }]), ...more });

test("today: Up Next: today's follow-ups first, then overdue, due today, due soon, old questions; no next actions", () => {
  const items = upNext(ctx(), NOW);
  assertEqual(items.map((item) => `${item.reason}:${item.title}`).join(" | "),
    "from Thu:Load-test numbers | was due Fri:Draft ADR | Due today:Rate-limit review | Due WED:Retry semantics"
    + " | Asked 21 d:Exactly-once?");
  assertEqual(items.map((item) => item.group).join(), "follow,late,week,week,questions", "grouped (spec 057), ranked in each");
  assertEqual(items[1].place, "in calendar".replace("in calendar", "09:30"), "a block today shows its time");
  assertEqual(items[0].glyph + items[0].place, "→nudge");
  assertEqual(items[3].place, "s schedule");
  assertEqual(items[4].glyph + items[4].place, "?answer");
  assertTrue(!items.some((item) => ["Cache thing", "Snoozed", "Done one", "Sunset plan", "Pick token store"].includes(item.title)),
    "on hold, snoozed, done, far-off and undated tasks stay out");
  assertTrue(!items.some((item) => item.reasonKind === "next"), "no next actions");
});

test("today: the Now block, else the next one", () => {
  const block = nowBlock(ctx(), NOW);
  assertEqual([block.entry.task.title, block.elapsed, block.left, block.next].join(), "Draft ADR,30,60,false");
  const later = nowBlock(ctx(), new Date(2026, 10, 23, 13, 0));
  assertEqual([later.entry.task.title, later.next].join(), "Rate-limit review,true");
  assertEqual(nowBlock(ctx(), new Date(2026, 10, 23, 17, 0)), null);
});

test("today: the day's timeline: blocks, meetings with prep, free gaps, a Log status reminder", () => {
  const { capacity, rows } = dayTimeline(ctx(), NOW);
  assertEqual(rows.map((row) => `${row.time} ${row.kind} ${row.title}${row.current ? " *" : ""}${row.past ? " (past)" : ""}`).join(" | "),
    "09:30 task Draft ADR * | 11:00 meeting Architecture review | 13:00 free 2 h free | 15:00 task Rate-limit review"
    + " | 16:30 free 30 min free | 16:30 suggest Log Status");
  assertEqual(rows[1].detail, "prep: 1 question, 1 follow-up");
  assertEqual([capacity.workMin, capacity.meetingMin, capacity.focusMin, capacity.freeMin].join(), "480,60,180,240");
});

test("today: projects with their latest status; on hold last; stale and never logged", () => {
  const rows = projectRows(ctx(), NOW);
  assertEqual(rows.map((row) => `${row.title}:${row.health}:${row.stale ? "stale" : ""}`).join(),
    "Auth:none:stale,Event bus:at_risk:,Gateway:on_track:stale,Cache:on_hold:");
  assertEqual(rows[1].line, "Design slipped.");
});

test("capacity: working spans without lunch; the first free slot skips the past, busy time and weekends", () => {
  assertEqual(JSON.stringify(workingSpans({})), "[[480,720],[780,1020]]");
  assertEqual(JSON.stringify(workingSpans({ lunch_start: "", lunch_end: "" })), "[[480,1020]]");
  const c = ctx();
  assertEqual(JSON.stringify(firstFreeSlot(c, { length: 60, from: { day: "2026-11-23", minute: 10 * 60 + 5 }, settings: SETTINGS.settings })),
    JSON.stringify({ day: "2026-11-23", start: 13 * 60, end: 14 * 60 }));
  const friday = firstFreeSlot(c, { length: 60, from: { day: "2026-11-27", minute: 17 * 60 }, settings: SETTINGS.settings });
  assertEqual(friday.day, "2026-11-30", "past Friday's hours: Monday, not the weekend");
  assertEqual(firstFreeSlot(c, { length: 600, from: { day: "2026-11-23", minute: 0 }, until: "2026-11-24", settings: {} }), null);
  assertEqual(dayCapacity(c, "2026-11-28", SETTINGS.settings).meetingMin, 0);
  assertEqual([hoursText(90), hoursText(45), hoursText(180)].join(), "1.5 h,45 min,3 h");
});

test("prep: open questions with the attendees, what they owe, last time", () => {
  const prep = prepFor(ctx(), 5, NOW);
  assertEqual(prep.questions.map((entry) => entry.note.title).join(), "Exactly-once?");
  assertEqual(prep.waiting.map((entry) => `${entry.task.title}${entry.late ? " (late)" : ""}`).join(), "Load-test numbers (late)");
  assertEqual(prepText({ questions: [], waiting: [] }), "");
});

// Up next's chosen tab kept here, not in this browser's localStorage.
function memoryStorage() {
  const stored = {};
  return { getItem: (name) => stored[name] ?? null, setItem: (name, value) => { stored[name] = String(value); } };
}

test("today: keys from the table; the page starts on Up next and runs its actions", () => {
  assertTrue(TODAY_KEYS.every((entry) => entry.help));
  assertEqual(hintsOf(TODAY_KEYS).map(({ cap }) => cap).join(), "j k,h l,Space,s,d,z,o");
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const calls = [];
    const page = new TodayPage(section, { onOpen: (id) => calls.push(`open ${id}`), onLeave: () => calls.push("leave"), today: () => NOW,
      actions: { done: (id, done) => calls.push(`done ${id} ${done}`), schedule: (id) => calls.push(`schedule ${id}`),
        snooze: (id) => calls.push(`snooze ${id}`), answer: (id) => calls.push(`answer ${id}`), extend: (id) => calls.push(`extend ${id}`),
        followedUp: (id) => calls.push(`followed ${id}`) }, storage: memoryStorage() });
    page.show(ctx());
    const key = (k) => page.list.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    const active = () => document.getElementById(page.list.getAttribute("aria-activedescendant")).textContent;
    assertTrue(active().includes("Draft ADR"), `opens on Late Tasks: ${active()}`);
    key(">");
    assertTrue(active().startsWith("FROM THU"), active());
    key("s");
    key("z");
    key(" ");
    key("<");
    key(" ");
    key(">");
    key(">");
    key("s");
    assertEqual(calls.join("|"), "snooze 11|followed 11|done 10 true|schedule 12",
      "s never places a follow-up (it is someone else's); Space logs it");
    key("<");
    key("<");
    key("g");
    key("g");
    key("o");
    assertEqual(calls.pop(), "open 1");
    section.querySelector(".today-now__button--done").click();
    assertEqual(calls.pop(), "done 10 true");
    assertEqual(section.querySelector(".today-now__left").textContent, "1 h left");
    key("Escape");
    assertEqual(calls.pop(), "leave");
  } finally {
    section.remove();
  }
});

test("today: h and l cross the columns (Now, Next, the side), ← → too; no wrap", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const page = new TodayPage(section, { onOpen: () => {}, onLeave: () => {}, today: () => NOW, actions: {} });
    page.show(ctx());
    // today.css's three columns (the test page loads no CSS).
    Object.assign(page.list.style, { display: "grid", gridTemplateColumns: "300px 400px 250px", alignItems: "start" });
    const key = (k) => page.list.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    const column = () => {
      const node = document.getElementById(page.list.getAttribute("aria-activedescendant"));
      return ["now", "next", "side"].find((name) => node.closest(`.today__col--${name}`));
    };
    assertEqual(column(), "next", "it starts on Up Next");
    key("h");
    assertEqual(column(), "now");
    key("h");
    assertEqual(column(), "now", "no wrap past the first column");
    key("l");
    assertEqual(column(), "next");
    key("l");
    assertEqual(column(), "side");
    key("l");
    assertEqual(column(), "side", "no wrap past the last column");
    key("ArrowLeft");
    assertEqual(column(), "next", "← as h");
    key("ArrowRight");
    assertEqual(column(), "side", "→ as l");
  } finally {
    section.remove();
  }
});

test("today: File all… is F (f is the window's follow mode); the Inbox's button says F", () => {
  assertEqual(TODAY_KEYS.find((entry) => entry.action === "fileAll").keys.join(), "F");
  assertTrue(!TODAY_KEYS.some((entry) => entry.keys.includes("f")), "no f on Today");
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const calls = [];
    const page = new TodayPage(section, { onOpen: () => {}, onLeave: () => {}, today: () => NOW,
      actions: { fileAll: () => calls.push("file all") } });
    const loose = { id: 50, parent_id: null, title: "Loose note", kind: null, updated_at: T };
    page.show(ctx({ tree: new NoteTree([...NOTES, loose]) }));
    assertEqual(section.querySelector(".today__file-all").textContent, "File All…", "no key cap inside");
    const key = (k, shiftKey = false) => page.list.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true, cancelable: true }));
    key("f");
    assertEqual(calls.join(), "", "f does nothing on Today itself");
    key("F", true);
    assertEqual(calls.join(), "file all");
  } finally {
    section.remove();
  }
});

test("today: under 1400 px the columns stack in one; h and l do nothing rather than go up or down", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const page = new TodayPage(section, { onOpen: () => {}, onLeave: () => {}, today: () => NOW, actions: {} });
    page.show(ctx());
    // today.css under 1400 px: one column, each column's parts laid out in it (display: contents).
    Object.assign(page.list.style, { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", width: "600px" });
    for (const column of page.list.querySelectorAll(".today__col")) column.style.display = "contents";
    const key = (k) => page.list.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    const at = () => page.list.getAttribute("aria-activedescendant");
    const start = at();
    for (const k of ["h", "l", "ArrowLeft", "ArrowRight"]) {
      key(k);
      assertEqual(at(), start, `${k} stays on Up Next's row`);
    }
    key("j");
    assertTrue(at() !== start, "j still moves");
  } finally {
    section.remove();
  }
});

test("week: estimates parse and read back; the tray groups and the due strip", async () => {
  const { parseEstimate, estimateText } = await import("../../static/js/tasks/tasks-model.js");
  const { trayGroups, dueChips, weekSummary } = await import("../../static/js/week/tray-model.js");
  assertEqual(["30", "45m", "1.5 h", "2h", "2h30", "1:15", "90 min", ""].map(parseEstimate).join(), "30,45,90,120,150,75,90,");
  let failed = false;
  try { parseEstimate("soon"); } catch { failed = true; }
  assertTrue(failed, "a word is not an estimate");
  assertEqual([estimateText(90), estimateText(45), estimateText(120), estimateText(null)].join(), "1.5 h,45 min,2 h,");
  const data = { ...ctx(), tasks: new Tasks(TASKS.map((each) => (each.id === 13 ? { ...each, estimate_min: 120 } : each))) };
  const groups = trayGroups(data, "2026-11-23", "2026-11-23");
  assertEqual(groups.map((group) => `${group.key}:${group.items.map((item) => item.entry.task.title).join("+")}`).join(" | "),
    "late:Draft ADR+Snoozed | follow:Load-test numbers | week:Rate-limit review+Retry semantics | later:Sunset plan"
    + " | undated:Pick token store",
    "snoozing only leaves Today's Up Next");
  const meta = (item) => item.meta.map(([text]) => text).join(" · ");
  assertEqual(meta(groups[0].items[0]), "Event bus · was due Fri 20 Nov · placed Mon");
  assertEqual(meta(groups[2].items[1]) + ` [${groups[2].items[1].estimate}]`, "Event bus · due Wed · not placed [2 h]");
  assertEqual(meta(groups[3].items[0]), "Gateway · due Sun 20 Dec · not placed");
  assertEqual(meta(groups[4].items[0]), "Auth · not placed");
  const chips = dueChips(data, ["2026-11-23", "2026-11-24", "2026-11-25"]);
  assertEqual(chips["2026-11-23"].map((chip) => chip.label).join(), "◆ Due · Rate-limit review");
  assertEqual(chips["2026-11-25"].map((chip) => `${chip.kind}:${chip.label}`).join(), "unplaced:Due · Retry semantics — not placed");
  const total = weekSummary(data, ["2026-11-23", "2026-11-28"], SETTINGS.settings);
  assertEqual([total.meetingMin, total.focusMin, total.freeMin].join(), "60,180,240", "the weekend doesn't count");
});

test("context strip: the block on now and the next meeting within 2 h; nothing near, nothing", async () => {
  const { contextOf } = await import("../../static/js/today/today-model.js");
  const strip = contextOf(ctx(), NOW);
  assertEqual([strip.block.entry.task.title, strip.next.note.title, strip.next.start].join(), "Draft ADR,Architecture review,660");
  const later = contextOf(ctx(), new Date(2026, 10, 23, 13, 0));
  assertEqual(later, null, "13:00: no block on, and no meeting before 15:00");
});

test("today: h from the leftmost column does nothing; the cursor and the focus stay (spec 054)", () => {
  const section = document.createElement("section");
  document.body.append(section);
  const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  try {
    const page = new TodayPage(section, { onOpen: () => {}, onLeave: () => {}, today: () => NOW, actions: {} });
    page.show(ctx());
    Object.assign(page.list.style, { display: "grid", gridTemplateColumns: "300px 400px 250px", alignItems: "start" });
    page.focus();
    const first = page.list.getAttribute("aria-activedescendant");
    press("h");
    const row = page.list.getAttribute("aria-activedescendant");
    assertTrue(row !== first, "Up next has Now on its left: h moves there");
    press("h");
    assertEqual(page.list.getAttribute("aria-activedescendant"), row, "the leftmost column: the cursor stays");
    assertEqual(document.activeElement, page.list, "and the focus");
  } finally {
    section.remove();
  }
});

test("today: its first draw and a redraw never scroll to the cursor; j does", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    countingReveals((reveals) => {
      const page = new TodayPage(section, { onOpen: () => {}, onLeave: () => {}, today: () => NOW, actions: {} });
      page.show(ctx());
      page.show(ctx());
      assertEqual(reveals(), 0, "drawn twice: no scroll");
      page.list.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true, cancelable: true }));
      assertEqual(reveals(), 1, "j: the row comes into view");
    });
  } finally {
    section.remove();
  }
});

test("today: stacked (under 1100 px) h does nothing", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const page = new TodayPage(section, { onOpen: () => {}, onLeave: () => {}, today: () => NOW, actions: {} });
    page.show(ctx());
    Object.assign(page.list.style, { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", width: "600px" });
    for (const column of page.list.querySelectorAll(".today__col")) column.style.display = "contents";
    page.focus();
    const row = page.list.getAttribute("aria-activedescendant");
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "h", bubbles: true, cancelable: true }));
    assertEqual(page.list.getAttribute("aria-activedescendant"), row, "no column on the left: the cursor stays");
    assertEqual(document.activeElement, page.list);
  } finally {
    section.remove();
  }
});

// ---- Up Next's task tabs (spec 065) ------------------------------------------------------

test("today: Up Next's tabs: counts, a group alone, < > wrap round, the tab remembered, Nothing here", () => {
  const stored = {};
  const storage = { getItem: (name) => stored[name] ?? null, setItem: (name, value) => { stored[name] = String(value); } };
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const page = new TodayPage(section, { onOpen() {}, onLeave() {}, today: () => NOW, actions: {}, storage });
    page.show(ctx());
    const key = (k) => page.list.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    const tabs = () => [...section.querySelectorAll(".today-next [role=tab]")];
    const chosen = () => tabs().find((tab) => tab.getAttribute("aria-selected") === "true").dataset.tab;
    const titles = () => [...section.querySelectorAll(".today-next__title")].map((node) => node.firstChild.textContent).join();
    assertEqual(tabs().map((tab) => tab.getAttribute("aria-label")).join("|"),
      "Late Tasks · 1|Follow Up · 1|Due This Week · 2|Later · 0|No Due Date · 0|Questions · 1", "no All; Questions last");
    assertEqual(tabs().map((tab) => tab.querySelector(".badge")?.className ?? "-").join("|"),
      "badge badge--danger|badge badge--info|badge badge--neutral|-|-|badge badge--info");
    assertEqual(chosen(), "late", "nothing remembered: the first tab with items");
    assertEqual(titles(), "Draft ADR");
    key(">");
    assertEqual(chosen(), "follow");
    assertEqual(titles(), "Load-test numbers");
    assertEqual(stored["paradigm.today.upNextTab"], "follow", "remembered");
    assertEqual(page.activeItem().title, "Load-test numbers", "the cursor on the first row shown");
    key(">");
    key("j");
    assertEqual(page.activeItem().title, "Retry semantics", "j k pass over the tab row");
    key(">");
    assertEqual(section.querySelector(".today-next .today__empty").textContent, "Nothing here");
    assertTrue(tabs()[3].classList.contains("task-tabs__tab--empty") && !tabs()[3].querySelector(".badge"), "Later: dimmed, no badge");
    key(">");
    key(">");
    assertEqual(chosen(), "questions", "after No Due Date: Questions");
    assertEqual(titles(), "Exactly-once?", "the open questions");
    key(">");
    assertEqual(chosen(), "late", "Questions wraps to Late Tasks");
    key("<");
    assertEqual(chosen(), "questions");
    tabs()[0].click();
    assertEqual(chosen(), "late");
    assertEqual(titles(), "Draft ADR");
    const again = new TodayPage(document.createElement("section"), { onOpen() {}, onLeave() {}, today: () => NOW, actions: {}, storage });
    assertEqual(again.upNextTab, "late", "kept over a reload");
    stored["paradigm.today.upNextTab"] = "all";
    page.show(ctx());
    assertEqual(chosen(), "late", "a stored All from before: the first tab with items");
  } finally {
    section.remove();
  }
});

test("today: Plan the Week ↗ in Up Next's heading opens the Week (as g w); mouse only", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const calls = [];
    const page = new TodayPage(section, { onOpen: (id) => calls.push(`open ${id}`), onLeave: () => {}, today: () => NOW,
      actions: { planWeek: () => calls.push("week") }, storage: memoryStorage() });
    page.show(ctx());
    const button = section.querySelector(".today-next__heading .today-next__plan");
    assertEqual(button.textContent, "Plan the Week ↗");
    assertEqual(button.tabIndex, -1, "the page stays one focus stop");
    button.click();
    assertEqual(calls.join(), "week", "opens the Week, no row opened");
    let opened = 0;
    todayActions({ guard: (work) => work, calendarCommand: () => { opened += 1; } }).planWeek();
    assertEqual(opened, 1, "the action is the Week's opener");
  } finally {
    section.remove();
  }
});

test("today: the side column runs Projects, On call, the Inbox, and } follows it", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const page = new TodayPage(section, { onOpen: () => {}, onLeave: () => {}, today: () => NOW, actions: {}, storage: memoryStorage() });
    const onCall = { of: () => [{ role: "Primary", name: "Tom Reyes" }] };
    const loose = { id: 50, parent_id: null, title: "Loose note", kind: null, updated_at: T };
    page.show(ctx({ onCall, tree: new NoteTree([...NOTES, loose]) }));
    const side = section.querySelector(".today__col--side");
    assertEqual([...side.children].map((node) => node.className).join(), "today-projects,today-oncall,today-inbox");
    const parts = [...new Set(page.options.map((option) => option.part))];
    assertEqual(parts.join(), "next,day,projects,oncall,inbox");
  } finally {
    section.remove();
  }
});
