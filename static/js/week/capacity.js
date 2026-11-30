// A day's capacity: the working hours (the timesheet's settings, lunch left out), what
// meetings and task blocks fill of them, and what is free. Minutes after midnight
// throughout. Pure.
//
//   workingSpans(settings)                 [[start, end]]: the working day, lunch cut out
//                                          (08:00–17:00, lunch 12:00–13:00 by default)
//   busyOn(ctx, day)                       { meetings: [[s, e]], focus: [[s, e]] }: the day's
//                                          timed meetings (not cancelled; no end: 30 min) and
//                                          task blocks; ctx.held: more events counted as
//                                          meetings ([{ day, time, end_time }]: Today's To file)
//   dayCapacity(ctx, day, settings)        { workMin, meetingMin, focusMin, freeMin }: inside
//                                          the working hours; overlaps counted once (a
//                                          meeting wins over a block under it; a timed day
//                                          off over both, and it isn't working time)
//   freeGaps(ctx, day, settings, from?)    [[s, e]]: free stretches of the working hours, from
//                                          a minute on (today: now); a timed day off is busy
//   firstFreeSlot(ctx, { length, from: { day, minute }, until?, settings, days? })
//                                          { day, start, end } of the first free stretch that
//                                          long on a working day (not a weekend, not one of
//                                          the timesheet's holidays), on or before until; null
//   isWorkingDay(day, settings)            not a weekend, a holiday or a whole day off
//   addWorkingDays(day, n, settings)       the day n working days after a day
//   timeOffDays(timeSettings, pto, days)   { day: { kind, name, hours, note, id, first, last,
//                                          start: null, end: null } }: the untimed days off,
//                                          one a day (id: the time_off entry's, null for a
//                                          holiday; first, last: its days), for settings.off.
//                                          pto (/api/time/week's) is the truth for the days
//                                          shown; past them, the upcoming holidays and the time
//                                          off ranges (hours null: the whole day)
//   timeOffBlocks(timeSettings, pto, days) { day: [entry] }: the timed days off (time blocks,
//                                          spec 073), by start; start, end in minutes; none on
//                                          a holiday. For settings.offBlocks
//   dayOff(day, settings)                  { kind, name, hours, note, offMin, whole, timed } or
//                                          null: the untimed day off; offMin the working
//                                          minutes it takes, whole when that is all of them
//   offSpans(day, settings)                [[start, end]]: the day's time blocks' ranges
//   offChip(off)                           { label, title }: "Thanksgiving", "Time Off · 4 h"
//   hoursText(minutes)                     "3.5 h", "45 min"
//
// settings: the timesheet's settings plus holidays: [day] (Today's), off: { day: off } and
// offBlocks: { day: [off] } (the calendar's). A part day off without times shrinks the day's working minutes; one with
// times (a block on the Week, spec 073) is a busy range, as a meeting is.
import { addDays, dateOf, localDay } from "../meetings/meeting-days.js";
import { allMeetings } from "../meetings/meetings-model.js";
import { DEFAULT_LENGTH, STEP, minutes } from "../calendar/week-model.js";

const DEFAULTS = { day_start: "08:00", day_end: "17:00", lunch_start: "12:00", lunch_end: "13:00" };
// How far ahead a slot is looked for when the task has no due day.
const LOOK_AHEAD_DAYS = 14;

export function workingSpans(settings = {}) {
  const value = (key) => minutes(settings[key] || DEFAULTS[key]);
  const start = value("day_start");
  const end = value("day_end");
  const lunchStart = settings.lunch_start === "" ? null : value("lunch_start");
  const lunchEnd = settings.lunch_end === "" ? null : value("lunch_end");
  if (start === null || end === null || end <= start) return [[minutes(DEFAULTS.day_start), minutes(DEFAULTS.day_end)]];
  if (lunchStart === null || lunchEnd === null || !(start <= lunchStart && lunchStart < lunchEnd && lunchEnd <= end)) return [[start, end]];
  return [[start, lunchStart], [lunchEnd, end]].filter(([s, e]) => s < e);
}

export function busyOn({ tree, meetings, tasks, sessions = [], held = [] }, day) {
  const timed = meetings ? allMeetings(tree, meetings)
    .filter(({ meeting, archived }) => !archived && !meeting.cancelled)
    .map(({ meeting }) => meeting) : [];
  const meetingSpans = [...timed, ...held].filter((event) => event.day === day && event.time)
    .map((event) => {
      const start = minutes(event.time);
      return [start, minutes(event.end_time) ?? start + DEFAULT_LENGTH];
    });
  const live = tasks ? new Set(tasks.all().map((task) => task.id)) : null;
  const focus = sessions.filter((session) => session.day === day && (!live || live.has(session.task_id)))
    .map((session) => [minutes(session.start), minutes(session.end)]);
  return { meetings: meetingSpans, focus };
}

/** Merged, sorted spans. */
function merge(spans) {
  const sorted = spans.filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [s, e] of sorted) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

function clip(spans, inside) {
  return merge(spans).flatMap(([s, e]) => inside.map(([a, b]) => [Math.max(s, a), Math.min(e, b)]).filter(([x, y]) => x < y));
}

function total(spans) {
  return spans.reduce((sum, [s, e]) => sum + (e - s), 0);
}

/** spans minus cuts. */
function subtract(spans, cuts) {
  let out = spans.map((span) => [...span]);
  for (const [cs, ce] of merge(cuts)) {
    out = out.flatMap(([s, e]) => (ce <= s || cs >= e ? [[s, e]] : [[s, cs], [ce, e]].filter(([x, y]) => x < y)));
  }
  return out;
}

export function dayCapacity(ctx, day, settings) {
  const work = workingSpans(settings);
  const busy = busyOn(ctx, day);
  const off = offSpans(day, settings);
  const meetingSpans = subtract(clip(busy.meetings, work), off);
  const focusSpans = subtract(clip(busy.focus, work), [...meetingSpans, ...off]);
  const workMin = Math.max(0, total(work) - (dayOff(day, settings)?.offMin ?? 0) - total(clip(off, work)));
  const meetingMin = total(meetingSpans);
  const focusMin = total(focusSpans);
  return { workMin, meetingMin, focusMin, freeMin: Math.max(0, workMin - meetingMin - focusMin) };
}

export function freeGaps(ctx, day, settings, from = 0) {
  const busy = busyOn(ctx, day);
  const open = subtract(workingSpans(settings), [...busy.meetings, ...busy.focus, ...offSpans(day, settings)]);
  return open.map(([s, e]) => [Math.max(s, from), e]).filter(([s, e]) => s < e);
}

export function isWorkingDay(day, settings = {}) {
  const weekday = dateOf(day).getDay();
  if (weekday === 0 || weekday === 6) return false;
  if ((settings.holidays ?? []).includes(day)) return false;
  return !dayOff(day, settings)?.whole;
}

export function addWorkingDays(day, n, settings = {}) {
  let date = dateOf(day);
  let left = n;
  while (left > 0) {
    date = addDays(date, 1);
    if (isWorkingDay(localDay(date), settings)) left -= 1;
  }
  return localDay(date);
}

const OFF_LABELS = { time_off: "Time Off", sick: "Sick" };
// A holiday first, then sick time, then time off: the server's order (db/time_repo.py).
const OFF_RANK = { holiday: 0, sick: 1, time_off: 2 };

// Every entry each weekday has: holidays, untimed days off and time blocks. pto (the
// server's, for the days shown) may list several a day: one untimed, then its blocks.
function offLists(timeSettings, pto, days) {
  const lists = {};
  const put = (day, entry) => {
    const weekday = dateOf(day).getDay();
    if (weekday !== 0 && weekday !== 6) (lists[day] ??= []).push(entry);
  };
  for (const { day, name } of timeSettings?.upcoming ?? []) {
    put(day, { kind: "holiday", name, hours: null, note: "", id: null, first: day, last: day, start: null, end: null });
  }
  const ranges = timeSettings?.time_off ?? [];
  for (const range of ranges) {
    for (let date = dateOf(range.first), day = range.first; day <= (range.last || range.first); date = addDays(date, 1), day = localDay(date)) {
      put(day, { kind: range.kind, name: OFF_LABELS[range.kind] ?? "Time Off", hours: range.hours > 0 ? range.hours : null, note: range.note ?? "",
        id: range.id ?? null, first: range.first, last: range.last || range.first, ...timesOf(range) });
    }
  }
  if (pto) {
    for (const day of days) delete lists[day];
    for (const { day, kind, name, hours, id = null, first, last, start, end } of pto) {
      // By id when the server sends it; an older answer is matched by kind and day.
      const range = ranges.find((each) => (id !== null ? each.id === id
        : each.kind === kind && each.first <= day && day <= (each.last || each.first)));
      put(day, { kind, name, hours, note: kind === "holiday" ? "" : range?.note ?? "",
        id: kind === "holiday" ? null : id ?? range?.id ?? null, first: first ?? range?.first ?? day,
        last: last ?? (range ? range.last || range.first : day),
        ...(kind === "holiday" ? { start: null, end: null }
          : start !== undefined || end !== undefined ? timesOf({ start, end }) : timesOf(range ?? {})) });
    }
  }
  return lists;
}

export function timeOffDays(timeSettings, pto = [], days = []) {
  const off = {};
  for (const [day, list] of Object.entries(offLists(timeSettings, pto, days))) {
    const untimed = list.filter((entry) => !isTimed(entry));
    // A holiday first, then sick time, then time off; the first of a rank.
    if (untimed.length) off[day] = untimed.reduce((best, entry) => (OFF_RANK[entry.kind] < OFF_RANK[best.kind] ? entry : best));
  }
  return off;
}

export function timeOffBlocks(timeSettings, pto = [], days = []) {
  const blocks = {};
  for (const [day, list] of Object.entries(offLists(timeSettings, pto, days))) {
    if (list.some((entry) => entry.kind === "holiday")) continue;
    const timed = list.filter(isTimed).sort((a, b) => a.start - b.start);
    if (timed.length) blocks[day] = timed;
  }
  return blocks;
}

// "HH:MM" from the server ("" or missing: untimed) to minutes, both or neither.
function timesOf({ start, end }) {
  const from = minutes(start);
  const to = minutes(end);
  return from !== null && to !== null && from < to ? { start: from, end: to } : { start: null, end: null };
}

function isTimed(entry) {
  return entry.start !== null && entry.start !== undefined && entry.end !== null && entry.end !== undefined;
}

export function dayOff(day, settings = {}) {
  const entry = settings.off?.[day];
  if (!entry) return null;
  const workMin = total(workingSpans(settings));
  const offMin = entry.hours === null || entry.hours === undefined ? workMin : Math.min(workMin, Math.max(0, entry.hours * 60));
  return { ...entry, offMin, whole: offMin >= workMin, timed: false };
}

export function offSpans(day, settings = {}) {
  return (settings.offBlocks?.[day] ?? []).map((entry) => [entry.start, entry.end]);
}

export function offChip(off) {
  const name = off.kind === "holiday" ? off.name || "Holiday" : OFF_LABELS[off.kind] ?? "Time Off";
  const label = off.whole ? name : `${name} · ${Number((off.offMin / 60).toFixed(2))} h`;
  const title = [label, off.note].filter(Boolean).join("\n");
  return { label, title };
}

export function firstFreeSlot(ctx, { length = DEFAULT_LENGTH, from, until = "", settings = {} }) {
  const last = until || localDay(addDays(dateOf(from.day), LOOK_AHEAD_DAYS));
  for (let date = dateOf(from.day), day = from.day; day <= last; date = addDays(date, 1), day = localDay(date)) {
    if (!isWorkingDay(day, settings)) continue;
    // Today starts at the next quarter hour, not in the past.
    const start = day === from.day ? Math.ceil(from.minute / STEP) * STEP : 0;
    // A part day off without times is less room, not a time range: no slot once it leaves
    // too little. A timed one is a range freeGaps already leaves out.
    if (dayOff(day, settings) && dayCapacity(ctx, day, settings).freeMin < length) continue;
    const gap = freeGaps(ctx, day, settings, start).find(([s, e]) => e - s >= length);
    if (gap) return { day, start: gap[0], end: gap[0] + length };
  }
  return null;
}

export function hoursText(total) {
  if (total < 60) return `${Math.round(total)} min`;
  const hours = Math.round((total / 60) * 2) / 2;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
}
