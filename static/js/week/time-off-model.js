// Sick time and time off logged from the Week (the new-meeting dialog's Time Off and Sick, the
// tray's Days Off chips, a day off's chip menu): what the dialog opens with, what a drop logs,
// what it says. Pure; minutes after midnight, as week/capacity.js.
//
//   OFF_KINDS                      [["time_off", "Time Off"], ["sick", "Sick"]]
//   offName(kind)                  "Time Off", "Sick"
//   dayEndMinute(settings)         where the working day ends (the timesheet's day end)
//   hoursToDayEnd(minute, settings)  the working hours from a minute to the day's end (lunch
//                                  left out), to the quarter hour; 0 once the day is over
//   dropRefusal(day, settings)     "That's not a working day" for a weekend or a holiday, else ""
//   blockRefusal(day, settings)    a time block's (dropped or moved): dropRefusal's, or
//                                  "That's already a whole day off" (the server's words too)
//   parseHours(text)               "" -> 0 (the whole day), "4" -> 4; throws outside 0.25–24
//   hoursValue(hours)              the Hours a day box's text: "" for a whole day (0, null)
//   loggedText(kind, day)          "Time Off logged Fri 27 Nov"
//   newestEntry(timeOff, { kind, first, last })   the id of the entry just added (the highest
//                                  id of that kind and those days in the settings' time_off), or null
//   entryFor(off, timeOff)         the time_off entry a day's chip or block stands for ({ id,
//                                  kind, first, last, hours, note, start, end }): the settings'
//                                  by id, else the chip's own (start, end "HH:MM", "" untimed)
//   offTimes(start, end)           the Edit… dialog's Starts and Ends: { start, end } ("HH:MM"),
//                                  null when both are empty; throws for one alone or start ≥ end
//   movedText(kind, day, start, end)  "Sick moved to Tue 24 Nov 10:00–13:00"
import { dayText, whenText } from "../ui/dates.js";
import { dateOf } from "../meetings/meeting-days.js";
import { dayOff, workingSpans } from "./capacity.js";
import { clock, minutes } from "../calendar/week-model.js";

export const OFF_KINDS = [["time_off", "Time Off"], ["sick", "Sick"]];
const NAMES = Object.fromEntries(OFF_KINDS);
const QUARTER = 15;

export function offName(kind) {
  return NAMES[kind] ?? "Time Off";
}

export function dayEndMinute(settings = {}) {
  const spans = workingSpans(settings);
  return spans[spans.length - 1][1];
}

export function hoursToDayEnd(minute, settings = {}) {
  const left = workingSpans(settings).reduce((sum, [start, end]) => sum + Math.max(0, end - Math.max(start, minute)), 0);
  return Math.round(left / QUARTER) / (60 / QUARTER);
}

export function dropRefusal(day, settings = {}) {
  const weekday = dateOf(day).getDay();
  const holiday = settings.off?.[day]?.kind === "holiday" || (settings.holidays ?? []).includes(day);
  return weekday === 0 || weekday === 6 || holiday ? "That's not a working day" : "";
}

export function blockRefusal(day, settings = {}) {
  // A block on a whole day off would log no hours: a 0 h line on the Timesheet.
  return dropRefusal(day, settings) || (dayOff(day, settings)?.whole ? "That's already a whole day off" : "");
}

export function parseHours(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return 0;
  const hours = Number(raw);
  if (!Number.isFinite(hours) || hours < 0.25 || hours > 24) {
    throw new Error("Hours a day is from 0.25 to 24 (empty: the whole day)");
  }
  return hours;
}

export function hoursValue(hours) {
  return hours ? String(hours) : "";
}

export function loggedText(kind, day) {
  return `${offName(kind)} logged ${dayText(day)}`;
}

export function newestEntry(timeOff = [], { kind, first, last }) {
  const ids = timeOff.filter((entry) => entry.kind === kind && entry.first === first && (entry.last || entry.first) === (last || first))
    .map((entry) => entry.id);
  return ids.length ? Math.max(...ids) : null;
}

export function entryFor(off, timeOff = []) {
  if (!off || off.id === null || off.id === undefined) return null;
  const stored = timeOff.find((entry) => entry.id === off.id);
  if (stored) return stored;
  // No settings (their call failed): the chip's own; its hours are the day's, so a whole day
  // reads as one again.
  const timed = off.start !== null && off.start !== undefined && off.end !== null && off.end !== undefined;
  return { id: off.id, kind: off.kind, first: off.first, last: off.last || off.first, hours: off.whole ? 0 : off.hours, note: off.note ?? "",
    start: timed ? clock(off.start) : "", end: timed ? clock(off.end) : "" };
}

export function offTimes(start, end) {
  const from = String(start ?? "").trim();
  const to = String(end ?? "").trim();
  if (!from && !to) return null;
  if (!from || !to) throw new Error("Give both Starts and Ends");
  if (minutes(from) === null || minutes(to) === null || minutes(from) >= minutes(to)) throw new Error("Ends must be after Starts");
  return { start: from, end: to };
}

export function movedText(kind, day, start, end) {
  return `${offName(kind)} moved to ${whenText({ day, time: clock(start), end_time: clock(end) })}`;
}
