// A sample week for the Worked On tab's tests (spec 107): made-up hubs, notes, tasks, meetings
// and records, and /api/worked's answer for the week of Mon 7 Dec 2026.
import { Meetings } from "../../static/js/meetings/meetings-model.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { Records } from "../../static/js/records/records-model.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";

export const TODAY = new Date(2026, 11, 7, 10); // Mon 7 Dec 2026
export const MONDAY = "2026-12-07";

const T = "2026-11-01T12:00:00.000Z";
const note = (id, parent_id, title, kind = null, extra = {}) => ({ id, parent_id, title, kind, updated_at: T, ...extra });

export const NOTES = [
  note(10, null, "Billing", "project"),
  note(11, null, "Platform", "area"),
  note(12, null, "Old Work", "project", { archived_at: T }),
  note(13, null, "Style guide", "resource"),
  note(14, null, "Scratch"),
  note(15, null, "Ana Kim", "person"),
  note(20, 10, "Spec"),
  note(21, 10, "2026-12-07 Standup", "meeting"),
  note(22, 11, "2026-12-08 Retro", "meeting"),
  note(23, 10, "Use Postgres", "decision"),
  note(24, 11, "Who owns it?", "question"),
  note(25, 12, "Old notes"),
  note(26, 15, "2026-12-07 One on one", "meeting"),
];

const task = (id, note_id, title, extra = {}) => ({ id, note_id, parent_id: null, title, notes: "", due: "", delegate_id: null,
  follow_up: "", done: false, done_day: "", position: id, ...extra });

export const TASKS = [
  task(1, 20, "Write docs", { done: true, done_day: "2026-12-07" }),
  task(2, 10, "Plan rollout"),
  task(3, 99, "On a trashed note"),
  task(4, 11, "Weekend fix", { done: true, done_day: "2026-12-12" }),
];

export const MEETINGS = [
  { id: 21, day: "2026-12-07", time: "09:00", attendees: [], cancelled: false },
  { id: 22, day: "2026-12-08", time: "09:00", attendees: [], cancelled: true },
  { id: 26, day: "2026-12-07", time: "15:00", attendees: [15], cancelled: false },
];

export const RECORDS = [
  { id: 23, kind: "decision", day: "2026-12-07", people: [], answered: "" },
  { id: 24, kind: "question", day: "2026-12-01", people: [], answered: "2026-12-09" },
];

export const DAYS = [
  { day: "2026-12-07", notes: [20, 21, 23, 99], tasks: [1, 2, 3] },
  { day: "2026-12-09", notes: [13, 14, 15, 24, 25], tasks: [] },
];

/** What the app holds, as the page and the model read it. */
export function sample({ notes = NOTES, tasks = TASKS } = {}) {
  return { tree: new NoteTree(notes), tasks: new Tasks(tasks), meetings: new Meetings(MEETINGS), records: new Records(RECORDS) };
}

/** `count` notes "Ops log 1".."Ops log N" under Billing, for a long column. */
export function opsLogs(count) {
  return Array.from({ length: count }, (_, i) => note(100 + i, 10, `Ops log ${i + 1}`));
}
