// The note window's \ menu (050): its lines per kind of note and cursor place
// (notes/leader-menu.js), its keys (ui-keys.js "leader", leader-menu-view.js), <pd-editor>'s
// "leader" event with and without a host taking it, and the note window's wiring
// (capture-actions.js).
import "../../static/js/editor/pd-editor.js";
import { LEADER_GROUPS, leaderMenu, lineForKey, menuLines } from "../../static/js/notes/leader-menu.js";
import { openedLeaderMenu, openLeaderMenu } from "../../static/js/notes/leader-menu-view.js";
import { NOTE_COMMANDS } from "../../static/js/notes/commands.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { UI_KEYS, uiAction } from "../../static/js/ui/ui-keys.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const T = "2026-11-01T12:00:00.000Z";
const tree = new NoteTree([
  { id: 1, parent_id: null, title: "Team", kind: "area", updated_at: T },
  { id: 2, parent_id: 1, title: "1:1 Ada", kind: "meeting", updated_at: T },
  { id: 3, parent_id: null, title: "Northwind launch", kind: "project", updated_at: T },
  { id: 4, parent_id: 3, title: "Use the new API", kind: "decision", updated_at: T },
  { id: 5, parent_id: null, title: "Loose ends", kind: null, updated_at: T },
  { id: 6, parent_id: null, title: "Ideas", kind: "resource", updated_at: T },
]);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** "CAPTURE t q d | INSERT D T p m | THIS NOTE a e" */
function shape(groups) {
  return groups.map((group) => `${group.label.toUpperCase()} ${group.lines.map((line) => line.key).join(" ")}`).join(" | ");
}

function menuFor(id, { mode = "normal", place = {}, lineCaptured = false } = {}) {
  return leaderMenu({ commands: NOTE_COMMANDS, tree, id, mode, place, lineCaptured });
}

test("\\ menu: a meeting's lines, outside a table: capture, insert, attendees and export", () => {
  const groups = menuFor(2);
  assertEqual(shape(groups), "CAPTURE t q d | INSERT D T p m | THIS NOTE a e");
  const words = menuLines(groups).map((line) => `${line.key} ${line.words} ${line.command}`);
  assertEqual(words.join(", "), "t Task… \\t, q Question… \\q, d Decision… \\d, D Diagram… :diagram, T Table… :table, "
    + "p Template… :template, m Meeting… :meeting, a Attendees… :attendee, e Export as a web page :export");
});

test("\\ menu: lines that don't apply are left out, by kind and place", () => {
  assertEqual(shape(menuFor(2, { place: { inTable: true } })), "CAPTURE t q d | INSERT D p m | THIS NOTE a s c e", "in a table");
  assertEqual(shape(menuFor(2, { place: { inFence: true } })), "CAPTURE t q d | INSERT D p m | THIS NOTE a e", "in a fence");
  assertEqual(shape(menuFor(3)), "CAPTURE t q d | INSERT D T p m | THIS NOTE l e", "a project logs status");
  assertEqual(shape(menuFor(1)), "CAPTURE t q d | INSERT D T p m | THIS NOTE l e", "an area too");
  assertEqual(shape(menuFor(4)), "CAPTURE t q d | INSERT D T p m | THIS NOTE w e", "a decision in a project");
  assertEqual(shape(menuFor(5)), "CAPTURE t q d | INSERT D T p | THIS NOTE e", "no hub: no meeting");
  assertEqual(shape(menuFor(6)), "CAPTURE t q d | INSERT D T p | THIS NOTE e", "a resource is no hub");
  assertEqual(shape(menuFor(2, { lineCaptured: true })), "CAPTURE t q d u | INSERT D T p m | THIS NOTE a e", "\\u on a captured line");
  assertEqual(lineForKey(menuFor(2, { lineCaptured: true }), "u").words, "Take capture back");
  assertEqual(shape(menuFor(2, { mode: "visual", lineCaptured: true })), "CAPTURE t q d | INSERT D T p m | THIS NOTE a e",
    "visual mode has no \\u");
  assertEqual(shape(menuFor(null)), "CAPTURE t q d | INSERT D T p", "no note: only what needs none");
});

test("\\ menu: one source: each line's key once, in its group's order, none of the menu's own keys", () => {
  const menued = NOTE_COMMANDS.filter((command) => command.menu);
  assertEqual(menued.map((command) => command.name).sort().join(),
    "attendee,diagram,export,log,meeting,table,tcopy,template,tsort,with");
  for (const group of LEADER_GROUPS.filter((each) => each.keys)) {
    const keys = menued.filter((command) => command.menu.group === group.id).map((command) => command.menu.key).sort();
    assertEqual(keys.join(), [...group.keys].sort().join(), group.id);
  }
  const all = menuLines(menuFor(4, { place: { inTable: true }, lineCaptured: true }));
  const keys = all.map((line) => line.key);
  assertEqual(new Set(keys).size, keys.length, "no key twice");
  const own = UI_KEYS.filter((entry) => entry.scope === "leader").flatMap((entry) => entry.keys);
  assertTrue(keys.every((key) => !own.includes(key)), "no line key is j, k, Enter, Esc or \\");
  assertTrue(all.filter((line) => line.leader).every((line) => line.command === `\\${line.key}`));
});

test("\\ menu keys: the leader scope moves, runs and closes", () => {
  const key = (name, mods = {}) => uiAction(new KeyboardEvent("keydown", { key: name, ...mods }), "leader");
  assertEqual([key("j"), key("ArrowDown"), key("k"), key("ArrowUp"), key("Enter"), key("Escape"), key("\\")].join(),
    "next,next,previous,previous,choose,close,close");
  assertEqual(key("j", { ctrlKey: true }), null);
  assertTrue(UI_KEYS.filter((entry) => entry.scope === "leader").every((entry) => entry.help));
});

function press(target, key, mods = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, composed: true, ...mods });
  target.dispatchEvent(event);
  return event;
}

function withEditor(text, body) {
  const editor = document.createElement("pd-editor");
  document.body.append(editor);
  editor.value = text;
  editor.focus();
  const input = editor.shadowRoot.querySelector(".pd-input");
  return Promise.resolve(body(editor, input)).finally(() => {
    openedLeaderMenu()?.close();
    editor.remove();
  });
}

test("editor: \\ with no host taking it times out as before; \\t still captures", () => withEditor("abc", (editor, input) => {
  const asked = [];
  editor.addEventListener("leader", (event) => asked.push(event.detail.phase));
  press(input, "\\");
  assertEqual(asked.join(), "open");
  assertTrue(editor.leaderTimer !== null, "the 1 s timeout runs");
  assertTrue(editor.vim.leaderPending());
  const captured = [];
  editor.addEventListener("capture", (event) => captured.push(event.detail.kind));
  press(input, "t");
  assertEqual(captured.join(), "task");
  assertTrue(editor.leaderTimer === null);
}));

test("editor: a host taking \\ holds it with no timeout; leaderKey runs the key, leaderDone ends it", () => withEditor("abc\ndef", (editor, input) => {
  const asked = [];
  editor.addEventListener("leader", (event) => {
    asked.push(event.detail);
    event.preventDefault();
  });
  const captured = [];
  editor.addEventListener("capture", (event) => captured.push(`${event.detail.kind}:${event.detail.text}`));
  press(input, "j");
  press(input, "\\");
  assertEqual(asked.length, 1);
  assertEqual(asked[0].phase, "open");
  assertTrue("rect" in asked[0]);
  assertTrue(editor.leaderTimer === null && editor.vim.leaderPending(), "held, no timeout");
  editor.leaderKey("q");
  editor.leaderDone();
  assertEqual(captured.join(), "question:def");
  assertTrue(!editor.vim.leaderPending());
  const bells = editor.vim.bellCount;
  press(input, "\\");
  editor.leaderDone();
  assertEqual(asked.length, 2, "each \\ asks again");
  assertTrue(!editor.vim.leaderPending() && editor.vim.pending.length === 0);
  assertEqual([editor.value, editor.mode, editor.cursor.line, editor.vim.bellCount].join(), ["abc\ndef", "normal", 1, bells].join(),
    "nothing done, no bell");
  press(input, "v");
  press(input, "\\");
  editor.leaderKey("d");
  editor.leaderDone();
  assertEqual(captured.at(-1), "decision:d", "visual mode captures the selection");
  press(input, "i");
  press(input, "\\");
  assertEqual(asked.length, 3, "insert mode types it");
  assertEqual(editor.value, "abc\n\\def");
}));

test("\\ menu view: drawn under the rect; j j Enter runs the third line; Esc and a stray key close it", async () => {
  const groups = menuFor(2);
  const chosen = [];
  let closed = 0;
  const open = () => openLeaderMenu(groups, { left: 40, top: 60, bottom: 80 }, {
    choose: (line) => chosen.push(line.key), close: () => { closed += 1; } });
  open();
  const node = document.querySelector(".leader-menu");
  assertTrue(Boolean(node));
  assertEqual([...node.querySelectorAll(".leader-menu__head")].map((head) => head.textContent).join(), "Capture,Insert,This note");
  assertEqual(node.querySelector(".leader-menu__foot").textContent, "type a key · j k Enter · Esc closes");
  assertEqual(node.style.top, "82px");
  assertEqual(node.querySelector(".leader-menu__line .leader-menu__command").textContent, "\\t");
  press(document.body, "j");
  press(document.body, "Shift");
  press(document.body, "ArrowDown");
  assertEqual(node.querySelectorAll('[aria-selected="true"]')[0].dataset.key, "d");
  press(document.body, "Enter");
  assertEqual(chosen.join(), "d");
  assertTrue(!document.querySelector(".leader-menu") && openedLeaderMenu() === null);
  open();
  press(document.body, "Escape");
  assertEqual(closed, 1);
  open();
  press(document.body, "z");
  assertEqual(closed, 2, "a key with no line closes it");
  open();
  press(document.body, "D");
  assertEqual(chosen.join(), "d,D", "a line's key runs it at once");
  open();
  document.querySelector('.leader-menu__line[data-key="e"]').click();
  assertEqual(chosen.join(), "d,D,e", "a click runs a line");
  open();
  document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  assertEqual(closed, 3, "a click outside closes it");
  await tick();
});

test("\\ menu view: a pointer resting where it opens leaves the highlight on the first line", async () => {
  const chosen = [];
  openLeaderMenu(menuFor(2), { left: 40, top: 60, bottom: 80 }, { choose: (line) => chosen.push(line.key), close: () => {} });
  const third = document.querySelector('.leader-menu__line[data-key="d"]');
  third.dispatchEvent(new PointerEvent("pointerenter"));
  third.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
  third.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
  assertEqual(document.querySelector('[aria-selected="true"]').dataset.key, "t", "a still pointer takes nothing");
  third.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, movementY: 3 }));
  assertEqual(document.querySelector('[aria-selected="true"]').dataset.key, "d", "a real move takes the highlight");
  press(document.body, "Escape");
  await tick();
});

test("\\ menu view: in a short window it never covers the cursor's line", async () => {
  const near = window.innerHeight * 0.55;
  openLeaderMenu(menuFor(4, { place: { inTable: true }, lineCaptured: true }),
    { left: 40, top: near, bottom: near + 20 }, { choose: () => {}, close: () => {} });
  const box = document.querySelector(".leader-menu").getBoundingClientRect();
  assertTrue(box.bottom <= near || box.top >= near + 20, `menu ${box.top}-${box.bottom} vs line ${near}-${near + 20}`);
  press(document.body, "Escape");
  await tick();
});

test("note window: \\ opens the menu at once; \\t typed fast captures; \\ Esc leaves all as it was; D runs :diagram", async () => {
  const { NoteCaptures } = await import("../../static/js/notes/capture-actions.js");
  await withEditor("Intro\n| a | b |\n| - | - |\n| 1 | 2 |", async (editor, input) => {
    const said = [];
    const app = {
      editor, tree, currentId: 2, role: "note", today: () => "2026-11-27", meetings: { get: () => ({ day: "2026-11-27" }) },
      guard: (promise) => Promise.resolve(promise).catch((error) => said.push(`fail ${error.message}`)),
      fail: (error) => said.push(`fail ${error.message}`), say: (text) => said.push(text), focusNote: () => editor.focus(),
      changes: { send: () => {} }, refreshTree: async () => {}, redraw: () => {},
    };
    const captures = new NoteCaptures(app, { api: { list: async () => [] }, sheet: null });
    const heard = [];
    editor.addEventListener("capture", (event) => heard.push(event.detail.kind));
    press(input, "\\");
    assertTrue(openedLeaderMenu() !== null, "open at once");
    assertTrue(editor.leaderTimer === null, "no timeout while it is open");
    assertTrue(!document.querySelector('.leader-menu__line[data-key="s"]'), "line 0 is not in the table");
    press(input, "t");
    await tick();
    assertEqual(heard.join(), "task");
    assertTrue(openedLeaderMenu() === null);
    press(input, "\\");
    press(input, "Escape");
    assertTrue(openedLeaderMenu() === null && !editor.vim.leaderPending());
    assertEqual([editor.mode, editor.cursor.line, heard.length].join(), "normal,0,1");
    press(input, "j");
    press(input, "\\");
    assertTrue(Boolean(document.querySelector('.leader-menu__line[data-key="s"]')), "in a table: Sort the table");
    assertTrue(Boolean(document.querySelector('.leader-menu__line[data-key="c"]')), "and Copy table");
    assertTrue(!document.querySelector('.leader-menu__line[data-key="T"]'), "and no Table…");
    press(input, "\\");
    assertTrue(openedLeaderMenu() === null, "\\ again closes it");
    press(input, "k");
    press(input, "\\");
    press(input, "D");
    await tick();
    await tick();
    const picker = document.querySelector(".diagram-picker");
    assertTrue(Boolean(picker), "Insert diagram… opens");
    if (picker) press(picker.querySelector(".diagram-picker__box"), "Escape");
    await tick();
    assertTrue(!document.querySelector(".diagram-picker"), "and Esc closes it");
    assertEqual(said.filter((text) => text.startsWith("fail")).join(), "");
    void captures;
  });
});
