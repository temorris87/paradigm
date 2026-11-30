// What the Week page's tray and "due" strip show, from the tasks, their blocks and the plan.
// Pure.
//
//   trayGroups(data, today, monday, filter)   [{ key, label, items: [item] }]: Late Tasks,
//                                     Follow Up, Due This Week, Later, No Due Date (every task
//                                     list's names and order: tasks/task-groups.js; empty groups
//                                     left out). Every open top-level task of mine (delegated
//                                     with a follow-up by Sunday: Follow Up) in live hubs that
//                                     aren't on hold, and on notes outside any hub; each once.
//                                     filter { hubId, text }: hubId a hub (an area with its
//                                     projects), OTHER_NOTES (only notes outside any hub) or
//                                     null; text: words in the title, note or hub
//                                     item: { entry, meta: [[text, tone?]], estimate, est }
//                                     tone: "placed" | "unplaced"
//   trayCounts(groups)                the tray's tab counts (tasks/task-groups.js tabCounts)
//   trayTab(groups, key)              the groups a tab shows: that group's (none: [])
//   OTHER_NOTES                       the filter's "Other notes" choice
//   weekEnd(monday)                   the week's Sunday
//   placedMinutes(sessions, taskId, from)   minutes of its blocks from a day on
//   dueChips(data, days)              { day: [{ key, kind: "due" | "unplaced" | "milestone",
//                                     label, noteId, taskId? }] }: open tasks due that day
//                                     (placed or not) and milestones on it
//   weekSummary(data, days, settings) { focusMin, meetingMin, freeMin } over the week's
//                                     working days (a whole day off skipped, a part day's
//                                     hours off its room: settings.off, week/capacity.js)
import { hubScope } from "../people/people-model.js";
import { milestonesOf } from "../plan/plan-model.js";
import { groupLabel, tabCounts } from "../tasks/task-groups.js";
import { estimateText, isMine, taskEntries } from "../tasks/tasks-model.js";
import { dayText } from "../ui/dates.js";
import { minutes } from "../calendar/week-model.js";
import { dayCapacity, isWorkingDay } from "./capacity.js";
import { storyStepChip } from "../plan/plan-stories-model.js";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const OTHER_NOTES = "other";

export function weekEnd(monday) {
  return addDay(monday, 6);
}

function weekdayOf(day) {
  const [y, m, d] = day.split("-").map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
}

export function placedMinutes(sessions, taskId, from) {
  return sessions.filter((session) => session.task_id === taskId && session.day >= from)
    .reduce((sum, session) => sum + (minutes(session.end) - minutes(session.start)), 0);
}

function firstPlaced(sessions, taskId, from) {
  return sessions.filter((session) => session.task_id === taskId && session.day >= from)
    .sort((a, b) => `${a.day} ${a.start}`.localeCompare(`${b.day} ${b.start}`))[0] ?? null;
}

export function trayGroups({ tree, tasks, sessions = [], plan = null }, today, monday, { hubId = null, text = "" } = {}) {
  const sunday = weekEnd(monday);
  const scope = hubId === null || hubId === OTHER_NOTES ? null : hubScope(tree, hubId);
  const inScope = (entry) => hubId === OTHER_NOTES ? !entry.hub : scope === null || (entry.hub && scope.includes(entry.hub.id));
  const words = String(text).toLowerCase().split(/\s+/).filter(Boolean);
  // A plan step given to someone else or a role (spec 076) is never in my tray.
  const live = taskEntries(tree, tasks).filter((entry) => !entry.archived && !entry.task.done && entry.depth === 0 && isMine(entry.task)
    && entry.hub?.status !== "on_hold" && inScope(entry)
    && words.every((word) => `${entry.task.title} ${entry.note.title} ${entry.hub?.title ?? ""}`.toLowerCase().includes(word)));
  const mine = live.filter((entry) => entry.task.delegate_id === null);
  const taken = new Set();
  const group = (key, entries, metaOf) => {
    const label = groupLabel(key);
    const items = entries.filter((entry) => !taken.has(entry.task.id)).map((entry) => {
      taken.add(entry.task.id);
      return { entry, meta: metaOf(entry), estimate: estimateText(entry.task.estimate_min), est: Boolean(entry.task.estimate_min),
        chip: storyStepChip(plan, entry.task) };
    });
    return { key, label, items };
  };
  const place = (entry) => {
    const placed = placedMinutes(sessions, entry.task.id, today);
    if (!placed) return ["not placed", "unplaced"];
    const first = firstPlaced(sessions, entry.task.id, today);
    return [entry.task.estimate_min ? `${estimateText(placed)} placed` : `placed ${weekdayOf(first.day)}`, "placed"];
  };
  // A day before the week shown (it is next week's, say) gets its date, so "Fri" isn't read as
  // the shown week's Friday.
  const dueInWeek = (day) => day === today ? "today" : day < monday ? dayText(day, { today, weekday: true }) : weekdayOf(day);
  const hubText = (entry) => entry.hub?.title ?? entry.note.title;
  const byDue = (a, b) => a.task.due.localeCompare(b.task.due);
  const follow = live.filter((entry) => entry.task.delegate_id !== null && entry.task.follow_up && entry.task.follow_up <= sunday)
    .sort((a, b) => a.task.follow_up.localeCompare(b.task.follow_up));
  // The shown week's Sunday bounds Due This Week (the tray plans the week on screen).
  const groups = [
    group("late", mine.filter((entry) => entry.task.due && entry.task.due < today).sort(byDue),
      (entry) => [[hubText(entry)], [`was due ${dayText(entry.task.due, { today, weekday: true })}`], place(entry)]),
    group("follow", follow, (entry) => [[`→ ${tree.get(entry.task.delegate_id)?.title ?? "someone"}`],
      [`follow up ${dayText(entry.task.follow_up, { today, relative: true })}`, entry.task.follow_up < today ? "unplaced" : undefined]]),
    group("week", mine.filter((entry) => entry.task.due >= today && entry.task.due <= sunday).sort(byDue),
      (entry) => [[hubText(entry)], [`due ${dueInWeek(entry.task.due)}`], place(entry)]),
    group("later", mine.filter((entry) => entry.task.due > sunday).sort(byDue),
      (entry) => [[hubText(entry)], [`due ${dayText(entry.task.due, { today, weekday: true })}`], place(entry)]),
    // Sorted by hub title only: a stable sort keeps each hub's own order (taskEntries').
    group("undated", mine.filter((entry) => !entry.task.due).sort((a, b) => hubText(a).localeCompare(hubText(b))),
      (entry) => [[hubText(entry)], place(entry)]),
  ];
  return groups.filter((each) => each.items.length);
}

export function trayCounts(groups) {
  return tabCounts(groups.map((group) => ({ key: group.key, count: group.items.length })));
}

export function trayTab(groups, key) {
  return groups.filter((group) => group.key === key);
}

export function dueChips({ tree, tasks, sessions = [], plan = null }, days) {
  const chips = Object.fromEntries(days.map((day) => [day, []]));
  for (const entry of taskEntries(tree, tasks)) {
    const { task } = entry;
    if (entry.archived || task.done || task.delegate_id !== null || !chips[task.due]) continue;
    const placed = sessions.some((session) => session.task_id === task.id && session.day <= task.due);
    chips[task.due].push({ key: `due:${task.id}`, kind: placed ? "due" : "unplaced", noteId: entry.note.id, taskId: task.id,
      label: placed ? `◆ Due · ${task.title}` : `Due · ${task.title} — not placed` });
  }
  if (plan) {
    for (const project of tree.children(null).filter((note) => note.kind === "project" && !note.archived_at)) {
      for (const { note, milestone } of milestonesOf(tree, plan, project.id)) {
        if (!milestone.done_day && chips[milestone.day]) {
          chips[milestone.day].push({ key: `milestone:${note.id}`, kind: "milestone", noteId: note.id, label: `◆ ${note.title}` });
        }
      }
    }
  }
  return chips;
}

export function weekSummary(data, days, settings) {
  const total = { focusMin: 0, meetingMin: 0, freeMin: 0 };
  for (const day of days.filter((each) => isWorkingDay(each, settings))) {
    const capacity = dayCapacity(data, day, settings);
    total.focusMin += capacity.focusMin;
    total.meetingMin += capacity.meetingMin;
    total.freeMin += capacity.freeMin;
  }
  return total;
}

function addDay(day, n) {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d + n);
  const pad = (v) => String(v).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
