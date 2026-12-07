// The Week's Worked On tab, its pure part (static/js/week/worked-model.js, spec 107): the
// columns, the rows' words, their groups and order, each thing once, and the cursor's moves.
import { firstCursor, keepCursor, moveCursor, rowAt, workedColumns } from "../../static/js/week/worked-model.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { DAYS, MONDAY, NOTES, opsLogs, sample } from "./worked-helpers.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const columns = (days = DAYS, more = {}) => workedColumns({ monday: MONDAY, today: MONDAY, days, ...sample(more) });
const show = (column) => column.groups.map((group) => `${group.title}: ${group.rows.map((row) => `${row.word} ${row.title}`).join(", ")}`).join(" | ");

test("worked: Mon–Fri always, Sat and Sun only with rows; heads as Mon 7 Dec, today tagged", () => {
  const list = columns();
  assertEqual(list.map((column) => column.day).join(), "2026-12-07,2026-12-08,2026-12-09,2026-12-10,2026-12-11,2026-12-12",
    "Saturday has a done task; Sunday has nothing");
  assertEqual(list.map((column) => column.head).join(), "Mon 7 Dec,Tue 8 Dec,Wed 9 Dec,Thu 10 Dec,Fri 11 Dec,Sat 12 Dec");
  assertEqual(list.map((column) => column.today).join(), "true,false,false,false,false,false");
  const empty = columns([]);
  assertEqual(empty.length, 6, "no edits: the weekdays, and Saturday's done task");
  assertEqual(workedColumns({ monday: "2026-11-30", today: MONDAY, days: [], ...sample() }).map((column) => column.rows.length).join(),
    "0,0,0,0,0", "a week with nothing: its five weekdays, empty");
});

test("worked: a day's rows under their hub, by title; Done over Notes, Met and Decided over Edited", () => {
  const [monday] = columns();
  assertEqual(show(monday), "Billing: Notes Plan rollout, Edited Spec, Met Standup, Decided Use Postgres, Done Write docs"
    + " | Meetings: Met One on one");
  assertEqual(monday.rows.map((row) => row.tone).join(), "task,neutral,meeting,decision,success,meeting");
  assertTrue(!monday.rows.some((row) => row.title === "On a trashed note"), "a task on a trashed note is left out");
  assertEqual(monday.rows.filter((row) => row.title === "Write docs").length, 1, "edited and done: once, as Done");
});

test("worked: groups in order (projects, areas, Resources, Inbox, People); answered once; archived muted", () => {
  const wednesday = columns()[2];
  assertEqual(show(wednesday), "Old Work: Edited Old notes | Platform: Answered Who owns it? | Resources: Edited Style guide"
    + " | Inbox: Edited Scratch | People: Edited Ana Kim");
  assertEqual(wednesday.rows.filter((row) => row.archived).map((row) => row.title).join(), "Old notes");
  assertEqual(columns()[1].rows.length, 0, "a cancelled meeting isn't Met");
});

test("worked: each row's target: a task's page, a note, a meeting, a record", () => {
  const [monday] = columns();
  const target = (title) => monday.rows.find((row) => row.title === title).target;
  assertEqual(JSON.stringify(target("Write docs")), '{"type":"task","id":1}');
  assertEqual(JSON.stringify(target("Spec")), '{"type":"note","id":20}');
  assertEqual(JSON.stringify(target("Standup")), '{"type":"meeting","id":21}');
  assertEqual(JSON.stringify(target("Use Postgres")), '{"type":"record","id":23}');
});

test("worked: a trashed note leaves; back in the tree, it is back", () => {
  const gone = workedColumns({ monday: MONDAY, today: MONDAY, days: DAYS, ...sample(),
    tree: new NoteTree(NOTES.filter((note) => note.id !== 20)) });
  assertTrue(!gone[0].rows.some((row) => row.title === "Spec"), "trashed: gone");
  assertTrue(!gone[0].rows.some((row) => row.title === "Write docs"), "its task too");
  assertTrue(columns()[0].rows.some((row) => row.title === "Spec"), "restored: back");
});

test("worked: j k move in a day, h l to the nearest day with rows; the first cursor is today's", () => {
  const list = columns();
  let cursor = firstCursor(list, MONDAY);
  assertEqual(JSON.stringify(cursor), '{"day":"2026-12-07","index":0}');
  cursor = moveCursor(list, cursor, "up");
  assertEqual(cursor.index, 0, "k at the top stays");
  for (let i = 0; i < 9; i += 1) cursor = moveCursor(list, cursor, "down");
  assertEqual(cursor.index, 5, "j at the foot stays");
  cursor = moveCursor(list, cursor, "right");
  assertEqual(JSON.stringify(cursor), '{"day":"2026-12-09","index":4}', "l skips the empty Tuesday; the nearest row");
  cursor = moveCursor(list, cursor, "right");
  assertEqual(JSON.stringify(cursor), '{"day":"2026-12-12","index":0}', "on to Saturday");
  cursor = moveCursor(list, cursor, "right");
  assertEqual(cursor.day, "2026-12-12", "l on the last day stays");
  cursor = moveCursor(list, moveCursor(list, cursor, "left"), "left");
  assertEqual(cursor.day, "2026-12-07");
  assertEqual(rowAt(list, { day: "2026-12-07", index: 4 }).title, "Write docs");
  assertEqual(firstCursor([{ day: MONDAY, rows: [] }], MONDAY), null, "nothing anywhere: no cursor");
  assertEqual(JSON.stringify(firstCursor(list, "2026-12-08")), '{"day":"2026-12-07","index":0}', "today empty: the first row");
});

test("worked: titles sort by number, so Ops log 2 comes before Ops log 10", () => {
  const logs = opsLogs(12);
  const [monday] = workedColumns({ monday: MONDAY, today: MONDAY, days: [{ day: MONDAY, notes: logs.map((each) => each.id), tasks: [] }],
    ...sample({ notes: [...NOTES, ...logs] }) });
  assertEqual(monday.rows.filter((row) => row.title.startsWith("Ops log ")).map((row) => row.title.replace("Ops log ", "")).join(), "1,2,3,4,5,6,7,8,9,10,11,12");
});

test("worked: a redraw keeps the cursor on its row's key; a gone row keeps the place", () => {
  const columns = [{ day: "2026-12-07", rows: [{ key: "edited:1" }, { key: "done:task:3" }] }];
  const grown = [{ day: "2026-12-07", rows: [{ key: "edited:9" }, { key: "edited:1" }, { key: "done:task:3" }] }];
  const cursor = { day: "2026-12-07", index: 1 };
  assertEqual(rowAt(columns, cursor).key, "done:task:3", "the row under the cursor");
  assertEqual(keepCursor(grown, cursor, "done:task:3").index, 2, "a row added above: the cursor follows its row");
  assertEqual(keepCursor(grown, cursor, "done:task:99").index, 1, "its row gone: the same place");
  assertEqual(keepCursor([{ day: "2026-12-07", rows: [] }], cursor, "done:task:3"), null, "nothing left: no cursor");
  assertEqual(keepCursor(grown, null, undefined), null, "no cursor before: none");
});
