// The timesheet endpoints (paradigm/api/timesheet.py).
import { call } from "../notes/api.js";

export const timeApi = {
  // -> { monday, days, rows: [{ code, hours: [5], total }], totals, total, unbooked_hours,
  //      default_code, warnings, not_counted, pto, details: { code: [{ day, label, hub, kind, minutes }] } }
  week: (monday) => call(`/api/time/week?monday=${encodeURIComponent(monday)}`),
  // -> { settings, holidays: [{ id, name, rule, ok }], time_off: [...], upcoming: [{ day, name }] }
  settings: () => call("/api/time/settings"),
  setSettings: (values) => call("/api/time/settings", { payload: values }),
  addHoliday: (name, rule) => call("/api/time/holiday/add", { payload: { name, rule } }),
  updateHoliday: (id, name, rule) => call("/api/time/holiday/update", { payload: { id, name, rule } }),
  removeHoliday: (id) => call("/api/time/holiday/remove", { payload: { id } }),
  // times: { start, end } ("HH:MM") for a timed one (one day; the server works out its hours)
  addTimeOff: (kind, first, last, hours, note, times = null) => call("/api/time/off/add",
    { payload: { kind, first, last, hours, note, ...(times ? { start: times.start, end: times.end } : {}) } }),
  // An entry changed in place (its id kept) -> { off: {...} }; 404 when it's gone.
  updateTimeOff: (id, kind, first, last, hours, note, times = null) => call("/api/time/off/update",
    { payload: { id, kind, first, last, hours, note, ...(times ? { start: times.start, end: times.end } : {}) } }),
  // A timed one to another day or time -> { off: { id, kind, first, last, hours, note, start, end } }
  moveTimeOff: (id, day, start, end) => call("/api/time/off/move", { payload: { id, day, start, end } }),
  removeTimeOff: (id) => call("/api/time/off/remove", { payload: { id } }),
};
