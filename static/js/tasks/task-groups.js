// THE grouping of a task list under subheadings, used by every task list (spec 057): a page's
// Tasks, the Week's To plan tray, Today's Up next. Groups, in order, a group with no tasks left
// out:
//   late     Late Tasks      open, not delegated, due before today
//   follow   Follow Up       open and delegated, by follow-up day (no day last)
//   week     Due This Week   open, due from today to this week's Sunday
//   later    Later           open, due after this week
//   undated  No Due Date     open, no due date
// Done tasks are in none of them. Pure.
//
//   TASK_GROUPS                     [{ key, label }] in their order
//   groupLabel(key)                 "Late Tasks", ...
//   weekSunday(today)               the Sunday ending today's week (Monday first; today on a Sunday)
//   groupOf(task, today, sunday?)   the key of a task's group, or null (done)
//   groupTasks(items, today, { taskOf, sunday }?)   [{ key, label, tasks }]: each group keeps
//                                   the items' own order (Follow Up: by follow-up day, a stable
//                                   sort); taskOf(item) the item's task (items are tasks by default)
//   wasDueText(day, today)          "was due Tue" (within 6 days), "was due 20 Nov"
//   dueText(day, today)             "due today", "due Thu" (within 6 days), "due 4 Dec"
//   followText(name, day, today)    "Ben Ortiz · Fri", "Ben Ortiz" (no day)
//   limitRows(rows, n)              a section's first n rows that aren't subheadings (rows with
//                                   subheading set), with the subheadings over them; one with
//                                   no row left under it is dropped
//   rowCount(rows)                  how many rows aren't subheadings
import { addDays, daysBetween, shortDay } from "../plan/plan-model.js";
import { dayText } from "../ui/dates.js";

export const TASK_GROUPS = Object.freeze([
  Object.freeze({ key: "late", label: "Late Tasks" }),
  Object.freeze({ key: "follow", label: "Follow Up" }),
  Object.freeze({ key: "week", label: "Due This Week" }),
  Object.freeze({ key: "later", label: "Later" }),
  Object.freeze({ key: "undated", label: "No Due Date" }),
]);

// A day further than this from today reads as a date: a weekday alone would be ambiguous.
const NEAR_DAYS = 6;

export function groupLabel(key) {
  return TASK_GROUPS.find((group) => group.key === key)?.label ?? "";
}

export function weekSunday(today) {
  const [y, m, d] = today.split("-").map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  return addDays(today, (7 - weekday) % 7);
}

const delegated = (task) => task.delegate_id !== null && task.delegate_id !== undefined;

export function groupOf(task, today, sunday = weekSunday(today)) {
  if (task.done) return null;
  if (delegated(task)) return "follow";
  if (!task.due) return "undated";
  if (task.due < today) return "late";
  return task.due <= sunday ? "week" : "later";
}

export function groupTasks(items, today, { taskOf = (item) => item, sunday = weekSunday(today) } = {}) {
  const byKey = new Map(TASK_GROUPS.map((group) => [group.key, []]));
  for (const item of items) byKey.get(groupOf(taskOf(item), today, sunday))?.push(item);
  // Array.prototype.sort is stable: tasks on the same follow-up day keep their order.
  const followDay = (item) => taskOf(item).follow_up || "9999-12-31";
  byKey.get("follow").sort((a, b) => followDay(a).localeCompare(followDay(b)));
  return TASK_GROUPS.map(({ key, label }) => ({ key, label, tasks: byKey.get(key) })).filter((group) => group.tasks.length);
}

/** "Tue" when the day is within 6 days of today (either side), else "20 Nov". */
function nearText(day, today) {
  return Math.abs(daysBetween(today, day)) <= NEAR_DAYS ? dayText(day, { today, short: true }) : shortDay(day, today);
}

export function wasDueText(day, today) {
  return `was due ${nearText(day, today)}`;
}

export function dueText(day, today) {
  return day === today ? "due today" : `due ${nearText(day, today)}`;
}

export function followText(name, day, today) {
  return [name, day ? (day === today ? "today" : nearText(day, today)) : ""].filter(Boolean).join(" · ");
}

const isSubheading = (row) => row.subheading !== undefined;

export function rowCount(rows) {
  return rows.filter((row) => !isSubheading(row)).length;
}

export function limitRows(rows, n) {
  const out = [];
  let taken = 0;
  for (const row of rows) {
    if (!isSubheading(row) && taken >= n) break;
    out.push(row);
    if (!isSubheading(row)) taken += 1;
  }
  while (out.length && isSubheading(out[out.length - 1])) out.pop();
  return out;
}
