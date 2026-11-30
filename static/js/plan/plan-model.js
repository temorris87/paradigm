// A project's plan read together with the notes tree: its phases (a note each, directly under
// the project, with a start and an end day) and its milestones (a note each, under the project
// or a phase, with a day), and every change of their dates since they were first set (the
// baseline). Pure.
//
//   const plan = new Plan(await planApi.list());
//   plan.phase(id) / plan.milestone(id)     the row, or null
//   plan.changesOf(id)                      its date changes, oldest first
//   plan.appliedTo(projectId)               { template_id, title, applied_at } or null
//   plan.holidays                           Set of the timesheet's holiday days (GET /api/plan)
//   plan.workingDaysBetween(a, b)           workingDaysBetween over the plan's holidays
//   phasesOf(tree, plan, projectId)         [{ note, phase }] by start day
//   milestonesOf(tree, plan, ownerId)       [{ note, milestone, phase }] in the owner (a project:
//                                           its phases' too; phase: the phase note or null)
//   slipOf(plan, id)                        { days, moves, later, keepsSlipping }: how far its end
//                                           (a milestone's day) is past the baseline in working
//                                           days, how many changes, how many moved it later
//   slipText(slip)                          "+9 d, moved 3×" ("" when it never moved)
//   changeText(change, today)               "Thu 12 Nov: end Sat 28 Nov → Sat 5 Dec — vendor late"
//   savedText(title, before, values, changes, today)   the status line after a date save: the
//                                           logged changes, else the moves before → values,
//                                           else "kept its dates"
//   moveImpact(tree, plan, id, { start?, end?, day? }, due?)   what a move does, in working days: "+4 d · 4th move
//                                           later · pushes Dual-write and Cutover; 2 d slack left
//                                           before due" ("" when nothing moves)
//   slipWords(slip)                         "9 days later than planned, moved 3 times" ("" never moved; working days)
//   projectSpan(tree, plan, projectId)      { start, end } over its phases and milestones, or null
//   nextMilestone(tree, plan, projectId, today)   the first milestone not done, or null
//   daysBetween(a, b) / addDays(day, n) / shortDay(day)   day strings 'YYYY-MM-DD'
//   firstWorkingDay(day, holidays)          the day itself when it is a working day, else the next
//                                           one (weekends and the holidays Set skipped)
//   addWorkingDays(day, n, holidays)        the day n working days after a working day
//   workingDaysBetween(a, b, holidays)      how many working days after a's working day b is
//                                           (weekends and holidays skipped; negative when b is
//                                           earlier): paradigm/notes/days.py's count
import { dayText, localDayOf } from "../ui/dates.js";

export const KEEPS_SLIPPING = 3;

const NO_PLAN = { phases: [], milestones: [], changes: [], applied: [], holidays: [] };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export class Plan {
  constructor({ phases = [], milestones = [], changes = [], applied = [], holidays = [] } = NO_PLAN) {
    this.phases = new Map(phases.map((row) => [row.id, row]));
    this.milestones = new Map(milestones.map((row) => [row.id, row]));
    this.changes = new Map();
    for (const change of changes) {
      if (!this.changes.has(change.note_id)) this.changes.set(change.note_id, []);
      this.changes.get(change.note_id).push(change);
    }
    this.applied = new Map(applied.map((row) => [row.project_id, row]));
    this.holidays = new Set(holidays ?? []);
  }

  workingDaysBetween(a, b) {
    return workingDaysBetween(a, b, this.holidays);
  }

  phase(id) {
    return this.phases.get(id) ?? null;
  }

  milestone(id) {
    return this.milestones.get(id) ?? null;
  }

  changesOf(id) {
    return this.changes.get(id) ?? [];
  }

  appliedTo(projectId) {
    return this.applied.get(projectId) ?? null;
  }
}

/** Day number (days since 1970-01-01) of a 'YYYY-MM-DD' day. */
export function dayNumber(day) {
  const [y, m, d] = String(day).split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

export function dayString(number) {
  return new Date(number * 86400000).toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  return dayNumber(b) - dayNumber(a);
}

function isWorkingDay(number, holidays) {
  const weekday = new Date(number * 86400000).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !holidays.has(dayString(number));
}

function firstWorkingNumber(number, holidays) {
  let day = number;
  while (!isWorkingDay(day, holidays)) day += 1;
  return day;
}

export function workingDaysBetween(a, b, holidays = new Set()) {
  const first = dayNumber(a);
  const last = dayNumber(b);
  if (last < first) return -workingDaysBetween(b, a, holidays);
  const target = firstWorkingNumber(last, holidays);
  let count = 0;
  for (let day = firstWorkingNumber(first, holidays) + 1; day <= target; day += 1) {
    if (isWorkingDay(day, holidays)) count += 1;
  }
  return count;
}

export function addDays(day, n) {
  return dayString(dayNumber(day) + n);
}

export function firstWorkingDay(day, holidays = new Set()) {
  return dayString(firstWorkingNumber(dayNumber(day), holidays));
}

export function addWorkingDays(day, n, holidays = new Set()) {
  let number = dayNumber(day);
  for (let left = n; left > 0; left -= 1) number = firstWorkingNumber(number + 1, holidays);
  return dayString(number);
}

/** "3 Nov" (and the year when it isn't this year's). */
export function shortDay(day, today = null) {
  const [y, m, d] = String(day).split("-").map(Number);
  if (!y) return "";
  const thisYear = today ? Number(String(today).slice(0, 4)) : y;
  return `${d} ${MONTHS[m - 1]}${y === thisYear ? "" : ` ${y}`}`;
}

export function phasesOf(tree, plan, projectId) {
  return tree.children(projectId).filter((note) => plan.phase(note.id))
    .map((note) => ({ note, phase: plan.phase(note.id) }))
    .sort((a, b) => a.phase.start.localeCompare(b.phase.start) || a.phase.end.localeCompare(b.phase.end) || a.note.id - b.note.id);
}

export function milestonesOf(tree, plan, ownerId) {
  const owner = tree.get(ownerId);
  if (!owner) return [];
  const places = [owner, ...(plan.phase(ownerId) ? [] : tree.children(ownerId).filter((note) => plan.phase(note.id)))];
  return places.flatMap((place) => tree.children(place.id).filter((note) => plan.milestone(note.id))
    .map((note) => ({ note, milestone: plan.milestone(note.id), phase: plan.phase(place.id) ? place : null })))
    .sort((a, b) => a.milestone.day.localeCompare(b.milestone.day) || a.note.id - b.note.id);
}

export function slipOf(plan, id) {
  const phase = plan.phase(id);
  const milestone = plan.milestone(id);
  const changes = plan.changesOf(id);
  const days = phase ? plan.workingDaysBetween(phase.baseline_end, phase.end)
    : milestone ? plan.workingDaysBetween(milestone.baseline_day, milestone.day) : 0;
  // Only the end (or the day) slipping counts as later; a start moving is a move.
  const later = changes.filter((change) => change.field !== "start" && change.new > change.old).length;
  // One move changes the start and the end together: they share a changed_at, so it counts once.
  const moves = new Set(changes.map((change) => (change.changed_at ? `${change.changed_at}|${change.reason ?? ""}` : change.id))).size;
  return { days, moves, later, keepsSlipping: later >= KEEPS_SLIPPING };
}

export function slipText(slip) {
  if (!slip.moves) return "";
  const days = slip.days > 0 ? `+${slip.days} d` : slip.days < 0 ? `${slip.days} d` : "on its first date";
  return `${days}, moved ${slip.moves}×`;
}

export function slipWords(slip) {
  if (!slip.moves) return "";
  const n = Math.abs(slip.days);
  const days = slip.days > 0 ? `${n} day${n === 1 ? "" : "s"} later than planned` : slip.days < 0
    ? `${n} day${n === 1 ? "" : "s"} earlier than planned` : "back on its first dates";
  return `${days}, moved ${slip.moves === 1 ? "once" : `${slip.moves} times`}`;
}

export function changeText(change, today = null) {
  const when = change.changed_at ? dayText(localDayOf(change.changed_at), { today }) : "";
  const field = { start: "start", end: "end", day: "day" }[change.field] ?? change.field;
  const reason = change.reason ? ` — ${change.reason}` : "";
  return `${when}: ${field} ${dayText(change.old, { today })} → ${dayText(change.new, { today })}${reason}`;
}

/** The status line after a date save. before: the dates it had ({ start, end } or { day });
 * values: the dates sent. changes: what the server logged; with none, the moves are worked out
 * from before and values. */
export function savedText(title, before, values, changes, today = null) {
  if (changes.length) return `"${title}": ${changes.map((change) => changeText(change, today)).join("; ")}`;
  const moves = ["start", "end", "day"].filter((field) => values[field] && before[field] && values[field] !== before[field])
    .map((field) => `${field} ${dayText(before[field], { today })} → ${dayText(values[field], { today })}`);
  return moves.length ? `"${title}": ${moves.join("; ")}` : `"${title}" kept its dates`;
}

export function projectSpan(tree, plan, projectId) {
  const days = [];
  for (const { phase } of phasesOf(tree, plan, projectId)) days.push(phase.start, phase.end);
  for (const { milestone } of milestonesOf(tree, plan, projectId)) days.push(milestone.day);
  if (!days.length) return null;
  days.sort();
  return { start: days[0], end: days[days.length - 1] };
}

export function nextMilestone(tree, plan, projectId) {
  return milestonesOf(tree, plan, projectId).find(({ milestone }) => !milestone.done_day) ?? null;
}

/** Whether any phase or milestone of the project keeps slipping (moved later 3+ times). */
export function projectSlipping(tree, plan, projectId) {
  const ids = [...phasesOf(tree, plan, projectId).map(({ note }) => note.id),
    ...milestonesOf(tree, plan, projectId).map(({ note }) => note.id)];
  return ids.some((id) => slipOf(plan, id).keepsSlipping);
}

export function moveImpact(tree, plan, id, values, due = "") {
  const phase = plan.phase(id);
  const milestone = plan.milestone(id);
  const oldEnd = phase ? phase.end : milestone?.day;
  const newEnd = phase ? values.end : values.day;
  if (!oldEnd || !newEnd || newEnd === oldEnd) return "";
  const shift = plan.workingDaysBetween(oldEnd, newEnd);
  const parts = [`${shift > 0 ? "+" : ""}${shift} d`];
  if (shift > 0) {
    const later = slipOf(plan, id).later + 1;
    const nth = later === 1 ? "1st" : later === 2 ? "2nd" : later === 3 ? "3rd" : `${later}th`;
    parts.push(`${nth} move later`);
  }
  let tail = "";
  const projectId = phase ? tree.parentId(id) : null;
  if (phase && projectId !== null && shift > 0) {
    // Phases that start before the new end, but didn't overlap it before, get pushed.
    const pushed = phasesOf(tree, plan, projectId).filter(({ note, phase: other }) => note.id !== id
      && other.start > oldEnd && other.start <= newEnd).map(({ note }) => note.title);
    if (pushed.length) tail = `pushes ${pushed.length === 1 ? pushed[0] : `${pushed.slice(0, -1).join(", ")} and ${pushed[pushed.length - 1]}`}`;
  }
  if (due) {
    const span = projectId !== null ? projectSpan(tree, plan, projectId) : null;
    const end = [span?.end ?? "", newEnd].sort()[1];
    const slack = plan.workingDaysBetween(end, due);
    tail = [tail, slack >= 0 ? `${slack} d slack left before due` : `${-slack} d past the due date`].filter(Boolean).join("; ");
  }
  return [parts.join(" · "), tail].filter(Boolean).join(" · ");
}
