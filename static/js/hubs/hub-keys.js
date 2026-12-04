// THE key table for the sections on a hub's page. The panel's key handling and any help
// listing both read it; nothing else binds keys there. Keys with Ctrl, Alt or Cmd held are
// left to the browser. On a dashboard Tab and Shift+Tab step through its cards, wrapping round,
// and never let the focus leave them (spec 091); in the note window's sections they move it on.
// hint: the words in a dashboard's key-hint bar; projectHint: in a project's (its bar follows
// Figma's). only: "project" marks the rows that work on a project's page only.
//
// A row with page: "person" works only on a person's page (the main window's dashboard of a
// person); a row with notOn: ["person"] works everywhere else. So the same key can mean one
// thing on a person and another elsewhere (z: snooze a task / fold; n: Start 1:1 notes / a
// project's new task). A person's a is the section's add button too, only on Tasks (+ Delegate)
// and To Raise (a topic) there (hub-panel.js, spec 088).
//
//   hubAction(event, page?)   the action a keydown means on that page ("pending" partway
//                             through gg), or null
//   keysFor(page)             the rows that work on a page
import { keyReader } from "../ui/key-sequence.js";

export const HUB_KEYS = [
  { keys: ["j", "ArrowDown"], action: "next", help: "next row", hint: "move", projectHint: "move", label: "j k" },
  { keys: ["k", "ArrowUp"], action: "previous", help: "previous row" },
  { keys: ["gg", "Home"], action: "first", help: "first row" },
  { keys: ["G", "End"], action: "last", help: "last row" },
  { keys: ["}"], action: "nextSection", help: "the next section's heading" },
  { keys: ["{"], action: "previousSection", help: "this section's heading, then the previous one's" },
  // A grouped task list's tabs (spec 065, 074): Late Tasks, Follow Up, Due This Week, Later, No Due
  // Date; a dashboard's tabbed card's (spec 078): Meetings, Questions, Decisions, … Both wrap round.
  { keys: ["<"], action: "previousTab", help: "the previous tab of the card or task list the cursor is in", label: "< >" },
  { keys: [">"], action: "nextTab", help: "the next tab of the card or task list the cursor is in" },
  // Every dashboard's cards, one stop each (a person's: Tasks, To Raise, then Backlinks · Notes ·
  // Together); past the last, the first, and back the other way (spec 091).
  { keys: ["Tab"], action: "nextColumn", help: "the next card; from the last, the first" },
  { keys: ["S-Tab"], action: "previousColumn", help: "the card before; from the first, the last" },
  // From the leftmost column (or with one column), h does nothing (spec 054).
  { keys: ["h", "ArrowLeft"], action: "previousLane", help: "the column on the left, the row nearest in height",
    hint: "columns", projectHint: "columns", label: "h l" },
  { keys: ["l", "ArrowRight"], action: "nextLane", help: "the column on the right, the row nearest in height" },
  { keys: ["Enter"], action: "open", help: "open the row's note (a task: its own page; a file: open it); on a heading, fold or unfold it", hint: "open" },
  { keys: ["o"], action: "openRow", page: "person", help: "person: open the row's task page or note (as Enter)" },
  { keys: ["z"], action: "fold", notOn: ["person"], help: "fold or unfold the section; on a task, open or close it in place (its notes and subtasks)",
    hint: "fold" },
  { keys: ["z"], action: "snooze", page: "person", help: "person: snooze the task to tomorrow (off Today's Up Next); on a heading, fold the card" },
  { keys: ["a"], action: "add", help: "the section's add button: new note, add person, new meeting...; on a person: + Delegate on Tasks, "
    + "a topic on To Raise", hint: "add" },
  { keys: ["m"], action: "menu", help: "the section's \"···\" menu (Files: Search linked files…, Link a folder…, Unlink a folder…)" },
  { keys: ["x", "Delete"], action: "remove", help: "take the row off (a person, a project from an area, a file); delete a task" },
  { keys: ["r"], action: "second", notOn: ["person"], help: "the row's other button: Role… on a person, Answer… on a question" },
  { keys: ["r"], action: "raised", page: "person", help: "person: mark the topic under the cursor raised; on another row, its other button (a hub's Role…)" },
  { keys: [" "], action: "toggle", help: "tick a task done, or reopen it", hint: "done", projectHint: "done" },
  { keys: ["n"], action: "newTask", notOn: ["person"], help: "on a project: a new task", only: "project", projectHint: "new task" },
  { keys: ["n"], action: "oneOnOne", page: "person", help: "person: Start 1:1 notes" },
  { keys: ["d"], action: "delegate", help: "Delegate… a task to someone, or take it back", projectHint: "delegate" },
  { keys: ["e"], action: "edit", help: "Edit… a task: its text, notes and due date; elsewhere on a project's page, its Outcome (in the note window)",
    hint: "edit", projectHint: "edit outcome" },
  { keys: ["gh"], action: "projectHistory", help: "on a project: its History (done tasks, earlier meetings, all decisions, answered questions)",
    only: "project" },
  { keys: ["Escape"], action: "editor", help: "back to the text" },
];

export function keysFor(page = null) {
  return HUB_KEYS.filter((entry) => (entry.page === undefined || entry.page === page) && !(entry.notOn ?? []).includes(page));
}

const readers = new Map();

export function hubAction(event, page = null) {
  if (!readers.has(page)) readers.set(page, keyReader(keysFor(page)));
  return readers.get(page)(event);
}
