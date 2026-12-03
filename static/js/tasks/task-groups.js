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
// The tabs over a grouped list (spec 065; no All since spec 074): each group, every one shown
// even when empty. A person's Tasks alone (spec 088) has an All tab first.
//   TASK_TABS                       [{ key, label, icon }]: TASK_GROUPS with their icons (ui/icons.js)
//   ALL_TAB, PERSON_TASK_TABS       All, and the person page's tabs: All, then TASK_TABS
//   QUESTIONS_TAB                   Today's Up Next's sixth tab, after No Due Date: open questions
//   tabCounts(groups)               { late, follow, week, later, undated } from [{ key, count }]
//                                   (other keys, "done" or "questions", aren't counted)
//   groupCounts(rows)               tabCounts of a section's subheadings (their count)
//   filterGroup(rows, key)          the rows under that group's subheading, without it (none: [])
//   allRows(rows)                   All's rows: every open group's rows in the groups' order, no
//                                   subheadings, no Done
//   withAllCount(counts)            counts with all: the sum of the groups'
//   isTab(key, tabs?)               whether key names one of the tabs (a stored "all" doesn't)
//   defaultTab(counts, tabs?)       the tab a list opens on with nothing remembered: the first
//                                   with tasks, in the tabs' order; all empty: Late Tasks
//   openingTab(stored, counts, tabs?)   stored when it is a tab, else defaultTab
//   stepTab(key, step, tabs?)       the tab step (1, -1) away, wrapping round (tabs: TASK_TABS)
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

const TAB_ICONS = Object.freeze({ late: "late", follow: "follow", week: "week", later: "later", undated: "undated" });

export const TASK_TABS = Object.freeze(TASK_GROUPS.map((group) => Object.freeze({ ...group, icon: TAB_ICONS[group.key] })));

export const QUESTIONS_TAB = Object.freeze({ key: "questions", label: "Questions", icon: "question" });

export const ALL_TAB = Object.freeze({ key: "all", label: "All", icon: "all" });

export const PERSON_TASK_TABS = Object.freeze([ALL_TAB, ...TASK_TABS]);

export function tabCounts(groups) {
  const counts = Object.fromEntries(TASK_TABS.map((tab) => [tab.key, 0]));
  for (const { key, count } of groups) {
    if (Object.hasOwn(counts, key)) counts[key] += count;
  }
  return counts;
}

export function groupCounts(rows) {
  return tabCounts(rows.filter(isSubheading).map((row) => ({ key: row.subheading, count: row.count ?? 0 })));
}

export function filterGroup(rows, key) {
  const out = [];
  let inGroup = false;
  for (const row of rows) {
    if (isSubheading(row)) inGroup = row.subheading === key;
    else if (inGroup) out.push(row);
  }
  return out;
}

export function allRows(rows) {
  const out = [];
  let inGroup = false;
  for (const row of rows) {
    if (isSubheading(row)) inGroup = row.subheading !== "done";
    else if (inGroup) out.push(row);
  }
  return out;
}

export function withAllCount(counts) {
  return { ...counts, all: TASK_TABS.reduce((sum, tab) => sum + (counts[tab.key] ?? 0), 0) };
}

export function isTab(key, tabs = TASK_TABS) {
  return tabs.some((tab) => tab.key === key);
}

export function defaultTab(counts, tabs = TASK_TABS) {
  return (tabs.find((tab) => (counts[tab.key] ?? 0) > 0) ?? tabs[0]).key;
}

export function openingTab(stored, counts, tabs = TASK_TABS) {
  return isTab(stored, tabs) ? stored : defaultTab(counts, tabs);
}

export function stepTab(key, step, tabs = TASK_TABS) {
  const at = tabs.findIndex((tab) => tab.key === key);
  // An unknown key steps from just before the first tab (> lands on it) or onto the last (<).
  if (at < 0) return tabs[step > 0 ? 0 : tabs.length - 1].key;
  return tabs[(at + step + tabs.length) % tabs.length].key;
}
