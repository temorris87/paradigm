// Sick time and time off from the Week (spec 063): the new-meeting dialog's Time Off and Sick,
// the tray's Days Off chips dropped on a day or a time, Undo (u), and a day off's chip menu.
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { CalendarPage } from "../../static/js/calendar/calendar-page.js";
import { calendarAction } from "../../static/js/calendar/calendar-keys.js";
import { GridView } from "../../static/js/calendar/grid-view.js";
import { TaskSidebar } from "../../static/js/calendar/task-sidebar.js";
import { timeOffDays } from "../../static/js/week/capacity.js";
import { dayText } from "../../static/js/ui/dates.js";
import { closeMenu, openedMenu } from "../../static/js/ui/menu.js";
import { dayEndMinute, dropRefusal, entryFor, hoursToDayEnd, hoursValue, loggedText, newestEntry, offName, parseHours }
  from "../../static/js/week/time-off-model.js";
import { assertEqual as same, assertTrue, test } from "./harness.js";

const assertEqual = (actual, expected, message) => same(JSON.stringify(actual), JSON.stringify(expected), message);
const WORK = { day_start: "08:00", day_end: "17:00", lunch_start: "12:00", lunch_end: "13:00" };
// Mon 23 Nov .. Sun 29 Nov 2026; Thanksgiving is Thursday 26.
const DAYS = ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"];

test("week time off: the hours from a time to the day's end, lunch left out, to the quarter hour", () => {
  assertEqual(dayEndMinute(WORK), 17 * 60);
  assertEqual(hoursToDayEnd(13 * 60, WORK), 4, "Fri 13:00: 4 h");
  assertEqual(hoursToDayEnd(10 * 60, WORK), 6, "10:00: 2 h before lunch and 4 after");
  assertEqual(hoursToDayEnd(12 * 60 + 30, WORK), 4, "inside lunch: the afternoon");
  assertEqual(hoursToDayEnd(7 * 60, WORK), 8, "before the day: all of it");
  assertEqual(hoursToDayEnd(16 * 60 + 50, WORK), 0.25, "10 minutes round to a quarter hour");
  assertEqual(hoursToDayEnd(18 * 60, WORK), 0, "after the day: nothing");
  assertEqual(hoursToDayEnd(14 * 60, { ...WORK, day_end: "18:00" }), 4, "the timesheet's own day end");
});

test("week time off: a weekend or a holiday refuses a drop", () => {
  const settings = { ...WORK, off: { "2026-11-26": { kind: "holiday", name: "Thanksgiving" }, "2026-11-25": { kind: "sick" } } };
  assertEqual(dropRefusal("2026-11-28", settings), "That's not a working day", "Saturday");
  assertEqual(dropRefusal("2026-11-29", settings), "That's not a working day", "Sunday");
  assertEqual(dropRefusal("2026-11-26", settings), "That's not a working day", "a holiday");
  assertEqual(dropRefusal("2026-11-25", settings), "", "a day already off isn't a holiday");
  assertEqual(dropRefusal("2026-11-27", settings), "");
});

test("week time off: Hours a day, the words, the entry just added", () => {
  assertEqual([parseHours(""), parseHours(" 4 "), parseHours("0.25"), parseHours("24")], [0, 4, 0.25, 24]);
  for (const bad of ["0", "0.1", "25", "four"]) {
    let threw = false;
    try {
      parseHours(bad);
    } catch {
      threw = true;
    }
    assertTrue(threw, `"${bad}" is refused`);
  }
  assertEqual([hoursValue(0), hoursValue(null), hoursValue(4)], ["", "", "4"]);
  assertEqual([offName("time_off"), offName("sick")], ["Time Off", "Sick"]);
  assertEqual(loggedText("sick", "2026-11-27"), `Sick logged ${dayText("2026-11-27")}`);
  const list = [{ id: 3, kind: "sick", first: "2026-11-27", last: "2026-11-27" }, { id: 9, kind: "sick", first: "2026-11-27", last: "2026-11-27" },
    { id: 12, kind: "time_off", first: "2026-11-27", last: "2026-11-27" }, { id: 15, kind: "sick", first: "2026-11-26", last: "2026-11-27" }];
  assertEqual(newestEntry(list, { kind: "sick", first: "2026-11-27", last: "2026-11-27" }), 9);
  assertEqual(newestEntry(list, { kind: "sick", first: "2026-12-01", last: "2026-12-01" }), null);
});

test("week time off: each day of an entry carries its id and days, a holiday none", () => {
  const time = { time_off: [{ id: 7, kind: "time_off", first: "2026-11-23", last: "2026-11-25", hours: 0, note: "Trip" }] };
  const pto = ["2026-11-23", "2026-11-24", "2026-11-25"].map((day) => ({ day, kind: "time_off", name: "Trip", hours: 8, id: 7,
    first: "2026-11-23", last: "2026-11-25" })).concat([{ day: "2026-11-26", kind: "holiday", name: "Thanksgiving", hours: 8, id: null }]);
  const off = timeOffDays(time, pto, DAYS);
  assertEqual(["2026-11-23", "2026-11-24", "2026-11-25"].map((day) => [off[day].id, off[day].first, off[day].last]),
    [[7, "2026-11-23", "2026-11-25"], [7, "2026-11-23", "2026-11-25"], [7, "2026-11-23", "2026-11-25"]], "three days, one entry");
  assertEqual(off["2026-11-23"].note, "Trip");
  assertEqual(off["2026-11-26"].id, null, "a holiday has no entry");
  // An older answer without ids: matched by kind and day, as before.
  const old = timeOffDays(time, [{ day: "2026-11-24", kind: "time_off", name: "Trip", hours: 8 }], DAYS);
  assertEqual([old["2026-11-24"].id, old["2026-11-24"].first, old["2026-11-24"].last], [7, "2026-11-23", "2026-11-25"]);
  // Past the shown week, the settings' ranges carry theirs.
  const later = timeOffDays({ time_off: [{ id: 4, kind: "sick", first: "2026-12-01", last: "2026-12-02", hours: 0, note: "" }] }, [], DAYS);
  assertEqual([later["2026-12-02"].id, later["2026-12-02"].first], [4, "2026-12-01"]);
  assertEqual(entryFor(off["2026-11-24"], time.time_off), time.time_off[0], "the stored entry, hours a day 0: whole");
  assertEqual(entryFor({ ...off["2026-11-24"], whole: true }, []).hours, 0, "without settings: the chip's, whole again");
  assertEqual(entryFor(off["2026-11-26"], time.time_off), null);
});

test("week time off: u is the Plan tab's undo", () => {
  const event = new KeyboardEvent("keydown", { key: "u" });
  assertEqual(calendarAction(event), "undo");
});

// ---- the page, with a fake API -----------------------------------------------------------

function pageWith({ timeOff = [], off = {} } = {}) {
  const root = document.createElement("div");
  root.tabIndex = -1;
  const status = document.createElement("span");
  root.append(status);
  document.body.append(root);
  const calls = [];
  const page = Object.create(CalendarPage.prototype);
  let stored = [...timeOff];
  Object.assign(page, {
    root, status: null, undo: null, timeOff: stored, data: { tree: { children: () => [] } },
    settings: { ...WORK, off },
    bar: { status },
    panel: { shown: false, focus() {} },
    grid: { hideGhost() {}, markDay() {} },
    api: {
      time: {
        addTimeOff: async (...args) => {
          calls.push(["add", ...args]);
          stored = [...stored, { id: 20 + calls.length, kind: args[0], first: args[1], last: args[2], hours: args[3], note: args[4] }];
          return { time_off: stored };
        },
        removeTimeOff: async (id) => {
          calls.push(["remove", id]);
          stored = stored.filter((entry) => entry.id !== id);
          return { time_off: stored };
        },
      },
      meetings: { create: async (...args) => calls.push(["meeting", ...args]) },
    },
    changed: async (what) => calls.push(["changed", ...what]),
  });
  return { page, root, status, calls };
}

function dialog() {
  return document.querySelector("dialog");
}

function choose(value) {
  dialog().querySelector(`.dialog__choice[data-value="${value}"]`).click();
}

function shownLabels() {
  return [...dialog().querySelectorAll(".dialog__field")].filter((field) => !field.hidden)
    .map((field) => field.querySelector(".dialog__label")?.textContent ?? "(choice)");
}

function input(label) {
  const field = [...dialog().querySelectorAll(".dialog__field")].find((each) => each.querySelector(".dialog__label")?.textContent === label);
  return field.querySelector("input, select");
}

test("week time off: a slot's dialog opens on Meeting; Time Off swaps the fields, Hours to the day's end", async () => {
  const { page, root, calls } = pageWith();
  const closed = page.newMeetingAt("2026-11-27", 13 * 60);
  try {
    assertEqual(dialog().querySelector(".dialog__title").textContent, `New on ${dayText("2026-11-27")}`);
    assertEqual([...dialog().querySelectorAll(".dialog__choice")].map((each) => each.textContent), ["Meeting", "Time Off", "Sick"]);
    assertEqual(dialog().querySelector('.dialog__choice[aria-checked="true"]').dataset.value, "meeting");
    assertEqual(shownLabels(), ["(choice)", "Hub", "Title", "Date", "Starts", "Ends"]);
    assertEqual(input("Starts").value, "13:00");
    assertTrue([...dialog().querySelectorAll(".dialog__choice")].every((each) => each.tabIndex === 0), "Tab stops on each choice");
    choose("time_off");
    assertEqual(shownLabels(), ["(choice)", "From", "To", "Hours a Day (empty: the whole day)", "Note (optional)"]);
    assertEqual([input("From").value, input("To").value, input("Hours a Day (empty: the whole day)").value], ["2026-11-27", "2026-11-27", "4"]);
    assertEqual(dialog().querySelector(".dialog__button--ok").textContent, "Save");
    // The hidden Title is empty, and still Save goes through.
    dialog().querySelector(".dialog__button--ok").click();
    assertEqual(await closed, true);
    assertEqual(calls, [["add", "time_off", "2026-11-27", "2026-11-27", 4, ""], ["changed", "time"]]);
  } finally {
    dialog()?.remove();
    root.remove();
  }
});

test("week time off: the all-day row's dialog, Sick with Hours empty, is a whole day", async () => {
  const { page, root, calls } = pageWith();
  const closed = page.newMeetingAt("2026-11-25", null);
  try {
    assertEqual(input("Starts").value, "", "a meeting with no time");
    choose("sick");
    assertEqual(input("Hours a Day (empty: the whole day)").value, "");
    dialog().querySelector(".dialog__button--ok").click();
    await closed;
    assertEqual(calls[0], ["add", "sick", "2026-11-25", "2026-11-25", 0, ""]);
  } finally {
    dialog()?.remove();
    root.remove();
  }
});

test("week time off: Meeting is still made as before", async () => {
  const { page, root, calls } = pageWith();
  page.data.tree = new NoteTree([{ id: 5, parent_id: null, title: "Acme", kind: "project" }]);
  const closed = page.newMeetingAt("2026-11-27", 13 * 60);
  try {
    assertEqual(input("Hub").value, "5");
    input("Title").value = "Kickoff";
    dialog().querySelector(".dialog__button--ok").click();
    await closed;
    assertEqual(calls[0], ["meeting", 5, "Kickoff", "2026-11-27", "13:00", "13:30"]);
  } finally {
    dialog()?.remove();
    root.remove();
  }
});

test("week time off: Esc closes the dialog with nothing logged", async () => {
  const { page, root, calls } = pageWith();
  const closed = page.newMeetingAt("2026-11-27", 13 * 60);
  choose("time_off");
  dialog().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  assertEqual(await closed, null);
  assertEqual(calls, []);
  root.remove();
});

test("week time off: a drop on a head logs a whole day, on a time a block to its end; Undo removes it", async () => {
  const { page, root, status, calls } = pageWith();
  await page.dropOff("time_off", { day: "2026-11-26", minute: null });
  assertEqual(calls.slice(0, 2), [["add", "time_off", "2026-11-26", "2026-11-26", 0, ""], ["changed", "time"]]);
  assertTrue(status.textContent.startsWith(`Time Off logged ${dayText("2026-11-26")}`), status.textContent);
  assertTrue(status.querySelector("button")?.textContent.startsWith("Undo"), "the message offers Undo");
  const id = page.undo.id;
  page.drawStatus();
  assertTrue(status.querySelector("button"), "a redraw keeps the Undo");
  await page.undoDrop();
  assertEqual(calls.slice(2), [["remove", id], ["changed", "time"]]);
  assertEqual(page.undo, null);
  assertTrue(!status.querySelector("button"), "no Undo after it");
  await page.dropOff("sick", { day: "2026-11-27", minute: 13 * 60 });
  // On a time: a block to the day's end (spec 073), its hours the server's.
  assertEqual(calls[4], ["add", "sick", "2026-11-27", "2026-11-27", 0, "", { start: "13:00", end: "17:00" }]);
  root.remove();
});

test("week time off: a drop on a weekend or after the day is refused", async () => {
  const { page, root, status, calls } = pageWith();
  await page.dropOff("sick", { day: "2026-11-28", minute: null });
  assertEqual(status.textContent, "That's not a working day");
  await page.dropOff("sick", { day: "2026-11-27", minute: 18 * 60 });
  assertEqual(status.textContent, "That's after the working day");
  assertEqual(calls, []);
  root.remove();
});

test("week time off: a day off's chip menu: Edit… replaces the entry, Remove takes all its days", async () => {
  const entry = { id: 7, kind: "time_off", first: "2026-11-23", last: "2026-11-25", hours: 0, note: "Trip" };
  const off = { "2026-11-24": { kind: "time_off", name: "Trip", hours: 8, note: "Trip", id: 7, first: "2026-11-23", last: "2026-11-25" } };
  const { page, root, calls } = pageWith({ timeOff: [entry], off });
  const chip = document.createElement("button");
  root.append(chip);
  page.offMenu("2026-11-24", chip);
  const menu = openedMenu();
  assertTrue(menu, "a menu opens");
  const items = [...document.querySelectorAll(".menu [role^='menuitem']")].map((each) => each.textContent);
  assertEqual(items, ["Edit…", "Remove"]);
  closeMenu();
  const closed = page.editOff(entry);
  try {
    assertEqual([...dialog().querySelectorAll(".dialog__choice")].map((each) => each.textContent), ["Time Off", "Sick"]);
    assertEqual([input("From").value, input("To").value, input("Hours a Day (empty: the whole day)").value, input("Note (optional)").value],
      ["2026-11-23", "2026-11-25", "", "Trip"]);
    input("Hours a Day (empty: the whole day)").value = "4";
    dialog().querySelector(".dialog__button--ok").click();
    await closed;
    assertEqual(calls, [["add", "time_off", "2026-11-23", "2026-11-25", 4, "Trip"], ["remove", 7], ["changed", "time"]]);
  } finally {
    dialog()?.remove();
  }
  await page.removeOff(entry);
  assertEqual(calls.slice(3), [["remove", 7], ["changed", "time"]]);
  root.remove();
});

test("week time off: the grid's chip opens its menu; a holiday's is a label; the all-day row and heads are targets", () => {
  const root = document.createElement("div");
  document.body.append(root);
  const seen = [];
  try {
    const grid = new GridView(root, { onBlockDown() {}, onSlotClick() {}, onBlockMenu() {}, onChip() {},
      onAllDayClick: (day) => seen.push(["allday", day]), onOffChip: (day) => seen.push(["chip", day]) });
    grid.draw({ days: DAYS.slice(0, 5), blocks: [], today: "2026-11-23", now: null,
      off: { "2026-11-25": { label: "Sick · 4 h", title: "Sick · 4 h", whole: false, kind: "sick", id: 3 },
        "2026-11-26": { label: "Thanksgiving", title: "Thanksgiving", whole: true, kind: "holiday", id: null } } });
    const cells = [...root.querySelectorAll(".cal-allday__cell")];
    const chip = cells[2].querySelector(".cal-chip--off");
    assertEqual([chip.tagName, chip.classList.contains("cal-chip--sick")], ["BUTTON", true]);
    assertEqual(cells[3].querySelector(".cal-chip--off").tagName, "SPAN", "a holiday's chip opens nothing");
    chip.click();
    cells[0].click();
    assertEqual(seen, [["chip", "2026-11-25"], ["allday", "2026-11-23"]], "a chip's click isn't the row's");
    const head = root.querySelectorAll(".cal-dayhead")[4].getBoundingClientRect();
    assertEqual(grid.dayAt(head.left + 2, head.top + 2), "2026-11-27");
    // Unstyled, an empty cell has no height: the one with a chip has.
    const cell = cells[2].getBoundingClientRect();
    assertEqual(grid.dayAt(cell.left + 2, cell.top + 2), "2026-11-25");
    grid.markDay("2026-11-24");
    assertTrue(cells[1].classList.contains("cal-allday__cell--target"));
    grid.markDay(null);
    assertTrue(!cells[1].classList.contains("cal-allday__cell--target"));
  } finally {
    root.remove();
  }
});

test("week time off: the tray's Days Off foot: Time Off and Sick, dragged", () => {
  const root = document.createElement("div");
  document.body.append(root);
  const downs = [];
  try {
    const side = new TaskSidebar(root, { onTaskDown() {}, onToggle() {}, onOpen() {}, onFile() {}, onIgnore() {}, onFilter() {},
      onOffDown: (kind) => downs.push(kind) });
    const chips = [...root.querySelectorAll(".cal-offchip")];
    assertEqual(root.querySelector(".cal-daysoff__label").textContent, "Days Off");
    assertEqual(chips.map((each) => each.textContent), ["Time Off", "Sick"]);
    chips[1].dispatchEvent(new PointerEvent("pointerdown", { button: 0, bubbles: true }));
    assertEqual(downs, ["sick"]);
    side.show("file");
    assertTrue(root.querySelector(".cal-daysoff").hidden, "only on the tasks tab");
  } finally {
    root.remove();
  }
});
