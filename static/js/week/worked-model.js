// The Week's Worked On tab (spec 107): what was done, edited, met, decided and answered on each
// day of a week, a column per day. /api/worked gives the days notes and tasks were edited on;
// the rest comes from what the app already holds (tasks' done_day, meetings, records). Pure.
//
//   workedColumns({ monday, today, tree, tasks, meetings, records, days })
//     monday   the week's Monday, "YYYY-MM-DD"; today "YYYY-MM-DD"
//     days     /api/worked's days: [{ day, notes: [id], tasks: [id] }]
//   -> [{ day, head: "Mon 7 Dec", today, groups: [{ key, title, rows }], rows }]
//      Mon–Fri always, Sat and Sun only with rows; rows: the column's rows in group order;
//      row: { kind, word, tone, title, archived, target: { type, id }, key }
//      kind: done | notes | edited | met | decided | answered;
//      target.type: "task" (its page), "note" (the note window), "meeting" | "record" (opened
//      as the Week opens them)
//   moveCursor(columns, cursor, action)   j k h l: the cursor { day, index } after it (null:
//      no rows anywhere); h l go to the nearest day that way with rows, the nearest row there
//   firstCursor(columns, today)           today's first row, else the first row of the week
//   rowAt(columns, cursor)                the row a cursor is on, or null
//   WORKED_KINDS                          each kind's word and chip tone
import { addDays, dateOf, localDay } from "../meetings/meeting-days.js";
import { shortTitle } from "../meetings/meetings-model.js";
import { hubOf, isArchived, isMeeting, meetingOf, topNoteOf } from "../notes/hub-groups.js";
import { titleKey } from "../notes/titles.js";
import { dayText } from "../ui/dates.js";

export const WORKED_KINDS = {
  done: { word: "Done", tone: "success" },
  notes: { word: "Notes", tone: "task" },
  edited: { word: "Edited", tone: "neutral" },
  met: { word: "Met", tone: "meeting" },
  decided: { word: "Decided", tone: "decision" },
  answered: { word: "Answered", tone: "question" },
};

// The groups' order: hubs (projects, then areas, each by title), then the groups of notes with
// no hub of their own.
const RANK = { project: 0, area: 1, resource: 2, inbox: 3, people: 4, meetings: 5 };
const OTHER_TITLES = { resource: "Resources", inbox: "Inbox", people: "People", meetings: "Meetings" };

export function workedColumns({ monday, today, tree, tasks, meetings, records, days = [] }) {
  const byDay = new Map(days.map((entry) => [entry.day, entry]));
  const columns = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const day = localDay(addDays(dateOf(monday), offset));
    const groups = groupRows(tree, dayRows({ day, tree, tasks, meetings, records, worked: byDay.get(day) }));
    const weekend = offset >= 5;
    if (weekend && !groups.length) continue;
    columns.push({ day, head: dayText(day, { today }), today: day === today, groups, rows: groups.flatMap((group) => group.rows) });
  }
  return columns;
}

/** A day's rows, each thing once: Done over Notes; Met, Decided, Answered over Edited. */
function dayRows({ day, tree, tasks, meetings, records, worked }) {
  const rows = [];
  const seenTasks = new Set();
  const seenNotes = new Set();
  const liveTask = (task) => task && tree.has(task.note_id);
  for (const task of tasks.all()) {
    if (!liveTask(task) || !task.done || task.done_day !== day) continue;
    seenTasks.add(task.id);
    rows.push(taskRow("done", task, tree));
  }
  for (const id of worked?.tasks ?? []) {
    const task = tasks.get(id);
    if (!liveTask(task) || seenTasks.has(id)) continue;
    seenTasks.add(id);
    rows.push(taskRow("notes", task, tree));
  }
  const noteRow = (kind, id, type, title = tree.get(id).title) => {
    seenNotes.add(id);
    rows.push({ kind, ...WORKED_KINDS[kind], title, archived: isArchived(tree, id), noteId: id, target: { type, id }, key: `${kind}:${id}` });
  };
  for (const meeting of meetings.byId.values()) {
    if (meeting.day !== day || meeting.cancelled || !isMeeting(tree, meeting.id) || seenNotes.has(meeting.id)) continue;
    noteRow("met", meeting.id, "meeting", shortTitle(tree.get(meeting.id), meeting));
  }
  for (const record of records.all()) {
    if (!tree.has(record.id) || seenNotes.has(record.id)) continue;
    const kind = tree.get(record.id).kind;
    if (kind === "decision" && record.day === day) noteRow("decided", record.id, "record");
    else if (kind === "question" && record.answered === day) noteRow("answered", record.id, "record");
  }
  for (const id of worked?.notes ?? []) {
    if (tree.has(id) && !seenNotes.has(id)) noteRow("edited", id, "note");
  }
  return rows;
}

function taskRow(kind, task, tree) {
  return { kind, ...WORKED_KINDS[kind], title: task.title, archived: isArchived(tree, task.note_id), noteId: task.note_id,
    target: { type: "task", id: task.id }, key: `${kind}:task:${task.id}` };
}

/** Rows under their hub's title (or the group of notes with none), groups in RANK order. */
function groupRows(tree, rows) {
  const groups = new Map();
  for (const row of rows) {
    const { key, title, rank } = groupOf(tree, row.noteId);
    if (!groups.has(key)) groups.set(key, { key, title, rank, rows: [] });
    groups.get(key).rows.push(row);
  }
  // Numeric, so "Ops log 2" comes before "Ops log 10".
  const byTitle = (a, b) => titleKey(a.title).localeCompare(titleKey(b.title), undefined, { numeric: true });
  return [...groups.values()]
    .sort((a, b) => a.rank - b.rank || byTitle(a, b) || a.key.localeCompare(b.key))
    .map(({ key, title, rows: list }) => ({ key, title, rows: list.sort((a, b) => byTitle(a, b) || a.key.localeCompare(b.key)) }));
}

function groupOf(tree, noteId) {
  const hub = hubOf(tree, noteId);
  if (hub) return { key: `hub:${hub.id}`, title: hub.title, rank: RANK[hub.kind] };
  const other = isMeeting(tree, noteId) || meetingOf(tree, noteId) ? "meetings" : otherKind(topNoteOf(tree, noteId));
  return { key: other, title: OTHER_TITLES[other], rank: RANK[other] };
}

function otherKind(top) {
  if (top?.kind === "person") return "people";
  if (top?.kind === "resource") return "resource";
  return "inbox";
}

export function firstCursor(columns, today) {
  const column = columns.find((each) => each.day === today && each.rows.length) ?? columns.find((each) => each.rows.length);
  return column ? { day: column.day, index: 0 } : null;
}

export function moveCursor(columns, cursor, action) {
  const at = columns.findIndex((column) => column.day === cursor?.day && column.rows.length);
  if (at < 0) return firstCursor(columns, null);
  const index = Math.min(cursor.index, columns[at].rows.length - 1);
  if (action === "down") return { day: cursor.day, index: Math.min(index + 1, columns[at].rows.length - 1) };
  if (action === "up") return { day: cursor.day, index: Math.max(index - 1, 0) };
  const step = action === "right" ? 1 : action === "left" ? -1 : 0;
  if (!step) return { day: cursor.day, index };
  for (let next = at + step; next >= 0 && next < columns.length; next += step) {
    const rows = columns[next].rows;
    if (rows.length) return { day: columns[next].day, index: Math.min(index, rows.length - 1) };
  }
  return { day: cursor.day, index };
}

/** The row a cursor is on, or null. */
/**
 * The cursor after a redraw: on the row with the same key in the same day when it is still
 * there, so a row added above does not move the cursor onto another item; else where it was.
 */
export function keepCursor(columns, cursor, key) {
  const column = columns.find((each) => each.day === cursor?.day);
  const index = key === undefined || !column ? -1 : column.rows.findIndex((row) => row.key === key);
  if (index >= 0) return { day: cursor.day, index };
  return rowAt(columns, cursor) ? cursor : null;
}

export function rowAt(columns, cursor) {
  return columns.find((column) => column.day === cursor?.day)?.rows[cursor.index] ?? null;
}
