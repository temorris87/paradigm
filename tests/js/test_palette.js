// The palette: Recent and Pages, notes as you type, commands after ":" with their keys; the
// main window's keys; the recent list.
import { NOTE_COMMANDS } from "../../static/js/notes/commands.js";
import { HUB_KEYS } from "../../static/js/hubs/hub-keys.js";
import { MAIN_KEYS, mainAction } from "../../static/js/layout/main-keys.js";
import { PAGES, commandContext, commandKeys, findCommand, keepsText, paletteGroups, parseCommand, searchable,
  textItems } from "../../static/js/palette/palette-model.js";
import { screenNoteId } from "../../static/js/notes/screen-note.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { MAX_RECENT, recentIds, rememberOpened } from "../../static/js/palette/recent.js";
import { keyReader, resetSequences } from "../../static/js/ui/key-sequence.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const NOTES = [{ id: 1, title: "Event bus migration", detail: "Projects" }, { id: 2, title: "Logging conventions", detail: "Resources" },
  { id: 3, title: "Priya Shah", detail: "People" }];
const KEYS = commandKeys([MAIN_KEYS, HUB_KEYS]);
const groups = (query, more = {}) => paletteGroups({ query, recent: [NOTES[0]], notes: NOTES, commands: NOTE_COMMANDS, keys: KEYS, ...more });
const show = (list) => list.map((group) => `${group.label}: ${group.items.map((item) => item.title).join(", ")}`).join(" | ");

test("palette: with nothing typed, Recent then the Pages with their keys", () => {
  assertEqual(show(groups("")), "Recent: Event bus migration | Pages: Today, Week, Timesheet, On Call, Worked On, Meetings, People, Templates, Inbox, Projects, Areas, Resources, Archive, Trash");
  assertEqual(groups("")[1].items.map((item) => item.hint).join(), "gt,gw,,,,,,,,,,,,", "a page shows its key; no :command names on screen");
});

test("palette: words find notes, then pages", () => {
  assertEqual(show(groups("peo")), "Notes: Priya Shah | Pages: People");
});

test("palette: a colon lists commands with their usage and key, then notes", () => {
  assertEqual(show(groups(":log")), "Notes: Logging conventions", "no Log Status… (spec 086)");
  const list = groups(":trash");
  assertEqual(list[0].items[0].hint, ":trash[!]");
  const run = groups(":trash! now")[0].items[0];
  assertEqual([run.command, run.bang, run.arg].join(), "trash,true,now");
  for (const gone of ["log", "plan", "phase"]) assertTrue(!NOTE_COMMANDS.some((command) => command.name === gone), `no :${gone}`);
  assertTrue(NOTE_COMMANDS.every((command) => command.label), "every command has a label");
  assertTrue(!groups(":")[0].items.some((item) => item.command === "template"), "the main window leaves out note-only commands");
  assertTrue(groups(":", { window: "note" })[0].items.some((item) => item.command === "template"));
  assertEqual(PAGES.length, 14);
  const calendar = groups(":calendar")[0].items[0];
  assertEqual([calendar.title, calendar.hint].join(), "Week,:cal[endar] gw", "a command shows its key");
});

test("palette: the command a name means is listed first, so Enter runs it", () => {
  const time = groups(":time")[0].items;
  assertEqual(time[0].command, "time", ":time opens the Timesheet, not :timecode with no code");
  assertTrue(time.some((item) => item.command === "timecode"), ":timecode is still listed");
  assertEqual(groups(":timecode AC-1")[0].items[0].command, "timecode");
  assertEqual(groups(":timecode AC-1")[0].items[0].arg, "AC-1");
});

test("palette: commands parse and abbreviate as in Vim", () => {
  assertEqual(JSON.stringify(parseCommand(":task! Call Jo")), JSON.stringify({ name: "task", bang: true, arg: "Call Jo" }));
  assertEqual(findCommand(NOTE_COMMANDS, "cal").name, "calendar");
  assertEqual(findCommand(NOTE_COMMANDS, "ta"), null, ":ta is too short for :task");
});

test("palette: the recent list, newest first, at most 8", () => {
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  for (let id = 1; id <= 10; id += 1) rememberOpened(id, storage);
  rememberOpened(5, storage);
  assertEqual(recentIds(storage).join(), "5,10,9,8,7,6,4,3");
  assertEqual(recentIds(storage).length, MAX_RECENT);
});

test("main keys: : and gt gw outside text boxes, no g p (spec 086); a page-wide key clears a list's waiting g", () => {
  const key = (k, target = document.body) => mainAction({ key: k, target, ctrlKey: false, altKey: false, metaKey: false });
  assertEqual(key(":"), "palette");
  assertEqual([key("g"), key("t")].join(), "pending,today");
  assertEqual([key("g"), key("w")].join(), "pending,week");
  assertEqual([key("g"), key("p") ?? "none"].join(), "pending,none", "g p is gone");
  const editor = document.createElement("pd-editor");
  assertEqual(key("g", editor), null, "the editor's own gp (put) is left alone");
  const input = document.createElement("input");
  assertEqual(key(":", input), null, "typing in a box stays typing");
  const read = keyReader([{ keys: ["gg"], action: "first" }, { keys: ["j"], action: "next" }]);
  const list = (k) => read({ key: k, ctrlKey: false, altKey: false, metaKey: false });
  assertEqual(list("g"), "pending");
  resetSequences();
  assertEqual(list("j"), "next", "after gt ran, the list's g is forgotten");
});

test("note window: the save state on its bar says the worst that is true", async () => {
  const { saveStateOf } = await import("../../static/js/notes/save-state.js");
  const key = (state) => saveStateOf(state).text;
  assertEqual([key({}), key({ dirty: true }), key({ dirty: true, saving: true }), key({ dirty: true, failed: true }),
    key({ dirty: true, offline: true }), key({ offline: true }), key({ conflict: true })].join(" | "),
    "Saved | Unsaved | Saving… | Not saved | Offline · kept here | Offline | Changed elsewhere");
});

test("palette: the \"on\" label names the note on screen, none on a page with no note", () => {
  const tree = new NoteTree([{ id: 2, parent_id: null, title: "Acme", kind: "project" }, { id: 7, parent_id: 2, title: "Kickoff" }]);
  const label = (shown, query = ":tr") => {
    const app = { role: "main", currentId: 2, tree, views: { shown, pages: { live: { state: { id: 7 } } } } };
    const id = screenNoteId(app);
    return commandContext(query, id === null ? null : tree.get(id));
  };
  assertEqual(label(null), "on Acme", "a bare dashboard: its hub");
  assertEqual(label("home"), "", "Today: no hidden hub named");
  assertEqual(label("task"), "");
  assertEqual(label("live"), "on Kickoff", "Live: the Live Note");
  assertEqual(label(null, "acme"), "", "no command typed: no label");
});

test("palette: a note chosen from Go to… gets the focus once it is open, not the Go to… button", async () => {
  const { openPalette } = await import("../../static/js/palette/palette.js");
  const tree = new NoteTree([{ id: 1, parent_id: null, title: "Acme" }, { id: 2, parent_id: null, title: "Northwind kickoff" }]);
  const button = document.createElement("button");
  const editor = document.createElement("textarea");
  document.body.append(button, editor);
  let release;
  const loading = new Promise((resolve) => { release = resolve; });
  const app = { role: "note", currentId: 1, tree, meetings: null, views: { shown: null },
    focusNote: () => editor.focus(), guard: (promise) => promise,
    open: async () => { await loading; return true; } };
  try {
    button.focus();
    const closed = openPalette(app, "northwind");
    const box = document.querySelector(".palette__box");
    box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await closed;
    release();
    for (let tick = 0; tick < 5; tick += 1) await Promise.resolve();
    assertTrue(document.activeElement === editor, "the opened note's editor has the focus");
  } finally {
    button.remove();
    editor.remove();
    document.querySelector(".palette")?.remove();
  }
});

test("palette: Escape after the magnifying glass puts the focus on the note or page, not the button", async () => {
  const { openPalette } = await import("../../static/js/palette/palette.js");
  const tree = new NoteTree([{ id: 1, parent_id: null, title: "Acme" }]);
  const bar = document.createElement("header");
  bar.className = "topbar";
  const button = document.createElement("button");
  bar.append(button);
  const editor = document.createElement("textarea");
  document.body.append(bar, editor);
  const list = document.createElement("ul");
  list.tabIndex = 0;
  document.body.append(list);
  const escape = async (role, from = button) => {
    const app = { role, currentId: 1, tree, meetings: null, views: { shown: null },
      focusNote: () => editor.focus(), guard: (promise) => promise, open: async () => true };
    from.focus();
    const closed = openPalette(app);
    document.querySelector(".palette__box")
      .dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await closed;
    return document.activeElement;
  };
  try {
    assertTrue(await escape("note") === editor, "note window: the editor has the focus");
    assertTrue(await escape("main") === editor, "main window: the page has it, not the button");
    assertTrue(await escape("main", list) === list, "opened by : on a page, the focus goes back there");
  } finally {
    bar.remove();
    editor.remove();
    list.remove();
    document.querySelector(".palette")?.remove();
  }
});

// Spec 103: the Text group, from /api/search hits.
const HITS = [
  { kind: "task", id: 3, note_id: 1, field: "notes", line: 2, text: "check fiscal_period first", marks: [[6, 12]], archived: false },
  { kind: "note", id: 2, note_id: 2, field: "body", line: 40, text: "the fiscal year", marks: [[4, 10]], archived: true },
  { kind: "note", id: 99, note_id: 99, field: "body", line: 0, text: "gone", marks: [], archived: false },
];
const DESCRIBE = (hit) => (hit.id === 99 ? null : { title: `T${hit.id}`, detail: hit.kind === "task" ? "Task · Acme" : "Resources" });

test("palette: Text hits come after Notes, before Pages; a hit gone here is left out", () => {
  const items = textItems(HITS, DESCRIBE);
  assertEqual(items.map((item) => item.key).join(), "text:task:3:notes:2,text:note:2:body:40");
  assertEqual(JSON.stringify(items[1].at), JSON.stringify({ field: "body", line: 40 }), "a note's hit opens at its line");
  assertEqual(items[0].at, null, "a task's hit opens its page");
  assertTrue(items[1].archived && !items[0].archived);
  const list = groups("peo fiscal", { text: { items, more: 12 } });
  assertEqual(list.map((group) => group.label).join(), "Text");
  const both = groups("peo", { text: { items, more: 12 } });
  assertEqual(both.map((group) => group.label).join(), "Notes,Text,Pages");
  assertEqual(both[1].more, 12, "the group knows how many more there are");
  assertEqual(groups("peo").map((group) => group.label).join(), "Notes,Pages", "no Text before an answer");
  assertTrue(!groups(":log", { text: { items, more: 0 } }).some((group) => group.label === "Text"), "a command has no Text group");
});

test("palette: only a word of 3 or more is searched; an older answer stays only for a prefix", () => {
  assertEqual([searchable("ab"), searchable("ab cd"), searchable("ab cde"), searchable(":find"), searchable("  ")].join(),
    "false,false,true,false,false");
  assertEqual([keepsText("fisc", "fiscal"), keepsText("fiscal", "fisc"), keepsText("roll", "rollback old"),
    keepsText(null, "abc"), keepsText("Fisc", "fiscal")].join(), "true,false,true,false,true");
});

const settle = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

function searchApp(search, more = {}) {
  const tree = new NoteTree([{ id: 1, parent_id: null, title: "Acme", kind: "project" },
    { id: 2, parent_id: 1, title: "Finance mapping" }]);
  const calls = [];
  const said = [];
  const opened = [];
  const app = { role: "main", currentId: 1, tree, meetings: null, views: { shown: null },
    tasks: new Map([[3, { id: 3, title: "Check the close", note_id: 2 }]]),
    api: { search: (q) => { calls.push(q); return search(q); } },
    say: (text, options) => said.push([text, Boolean(options?.error)]),
    focusNote: () => {}, guard: (promise) => promise, open: async () => true,
    openInNoteWindow: (id, at, options) => opened.push(["window", id, JSON.stringify(at), options?.live]),
    showTask: (id) => opened.push(["task", id]),
    ...more };
  return { app, calls, said, opened };
}

const typeInto = (text) => {
  const box = document.querySelector(".palette__box");
  box.value = text;
  box.dispatchEvent(new Event("input"));
};
const pressKey = (key, shiftKey = false) => document.querySelector(".palette__box")
  .dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));
const labels = () => [...document.querySelectorAll(".palette__group")].map((node) => node.textContent).join();

test("palette: the Text group is fetched once typing stops, opens at the line, says how many more", async () => {
  const { openPalette, SEARCH_DELAY } = await import("../../static/js/palette/palette.js");
  const { app, calls, opened } = searchApp(async () => ({ hits: HITS.slice(0, 2).reverse(), more: 4 }));
  try {
    const closed = openPalette(app);
    typeInto("f");
    typeInto("fi");
    typeInto("fiscal");
    assertEqual(calls.length, 0, "nothing asked while typing");
    await settle(SEARCH_DELAY + 60);
    assertEqual(calls.join(), "fiscal", "one request, for the last query");
    assertTrue(labels().includes("Text"), labels());
    assertEqual(document.querySelector(".palette__more").textContent, "and 4 more");
    const row = document.querySelector(".palette__row--text");
    assertEqual(row.querySelector("mark").textContent, "fiscal");
    assertTrue(row.classList.contains("palette__row--archived"), "an archived hit is muted");
    assertEqual(row.querySelector(".picker__detail").textContent, "Projects › Acme");
    assertTrue(document.querySelector(".palette__keys").textContent.includes("open at the line"), "the foot says Enter opens at the line");
    pressKey("Enter");
    await closed;
    await settle(0);
    assertEqual(JSON.stringify(opened[0]), JSON.stringify(["window", 2, JSON.stringify({ field: "body", line: 40 }), false]),
      "the note window at line 40, the main window staying put");
  } finally {
    document.querySelector(".palette")?.remove();
  }
});

test("palette: a task's notes hit opens the task's page; ab asks nothing", async () => {
  const { openPalette, SEARCH_DELAY } = await import("../../static/js/palette/palette.js");
  const { app, calls, opened } = searchApp(async () => ({ hits: [HITS[0]], more: 0 }));
  try {
    const closed = openPalette(app, "ab");
    await settle(SEARCH_DELAY + 40);
    assertEqual(calls.length, 0, "ab alone sends no request");
    assertTrue(!labels().includes("Text"));
    typeInto("fiscal");
    await settle(SEARCH_DELAY + 40);
    const row = document.querySelector(".palette__row--text");
    assertEqual(row.querySelector(".picker__detail").textContent, "Task · Acme");
    pressKey("Enter");
    await closed;
    await settle(0);
    assertEqual(JSON.stringify(opened[0]), JSON.stringify(["task", 3]));
  } finally {
    document.querySelector(".palette")?.remove();
  }
});

test("palette: an older query's answer is dropped; a failure says so and the titles still show", async () => {
  const { openPalette, SEARCH_DELAY } = await import("../../static/js/palette/palette.js");
  const answers = new Map();
  const { app, said } = searchApp((q) => new Promise((resolve, reject) => answers.set(q, { resolve, reject })));
  try {
    const closed = openPalette(app);
    typeInto("fiscal");
    await settle(SEARCH_DELAY + 40);
    typeInto("rollback");
    answers.get("fiscal").resolve({ hits: [HITS[1]], more: 0 });
    await settle(0);
    assertTrue(!labels().includes("Text"), "the old query's hits never show");
    await settle(SEARCH_DELAY + 40);
    typeInto("fin");
    await settle(SEARCH_DELAY + 40);
    answers.get("rollback").resolve({ hits: [HITS[1]], more: 0 });
    answers.get("fin").reject(new Error("HTTP 500"));
    await settle(0);
    assertEqual(labels(), "Notes", "no Text group after a failure; Notes still drawn");
    assertEqual(JSON.stringify(said.at(-1)), JSON.stringify(["E: search failed: HTTP 500", true]));
    pressKey("Escape");
    await closed;
  } finally {
    document.querySelector(".palette")?.remove();
  }
});

test("palette: a Tasks group after Notes lists tasks, done ones and subtasks too (spec 104)", async () => {
  const { taskItems, matchTasks } = await import("../../static/js/notes/task-items.js");
  const { Tasks } = await import("../../static/js/tasks/tasks-model.js");
  const tree = new NoteTree([{ id: 1, parent_id: null, title: "Acme", kind: "project" }, { id: 2, parent_id: 1, title: "Finance" },
    { id: 3, parent_id: null, title: "Northwind", kind: "project" }]);
  const task = (id, title, more = {}) => ({ id, note_id: 1, parent_id: null, title, done: false, done_day: "", position: id, ...more });
  const tasks = new Tasks([
    task(10, "Move the finance reports", { done: true, done_day: "2026-12-07" }),
    task(11, "Check the numbers", { note_id: 2 }),
    task(12, "Ask about finance", { parent_id: 11, note_id: 2 }),
    task(13, "Finance sign-off", { note_id: 3 }),
    task(14, "Old finance task", { done: true, done_day: "2026-11-02" }),
    task(15, "Trashed finance", { note_id: 99 }),
  ]);
  const items = taskItems(tree, tasks, "2026-12-07");
  const listed = paletteGroups({ query: "finance", notes: [], tasks: items, commands: NOTE_COMMANDS, keys: KEYS });
  assertEqual(listed.map((group) => group.label).join(), "Tasks");
  const rows = listed[0].items;
  assertEqual(rows.map((item) => item.title).join(" | "),
    "Finance sign-off | Ask about finance | Move the finance reports | Old finance task | Check the numbers",
    "title matches first, open before done, newest first; the crumb's words match too");
  assertEqual(rows.find((item) => item.id === 10).detail, "Projects › Acme · Done Mon 7 Dec");
  assertEqual(rows.find((item) => item.id === 12).detail, "subtask of Check the numbers · Projects › Acme › Finance");
  assertEqual(rows[0].kind, "task");
  assertEqual(rows[0].key, "task:13");
  assertTrue(!rows.some((item) => item.id === 15), "a task on a note not in the tree is not listed");
  assertEqual(show(paletteGroups({ query: "", recent: [], notes: [], tasks: items, keys: KEYS })).includes("Tasks"), false,
    "nothing typed: no Tasks group");
  const both = paletteGroups({ query: "acme", notes: [{ id: 1, title: "Acme", detail: "Projects" }], tasks: items, keys: KEYS });
  assertEqual(both.map((group) => group.label).join(), "Notes,Tasks", "Notes, then Tasks");
  // All four together, in the order the spec gives: Notes, Tasks, Text, Pages.
  const weekTask = { id: 20, title: "Plan the week", crumb: "", detail: "", done: false, doneDay: "" };
  const all = paletteGroups({ query: "week", notes: [{ id: 1, title: "Week notes", detail: "Inbox" }], tasks: [weekTask],
    keys: KEYS, text: { items: textItems(HITS, DESCRIBE), more: 0 } });
  assertEqual(all.map((group) => group.label).join(), "Notes,Tasks,Text,Pages", "Notes, Tasks, Text, then Pages");
  const many = Array.from({ length: 30 }, (_, index) => ({ id: index, title: `Task ${index}`, crumb: "", detail: "", done: false, doneDay: "" }));
  assertEqual(matchTasks(many, "task").length, 20, "at most 20");
});
