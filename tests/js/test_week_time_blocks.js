// Sick and Time Off as time blocks on the Week (spec 073): a timed day off from pto and the
// settings, its busy range (free hours, gaps, s), its block and line, the grid without a chip,
// and the page's drop, move, Edit…, Remove and Undo against a fake API.
import { CalendarPage } from "../../static/js/calendar/calendar-page.js";
import { GridView } from "../../static/js/calendar/grid-view.js";
import { calendarBlocks, offDetail } from "../../static/js/calendar/week-model.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { Meetings } from "../../static/js/meetings/meetings-model.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { dayCapacity, dayOff, firstFreeSlot, freeGaps, isWorkingDay, offSpans, timeOffBlocks, timeOffDays } from "../../static/js/week/capacity.js";
import { entryFor, movedText, offTimes } from "../../static/js/week/time-off-model.js";
import { dayText } from "../../static/js/ui/dates.js";
import { closeMenu, openedMenu } from "../../static/js/ui/menu.js";
import { assertEqual as same, assertTrue, test } from "./harness.js";

const assertEqual = (actual, expected, message) => same(JSON.stringify(actual), JSON.stringify(expected), message);
const WORK = { day_start: "08:00", day_end: "17:00", lunch_start: "12:00", lunch_end: "13:00" };
// Mon 23 Nov .. Sun 29 Nov 2026.
const DAYS = ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"];
const SICK = { id: 7, kind: "sick", first: "2026-11-23", last: "2026-11-23", hours: 3, note: "doctor", start: "14:00", end: "17:00" };
const UNTIMED = { id: 8, kind: "time_off", first: "2026-11-27", last: "2026-11-27", hours: 0, note: "", start: "", end: "" };
const PTO = [
  { day: "2026-11-23", kind: "sick", name: "Sick", hours: 3, id: 7, first: "2026-11-23", last: "2026-11-23", start: "14:00", end: "17:00" },
  { day: "2026-11-27", kind: "time_off", name: "Time Off", hours: 8, id: 8, first: "2026-11-27", last: "2026-11-27", start: "", end: "" },
];
const EMPTY = { sessions: [] };

function settingsFor(pto = PTO, timeOff = [SICK, UNTIMED]) {
  return { ...WORK, off: timeOffDays({ time_off: timeOff }, pto, DAYS), offBlocks: timeOffBlocks({ time_off: timeOff }, pto, DAYS) };
}

test("time blocks: a timed day off carries its minutes, from pto and past the week from the settings", () => {
  const blocks = timeOffBlocks({ time_off: [SICK, UNTIMED] }, PTO, DAYS);
  const [sick] = blocks["2026-11-23"];
  assertEqual([sick.start, sick.end, sick.note], [14 * 60, 17 * 60, "doctor"]);
  assertEqual(blocks["2026-11-27"], undefined, "\"\": untimed, not a block");
  const off = timeOffDays({ time_off: [SICK, UNTIMED] }, PTO, DAYS);
  assertEqual([off["2026-11-23"], off["2026-11-27"].start, off["2026-11-27"].end], [undefined, null, null], "untimed: the chip's");
  const later = timeOffBlocks({ time_off: [{ ...SICK, first: "2026-12-01", last: "2026-12-01", start: "09:00", end: "12:00" }] }, [], DAYS);
  assertEqual([later["2026-12-01"][0].start, later["2026-12-01"][0].end], [540, 720]);
  // An older answer without start and end: the settings' entry has them.
  const older = timeOffBlocks({ time_off: [SICK] }, [{ day: "2026-11-23", kind: "sick", name: "Sick", hours: 3, id: 7 }], DAYS);
  assertEqual(older["2026-11-23"][0].start, 840);
});

test("time blocks: a timed day off is busy time: free hours, gaps, never a whole day", () => {
  const settings = settingsFor();
  assertEqual(dayOff("2026-11-23", settings), null, "a block isn't an untimed day off");
  assertEqual(offSpans("2026-11-23", settings), [[840, 1020]]);
  assertEqual(offSpans("2026-11-27", settings), [], "untimed: no range");
  assertTrue(isWorkingDay("2026-11-23", settings), "still a working day");
  const room = dayCapacity(EMPTY, "2026-11-23", settings);
  assertEqual([room.workMin, room.freeMin], [300, 300], "8 h less 3 h");
  assertEqual(freeGaps(EMPTY, "2026-11-23", settings), [[480, 720], [780, 840]]);
  // Over lunch, only its working minutes count.
  const lunch = settingsFor([{ ...PTO[0], start: "11:00", end: "14:00" }]);
  assertEqual(dayCapacity(EMPTY, "2026-11-23", lunch).workMin, 360);
  // A task block under it isn't counted twice.
  const busy = { sessions: [{ id: 1, task_id: 1, day: "2026-11-23", start: "15:00", end: "16:00" }] };
  assertEqual(dayCapacity(busy, "2026-11-23", settings).focusMin, 0);
});

test("time blocks: a day can hold an untimed day off and several blocks, as pto sends them", () => {
  const pto = [
    { day: "2026-11-24", kind: "sick", name: "Sick", hours: 2, id: 9, first: "2026-11-24", last: "2026-11-24", start: "", end: "" },
    { day: "2026-11-24", kind: "time_off", name: "Time Off", hours: 1, id: 10, first: "2026-11-24", last: "2026-11-24", start: "09:00", end: "10:00" },
    { day: "2026-11-24", kind: "sick", name: "Sick", hours: 1, id: 11, first: "2026-11-24", last: "2026-11-24", start: "15:00", end: "16:00" },
  ];
  const settings = settingsFor(pto, []);
  assertEqual(settings.off["2026-11-24"].id, 9, "the untimed one is the chip");
  assertEqual(settings.offBlocks["2026-11-24"].map((entry) => entry.id), [10, 11], "both blocks, by start");
  assertEqual(offSpans("2026-11-24", settings), [[540, 600], [900, 960]]);
  assertEqual(dayCapacity(EMPTY, "2026-11-24", settings).workMin, 480 - 120 - 120, "less the 2 h and both blocks");
  const data = { tree: new NoteTree(), meetings: new Meetings(), tasks: new Tasks(), sessions: [], pending: [] };
  assertEqual(calendarBlocks({ ...data, off: settings.offBlocks }, DAYS).map((block) => block.key), ["off:10", "off:11"]);
});

test("time blocks: s never places a task inside a block", () => {
  const settings = settingsFor([{ ...PTO[0], start: "09:00", end: "12:00" }]);
  const slot = firstFreeSlot(EMPTY, { length: 90, from: { day: "2026-11-23", minute: 8 * 60 }, settings });
  assertEqual(slot, { day: "2026-11-23", start: 780, end: 870 }, "13:00, after lunch");
  const short = firstFreeSlot(EMPTY, { length: 60, from: { day: "2026-11-23", minute: 8 * 60 }, settings });
  assertEqual(short, { day: "2026-11-23", start: 480, end: 540 }, "the hour before it");
  const inside = firstFreeSlot(EMPTY, { length: 60, from: { day: "2026-11-23", minute: 9 * 60 }, until: "2026-11-23", settings });
  assertEqual(inside, { day: "2026-11-23", start: 780, end: 840 }, "from inside it: after it");
});

test("time blocks: a timed day off is an off block; an untimed one isn't", () => {
  const data = { tree: new NoteTree(), meetings: new Meetings(), tasks: new Tasks(), sessions: [], pending: [] };
  const blocks = calendarBlocks({ ...data, off: settingsFor().offBlocks }, DAYS);
  assertEqual(blocks.map((block) => [block.key, block.kind, block.offKind, block.day, block.start, block.end, block.title, block.timed]),
    [["off:7", "off", "sick", "2026-11-23", 840, 1020, "Sick", true]]);
  assertEqual(blocks[0].detail, "14:00–17:00 · 3 h · doctor");
  assertEqual(offDetail(900, 1020), "15:00–17:00 · 2 h");
  assertEqual(offDetail(840, 930), "14:00–15:30 · 1.5 h");
  assertEqual(offDetail(840, 885), "14:00–14:45 · 45 min");
  assertEqual(calendarBlocks(data, DAYS), [], "no days off given: none");
});

test("time blocks: Starts and Ends, the words, the chip's own entry with times", () => {
  assertEqual(offTimes("", ""), null);
  assertEqual(offTimes("14:00", "15:30"), { start: "14:00", end: "15:30" });
  for (const [start, end] of [["14:00", ""], ["", "15:00"], ["15:00", "15:00"], ["16:00", "15:00"]]) {
    let threw = false;
    try {
      offTimes(start, end);
    } catch {
      threw = true;
    }
    assertTrue(threw, `${start}–${end} is refused`);
  }
  assertEqual(movedText("sick", "2026-11-24", 600, 780), `Sick moved to ${dayText("2026-11-24")} 10:00–13:00`);
  const off = settingsFor().offBlocks["2026-11-23"][0];
  assertEqual(entryFor(off, []).start, "14:00", "without settings: the chip's times");
  assertEqual(entryFor(off, [SICK]), SICK);
});

test("time blocks: the grid draws a timed day off as a block, not a chip", () => {
  const root = document.createElement("div");
  document.body.append(root);
  try {
    const grid = new GridView(root, { onBlockDown() {}, onSlotClick() {}, onBlockMenu() {}, onChip() {}, onOffChip() {} });
    const data = { tree: new NoteTree(), meetings: new Meetings(), tasks: new Tasks(), sessions: [], pending: [] };
    const blocks = calendarBlocks({ ...data, off: settingsFor().offBlocks }, DAYS);
    grid.draw({ days: DAYS.slice(0, 5), blocks, today: "2026-11-23", now: null,
      off: { "2026-11-23": { label: "Sick · 3 h", title: "", whole: false, kind: "sick", id: 7, timed: true },
        "2026-11-27": { label: "Time Off", title: "", whole: true, kind: "time_off", id: 8, timed: false } } });
    const cells = [...root.querySelectorAll(".cal-allday__cell")];
    assertEqual(cells[0].querySelector(".cal-chip--off"), null, "no chip for the block's day");
    assertTrue(cells[4].querySelector(".cal-chip--off"), "an untimed one keeps its chip");
    const node = grid.blockNodeFor("off:7");
    assertTrue(node.classList.contains("cal-block--off") && node.classList.contains("cal-block--sick"));
    assertEqual(node.querySelector(".cal-block__time").textContent, "14:00–17:00 · 3 h · doctor");
    assertTrue(node.querySelector(".cal-block__edge"), "its foot can be dragged");
  } finally {
    root.remove();
  }
});

// ---- the page, with a fake API -----------------------------------------------------------

function pageWith() {
  const root = document.createElement("div");
  root.tabIndex = -1;
  const status = document.createElement("span");
  const node = document.createElement("div");
  node.tabIndex = -1;
  root.append(status, node);
  document.body.append(root);
  const calls = [];
  const page = Object.create(CalendarPage.prototype);
  Object.assign(page, {
    root, status: null, undo: null, selected: null, timeOff: [SICK], data: { tree: { children: () => [] } },
    settings: settingsFor([PTO[0]], [SICK]),
    bar: { status },
    panel: { shown: false, focus() {} },
    grid: { hideGhost() {}, markDay() {}, blockNodeFor: () => node },
    api: {
      time: {
        addTimeOff: async (...args) => {
          calls.push(["add", ...args]);
          return { off: { id: 30, kind: args[0], first: args[1], last: args[2] } };
        },
        removeTimeOff: async (id) => calls.push(["remove", id]),
        moveTimeOff: async (...args) => calls.push(["move", ...args]),
        updateTimeOff: async (...args) => calls.push(["update", ...args]),
      },
    },
    changed: async (what) => calls.push(["changed", ...what]),
  });
  const block = calendarBlocks({ tree: new NoteTree(), meetings: new Meetings(), tasks: new Tasks(), off: page.settings.offBlocks }, DAYS)[0];
  return { page, root, status, node, calls, block };
}

function dialog() {
  return document.querySelector("dialog");
}

test("time blocks: a drop on a time logs a block to the day's end; the answer's id is the Undo's", async () => {
  const { page, root, calls } = pageWith();
  await page.dropOff("time_off", { day: "2026-11-27", minute: 15 * 60 });
  assertEqual(calls.slice(0, 2), [["add", "time_off", "2026-11-27", "2026-11-27", 0, "", { start: "15:00", end: "17:00" }], ["changed", "time"]]);
  assertEqual(page.undo.id, 30);
  await page.undoDrop();
  assertEqual(calls.slice(2), [["remove", 30], ["changed", "time"]]);
  await page.dropOff("time_off", { day: "2026-11-27", minute: 17 * 60 });
  assertEqual(page.bar.status.textContent, "That's after the working day");
  root.remove();
});

test("time blocks: a block dragged moves its entry; Undo moves it back; a weekend is refused", async () => {
  const { page, root, status, calls, block } = pageWith();
  await page.placeBlock(block, { day: "2026-11-24", start: 600, end: 780 });
  assertEqual(calls, [["move", 7, "2026-11-24", "10:00", "13:00"], ["changed", "time"]]);
  assertTrue(status.textContent.startsWith(movedText("sick", "2026-11-24", 600, 780)), status.textContent);
  assertEqual(status.querySelector("button")?.title, "Put it back (u)");
  await page.undoDrop();
  assertEqual(calls.slice(2), [["move", 7, "2026-11-23", "14:00", "17:00"], ["changed", "time"]]);
  assertEqual(status.textContent, `Sick on ${dayText("2026-11-23")} undone`, "the day it went back to");
  calls.length = 0;
  await page.placeBlock(block, { day: "2026-11-28", start: 600, end: 780 });
  assertEqual(status.textContent, "That's not a working day");
  assertEqual(calls, []);
  root.remove();
});

test("time blocks: a whole day off takes no block, dropped or moved; its head still takes a day off", async () => {
  const { page, root, status, calls, block } = pageWith();
  page.settings = { ...page.settings, off: { ...page.settings.off, "2026-11-27": { kind: "time_off", name: "Time Off", hours: null, note: "", id: 8 } } };
  await page.dropOff("time_off", { day: "2026-11-27", minute: 15 * 60 });
  assertEqual(status.textContent, "That's already a whole day off");
  await page.placeBlock(block, { day: "2026-11-27", start: 600, end: 780 });
  assertEqual(status.textContent, "That's already a whole day off");
  assertEqual(calls, []);
  await page.dropOff("time_off", { day: "2026-11-27", minute: null });
  assertEqual(calls[0], ["add", "time_off", "2026-11-27", "2026-11-27", 0, ""]);
  root.remove();
});

test("time blocks: a block's menu is Edit… and Remove; Remove, then Undo, logs it again", async () => {
  const { page, root, node, calls, block } = pageWith();
  page.blockMenu(block, node);
  assertTrue(openedMenu(), "a menu opens");
  assertEqual([...document.querySelectorAll(".menu [role^='menuitem']")].map((each) => each.textContent), ["Edit…", "Remove"]);
  closeMenu();
  await page.removeOffBlock(block);
  assertEqual(calls, [["remove", 7], ["changed", "time"]]);
  assertEqual(page.bar.status.querySelector("button")?.title, "Bring it back (u)");
  await page.undoDrop();
  assertEqual(calls.slice(2), [["add", "sick", "2026-11-23", "2026-11-23", 0, "doctor", { start: "14:00", end: "17:00" }], ["changed", "time"]]);
  root.remove();
});

test("time blocks: Edit… on a block has Date, Starts, Ends and Note, changes it in place and keeps its focus", async () => {
  const { page, root, node, calls, block } = pageWith();
  // Only the block's own key finds it: a new id after Save would drop the focus to the calendar.
  page.grid.blockNodeFor = (key) => (key === block.key ? node : null);
  const closed = page.editOffBlock(block);
  try {
    const fields = [...dialog().querySelectorAll(".dialog__field")].filter((field) => !field.hidden)
      .map((field) => field.querySelector(".dialog__label")?.textContent ?? "(choice)");
    assertEqual(fields, ["(choice)", "Date", "Starts", "Ends", "Note (optional)"]);
    const input = (label) => [...dialog().querySelectorAll(".dialog__field")]
      .find((each) => each.querySelector(".dialog__label")?.textContent === label).querySelector("input");
    assertEqual([input("Date").value, input("Starts").value, input("Ends").value, input("Note (optional)").value],
      ["2026-11-23", "14:00", "17:00", "doctor"]);
    input("Ends").value = "15:30";
    dialog().querySelector(".dialog__button--ok").click();
    await closed;
    assertEqual(calls, [["update", 7, "sick", "2026-11-23", "2026-11-23", 0, "doctor", { start: "14:00", end: "15:30" }],
      ["changed", "time"]]);
    assertEqual(document.activeElement, node, "the edited block keeps the focus");
  } finally {
    dialog()?.remove();
    root.remove();
  }
});
