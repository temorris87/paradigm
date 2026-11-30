// What the Today page shows (static/js/today/today-page.js), worked out from the app's ctx:
// { tree, meetings, records, tasks, sessions, statusLogs, timeSettings, importStatus, pending }
// (pending: the imported events still to file, GET /api/calendar/pending).
// now is a Date (passed in, so tests set the clock). Pure.
//
//   planningSettings(timeSettings)   the working hours and the holidays' days, for capacity.js
//   nowBlock(ctx, now)               the task block on now: { entry, session, start, end, elapsed,
//                                    left, next: false }; else today's next block (next: true);
//                                    else null
//   dayTimeline(ctx, now)            { capacity, rows: [{ key, time, kind: meeting | pending | task |
//                                    free | suggest, title, detail, id, taskId?, sessionId?, past,
//                                    done, current, minutes? }] } by time; free: a gap of 30 min or
//                                    more in the working hours not yet over; pending: an imported
//                                    event still to file (on the Week's To file), muted
//   freeLeft(ctx, now)               the day column's head: { state: left | none | over | off,
//                                    freeMin (free working time from now on, outside meetings
//                                    and blocks), meetingMin, focusMin (the whole day's) }
//   freeLeftText(left)               "2.5 h free left today · 1.5 h meetings · 1 h focus",
//                                    "No free time left today", "Working day over", "Day off"
//   restIsFree(ctx, now)             the Now card's empty headline: nothing more on today (no
//                                    meeting still to come) and free working time left
//   upNext(ctx, now)                 [item] in groups (spec 057), each ranked as before: the
//                                    follow-ups due today or earlier, oldest first (group
//                                    "follow": a day past is carried, never late); overdue,
//                                    oldest due first ("late": "was due Tue", quiet); due today,
//                                    then due within 5 working days, by day, up to this week's
//                                    Sunday ("week") and after it ("later"); questions waiting
//                                    over 7 days, oldest first ("questions"). Never done
//                                    tasks, tasks of on-hold or archived hubs, or snoozed ones;
//                                    never a follow-up due later.
//   UP_NEXT_GROUPS                   [{ key, label }]: Up next's groups in their order
//                                    item: { key, group, kind: task | followup | question,
//                                    reason, reasonKind (overdue | followup | carried | due |
//                                    asked), glyph, title, detail, estimate, place, placed, id,
//                                    taskId?, questionId? }
//   projectRows(ctx, now)            live projects (on hold last) with their latest status:
//                                    { id, title, health, line, day, stale, age }
//   staleCount(ctx, now)             live projects whose status is stale or never logged
//   contextOf(ctx, now)              the note window's strip: { block, next } (block: the task
//                                    block on now, as nowBlock; next: { note, meeting, start }
//                                    the next meeting starting within 2 h), or null with neither
//   navCounts(ctx, now)              { overdue, freeMin }: overdue items in Up next (never a
//                                    follow-up; the top bar's Today badge), and the free
//                                    working time left this week from now
import { areaOf } from "../hubs/hub-areas.js";
import { addDays, dateOf, localDay } from "../meetings/meeting-days.js";
import { allMeetings, shortTitle } from "../meetings/meetings-model.js";
import { prepFor, prepText } from "../meetings/prep-model.js";
import { isArchived } from "../notes/hub-groups.js";
import { DEFAULT_LENGTH, clock, minutes } from "../calendar/week-model.js";
import { StatusLogs, firstSentence, healthOf } from "../status/status-model.js";
import { carriedReason } from "../tasks/follow-up-model.js";
import { groupLabel, wasDueText, weekSunday } from "../tasks/task-groups.js";
import { estimateText, isMine, taskEntries } from "../tasks/tasks-model.js";
import { addWorkingDays, dayCapacity, freeGaps, hoursText, isWorkingDay, workingSpans } from "../week/capacity.js";
import { dayText } from "../ui/dates.js";
import { openQuestions } from "./today-facts.js";
import { storyStepChip } from "../plan/plan-stories-model.js";

// A gap shorter than this isn't worth a line on the timeline.
const MIN_GAP = 30;
// Up next's groups: every task list's names (tasks/task-groups.js), its follow-ups first
// (Figma 64:1813), then its open questions.
export const UP_NEXT_GROUPS = Object.freeze(["follow", "late", "week", "later"].map((key) => Object.freeze({ key, label: groupLabel(key) }))
  .concat(Object.freeze({ key: "questions", label: "Open Questions" })));
// Questions older than this many days join Up next.
const ASKED_DAYS = 7;
// "Due soon": within this many working days.
const SOON_WORKING_DAYS = 5;
const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

export function planningSettings(timeSettings) {
  return { ...(timeSettings?.settings ?? {}), holidays: (timeSettings?.upcoming ?? []).map((each) => each.day) };
}

function minuteOf(now) {
  return now.getHours() * 60 + now.getMinutes();
}

function daysBetween(a, b) {
  return Math.round((dateOf(b) - dateOf(a)) / 86400000);
}

function liveEntries(ctx) {
  return ctx.tasks ? taskEntries(ctx.tree, ctx.tasks).filter((entry) => !entry.archived) : [];
}

export function nowBlock(ctx, now) {
  const day = localDay(now);
  const at = minuteOf(now);
  const entries = new Map(liveEntries(ctx).map((entry) => [entry.task.id, entry]));
  const today = (ctx.sessions ?? []).filter((session) => session.day === day && entries.has(session.task_id))
    .map((session) => ({ session, entry: entries.get(session.task_id), start: minutes(session.start), end: minutes(session.end) }))
    .sort((a, b) => a.start - b.start);
  const current = today.find((block) => block.start <= at && at < block.end);
  if (current) return { ...current, elapsed: at - current.start, left: current.end - at, next: false };
  const next = today.find((block) => block.start > at && !block.entry.task.done);
  return next ? { ...next, elapsed: 0, left: next.end - next.start, next: true } : null;
}

export function dayTimeline(ctx, now) {
  const day = localDay(now);
  const at = minuteOf(now);
  const settings = planningSettings(ctx.timeSettings);
  const rows = [];
  if (ctx.meetings) {
    for (const { note, meeting, archived } of allMeetings(ctx.tree, ctx.meetings)) {
      if (archived || meeting.day !== day) continue;
      const start = minutes(meeting.time);
      const end = minutes(meeting.end_time) ?? (start === null ? null : start + DEFAULT_LENGTH);
      const prep = prepText(prepFor(ctx, note.id, now));
      rows.push({ key: `meeting:${note.id}`, time: meeting.time || "", sort: start ?? 24 * 60, kind: "meeting",
        title: `${meeting.cancelled ? "Cancelled: " : ""}${shortTitle(note, meeting)}`, detail: meeting.cancelled ? "" : prep,
        id: note.id, past: end !== null && end <= at, done: false, current: start !== null && start <= at && at < end,
        muted: Boolean(meeting.cancelled) });
    }
  }
  // A first import's events wait in To file (no hub yet): show them, or the day looks empty.
  for (const event of ctx.pending ?? []) {
    if (event.day !== day) continue;
    const start = minutes(event.time);
    const end = minutes(event.end_time) ?? (start === null ? null : start + DEFAULT_LENGTH);
    rows.push({ key: `pending:${event.id}`, time: event.time || "", sort: start ?? 24 * 60, kind: "pending",
      title: event.title, detail: "to file on the Week (g w)", id: null, past: end !== null && end <= at, done: false,
      current: start !== null && start <= at && at < end, muted: true });
  }
  const entries = new Map(liveEntries(ctx).map((entry) => [entry.task.id, entry]));
  for (const session of ctx.sessions ?? []) {
    const entry = entries.get(session.task_id);
    if (session.day !== day || !entry) continue;
    const start = minutes(session.start);
    const end = minutes(session.end);
    rows.push({ key: `task:${session.id}`, time: session.start, sort: start, kind: "task", title: entry.task.title,
      detail: entry.hub && entry.hub.id !== entry.note.id ? entry.hub.title : "", id: entry.note.id, taskId: entry.task.id,
      sessionId: session.id, past: end <= at, done: entry.task.done, current: start <= at && at < end });
  }
  if (isWorkingDay(day, settings)) {
    for (const [start, end] of freeGaps(busyCtx(ctx), day, settings, at)) {
      if (end - start < MIN_GAP) continue;
      rows.push({ key: `free:${start}`, time: clock(start), sort: start, kind: "free", title: `${gapText(end - start)} free`,
        detail: "press s on an item to fill", id: null, past: false, done: false, current: false, minutes: end - start });
    }
  }
  const stale = staleCount(ctx, now);
  if (stale) {
    const end = minutes(settings.day_end || "17:00") ?? 17 * 60;
    rows.push({ key: "suggest:log", time: clock(end - 30), sort: end - 30, kind: "suggest", title: "Log Status",
      detail: `${stale} project${stale === 1 ? "" : "s"} stale (suggested)`, id: null, past: false, done: false, current: false });
  }
  rows.sort((a, b) => a.sort - b.sort || kindOrder(a) - kindOrder(b));
  return { capacity: dayCapacity(busyCtx(ctx), day, settings), rows: rows.map(({ sort, ...row }) => row) };
}

// Imported events still in To file fill the day as meetings do, or a first import's day reads free.
function busyCtx(ctx) {
  return { ...ctx, held: ctx.pending ?? [] };
}

export function freeLeft(ctx, now) {
  const day = localDay(now);
  const at = minuteOf(now);
  const settings = planningSettings(ctx.timeSettings);
  const capacity = dayCapacity(busyCtx(ctx), day, settings);
  const facts = { freeMin: 0, meetingMin: capacity.meetingMin, focusMin: capacity.focusMin };
  if (!isWorkingDay(day, settings)) return { state: "off", ...facts };
  const spans = workingSpans(settings);
  if (at >= spans[spans.length - 1][1]) return { state: "over", ...facts };
  const gaps = freeGaps(busyCtx(ctx), day, settings, at).reduce((sum, [start, end]) => sum + (end - start), 0);
  // A part day off shrinks the day, not a time range: never more left than the day has free.
  const freeMin = Math.min(gaps, capacity.freeMin);
  return { state: freeMin > 0 ? "left" : "none", ...facts, freeMin };
}

export function freeLeftText({ state, freeMin, meetingMin, focusMin }) {
  if (state === "off") return "Day off";
  if (state === "over") return "Working day over";
  if (state === "none") return "No free time left today";
  const parts = [`${hoursText(freeMin)} free left today`];
  if (meetingMin) parts.push(`${hoursText(meetingMin)} meetings`);
  if (focusMin) parts.push(`${hoursText(focusMin)} focus`);
  return parts.join(" · ");
}

export function restIsFree(ctx, now) {
  if (freeLeft(ctx, now).state !== "left") return false;
  const day = localDay(now);
  const at = minuteOf(now);
  const later = ctx.meetings ? allMeetings(ctx.tree, ctx.meetings).some(({ meeting, archived }) => !archived && !meeting.cancelled
    && meeting.day === day && (minutes(meeting.end_time) ?? (minutes(meeting.time) ?? 0) + DEFAULT_LENGTH) > at) : false;
  const toFile = (ctx.pending ?? []).some((event) => event.day === day
    && (minutes(event.end_time) ?? (minutes(event.time) ?? 0) + DEFAULT_LENGTH) > at);
  return !later && !toFile;
}

function kindOrder(row) {
  return { meeting: 0, pending: 0, task: 1, free: 2, suggest: 3 }[row.kind];
}

function gapText(total) {
  if (total < 60) return `${total} min`;
  const hours = Math.round((total / 60) * 2) / 2;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
}

/** Whether a task's hub is on hold or archived (it drops out of Up next). */
function resting(ctx, entry) {
  const hub = entry.hub;
  if (!hub) return false;
  if (hub.status === "on_hold" || isArchived(ctx.tree, hub.id)) return true;
  return false;
}

export function upNext(ctx, now) {
  const day = localDay(now);
  const settings = planningSettings(ctx.timeSettings);
  const soon = addWorkingDays(day, SOON_WORKING_DAYS, settings);
  // A plan step given to someone else or a role (spec 076) is never in my list.
  const open = liveEntries(ctx).filter((entry) => !entry.task.done && !resting(ctx, entry) && isMine(entry.task)
    && !(entry.task.snoozed_until && entry.task.snoozed_until > day));
  const mine = open.filter((entry) => entry.task.delegate_id === null);
  const taken = new Set();
  const items = [];
  const sunday = weekSunday(day);
  const add = (entry, reason, reasonKind, group, kind = "task") => {
    if (taken.has(entry.task.id)) return;
    taken.add(entry.task.id);
    items.push({ ...taskItem(ctx, entry, reason, reasonKind, kind, now), group });
  };
  const dueGroup = (due) => (due <= sunday ? "week" : "later");
  // Today's follow-ups first: one not dealt with carries to the next day (Tyson, 2026-11-27).
  const follow = open.filter((entry) => entry.task.delegate_id !== null && entry.task.follow_up && entry.task.follow_up <= day)
    .sort((a, b) => a.task.follow_up.localeCompare(b.task.follow_up));
  for (const entry of follow) {
    const { reason, reasonKind } = carriedReason(entry.task.follow_up, day);
    add(entry, reason, reasonKind, "follow", "followup");
  }
  const byDue = (a, b) => a.task.due.localeCompare(b.task.due);
  for (const entry of mine.filter((each) => each.task.due && each.task.due < day).sort(byDue)) {
    add(entry, wasDueText(entry.task.due, day), "overdue", "late");
  }
  for (const entry of mine.filter((each) => each.task.due === day)) add(entry, "Due today", "due", "week");
  for (const entry of mine.filter((each) => each.task.due > day && each.task.due <= soon).sort(byDue)) {
    const ahead = daysBetween(day, entry.task.due);
    add(entry, ahead < 7 ? `Due ${WEEKDAYS[dateOf(entry.task.due).getDay()]}` : `Due ${dayText(entry.task.due, { today: day, weekday: false })}`,
      "due", dueGroup(entry.task.due));
  }
  if (ctx.records) {
    for (const { note, record, hub, archived } of openQuestions(ctx.tree, ctx.records)) {
      const age = daysBetween(record.day, day);
      if (archived || age <= ASKED_DAYS || hub.status === "on_hold") continue;
      items.push({ key: `question:${note.id}`, group: "questions", kind: "question", reason: `Asked ${age} d`, reasonKind: "asked", glyph: "?",
        title: note.title, detail: hub.title, estimate: "", place: "answer", placed: false, id: note.id, questionId: note.id,
        hubId: hub.id });
    }
  }
  return items;
}

function taskItem(ctx, entry, reason, reasonKind, kind, now) {
  const { task, note, hub } = entry;
  const person = task.delegate_id === null ? null : ctx.tree.get(task.delegate_id);
  const where = [person?.title, hub?.title ?? note.title, entry.parent ? `in ${entry.parent.title}` : ""].filter(Boolean).join(" · ");
  const placement = kind === "followup" ? { place: "nudge", placed: false } : placementOf(ctx, task.id, now);
  return { key: `task:${task.id}`, kind, reason, reasonKind, glyph: kind === "followup" ? "→" : "☐", title: task.title,
    detail: where, estimate: estimateText(task.estimate_min), ...placement, id: note.id, taskId: task.id, hubId: hub?.id ?? null,
    chip: storyStepChip(ctx.plan, task) };
}

/** Where a task is on the calendar: "in calendar" (a block later), "15:00" (today), or the
 * hint to schedule it. */
export function placementOf(ctx, taskId, now) {
  const day = localDay(now);
  const at = clock(minuteOf(now));
  const next = (ctx.sessions ?? []).filter((session) => session.task_id === taskId && (session.day > day || (session.day === day && session.end > at)))
    .sort((a, b) => `${a.day} ${a.start}`.localeCompare(`${b.day} ${b.start}`))[0];
  if (!next) return { place: "s schedule", placed: false };
  return { place: next.day === day ? next.start : "in calendar", placed: true };
}


export function projectRows(ctx, now) {
  const logs = ctx.statusLogs ?? new StatusLogs();
  const live = ctx.tree.children(null).filter((note) => note.kind === "project" && !note.archived_at);
  const rows = live.map((project) => {
    const health = healthOf(logs, project, now);
    return { id: project.id, title: project.title, health: health.key, label: health.label,
      line: health.entry ? firstSentence(health.entry.text) : "", day: health.entry?.day ?? "", stale: health.stale || (health.never && health.key !== "on_hold"),
      never: health.never, age: health.age, area: areaOf(ctx.tree, project.id)?.title ?? "" };
  });
  const rank = (row) => (row.health === "on_hold" ? 1 : 0);
  return rows.sort((a, b) => rank(a) - rank(b) || a.area.localeCompare(b.area) || a.title.localeCompare(b.title));
}

export function staleCount(ctx, now) {
  return projectRows(ctx, now).filter((row) => row.stale).length;
}

export function navCounts(ctx, now) {
  const day = localDay(now);
  const settings = planningSettings(ctx.timeSettings);
  const overdue = upNext(ctx, now).filter((item) => item.reasonKind === "overdue").length;
  let freeMin = 0;
  // From today to Sunday: today from now on, the other working days whole.
  for (let date = new Date(now.getFullYear(), now.getMonth(), now.getDate()); ; date = addDays(date, 1)) {
    const each = localDay(date);
    if (isWorkingDay(each, settings)) {
      freeMin += freeGaps(ctx, each, settings, each === day ? minuteOf(now) : 0).reduce((sum, [s, e]) => sum + (e - s), 0);
    }
    if (date.getDay() === 0) break;
  }
  return { overdue, freeMin };
}

// The strip shows what is within this many minutes.
const CONTEXT_MINUTES = 120;

export function contextOf(ctx, now) {
  const at = minuteOf(now);
  const current = nowBlock(ctx, now);
  const block = current && !current.next ? current : null;
  const day = localDay(now);
  const next = ctx.meetings ? allMeetings(ctx.tree, ctx.meetings)
    .filter(({ meeting, archived }) => !archived && !meeting.cancelled && meeting.day === day && meeting.time
      && minutes(meeting.time) >= at && minutes(meeting.time) - at <= CONTEXT_MINUTES)
    .sort((a, b) => a.meeting.time.localeCompare(b.meeting.time))[0] ?? null : null;
  if (!block && !next) return null;
  return { block, next: next ? { note: next.note, meeting: next.meeting, start: minutes(next.meeting.time) } : null };
}
