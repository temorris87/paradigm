// The overlay Esc audit (spec 056): every overlay the app opens closes on Esc with no choice
// made, gives the focus back where it was, and keeps the Esc to itself, so the page behind
// never takes it as well. One test per overlay, each on generated sample data.
import "../../static/js/editor/pd-editor.js";
import "../../static/js/images/viewer.js";
import { ImportPanel } from "../../static/js/calendar/import-panel.js";
import { insertDiagramDialog } from "../../static/js/diagrams/insert-diagram.js";
import { browseForFile } from "../../static/js/files/folder-browser.js";
import { sheetState } from "../../static/js/notes/capture-model.js";
import { CaptureSheet } from "../../static/js/notes/capture-sheet.js";
import { NOTE_COMMANDS } from "../../static/js/notes/commands.js";
import { leaderMenu } from "../../static/js/notes/leader-menu.js";
import { openedLeaderMenu, openLeaderMenu } from "../../static/js/notes/leader-menu-view.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { openPalette } from "../../static/js/palette/palette.js";
import { followUpDialog } from "../../static/js/tasks/follow-up-dialog.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { triageInbox } from "../../static/js/triage/triage.js";
import { confirmDialog, formDialog } from "../../static/js/ui/dialog.js";
import { installFollowMode } from "../../static/js/ui/follow-overlay.js";
import { openKeysDialog } from "../../static/js/ui/keys-dialog.js";
import { closeMenu, openedMenu, openMenu } from "../../static/js/ui/menu.js";
import { pickFrom } from "../../static/js/ui/picker.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const T = "2026-11-01T12:00:00.000Z";
const tree = new NoteTree([
  { id: 1, parent_id: null, title: "Northwind launch", kind: "project", status: "active", updated_at: T },
  { id: 2, parent_id: 1, title: "Kickoff", kind: "meeting", updated_at: T },
  { id: 3, parent_id: null, title: "Loose ends", kind: null, updated_at: T, created_at: T },
  { id: 4, parent_id: null, title: "Priya Shah", kind: "person", updated_at: T },
]);
const TASKS = [{ id: 12, note_id: 1, parent_id: null, title: "Send the export", notes: "", due: "", delegate_id: 4,
  follow_up: "2026-11-27", done: false, done_day: "", position: 1, snoozed_until: "", follow_up_count: 1 }];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const ticks = async (count = 5) => {
  for (let at = 0; at < count; at += 1) await tick();
};

/** Esc on whatever has the focus, as a person presses it. */
function pressEscape(target = document.activeElement ?? document.body) {
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

/** A focused button where the overlay is opened from, and a page listener counting the Escs
 * that reach the document: an overlay that handled Esc keeps it, so none should. */
async function fromButton(body) {
  const before = Object.assign(document.createElement("button"), { textContent: "Open" });
  document.body.append(before);
  before.focus();
  let behind = 0;
  const page = (event) => {
    if (event.key === "Escape") behind += 1;
  };
  document.addEventListener("keydown", page);
  try {
    await body(before);
    assertEqual(behind, 0, "the page behind never saw the Esc");
  } finally {
    document.removeEventListener("keydown", page);
    before.remove();
  }
}

const app = (more = {}) => ({ role: "main", currentId: null, tree, meetings: null, views: { shown: null }, people: new Map(),
  linkIndex: { links: null, mentions: [] }, tasks: new Tasks(TASKS), timeSettings: null, today: () => new Date(2026, 10, 27, 10),
  focusNote() {}, guard: (promise) => promise, say() {}, open: async () => true, openInNoteWindow() {},
  api: { get: async (id) => ({ ...tree.get(id), body: "Sample text" }) }, ...more });

test("esc audit: a form dialog closes with null, nothing run, the focus back", () => fromButton(async (before) => {
  let ran = false;
  const result = formDialog({ title: "Delegate", fields: [{ key: "who", label: "Who" }], run: () => { ran = true; } });
  assertTrue(document.querySelector("dialog.dialog")?.open, "open");
  pressEscape();
  assertEqual(await result, null);
  assertTrue(!ran && !document.querySelector("dialog.dialog"), "nothing run, gone");
  assertTrue(document.activeElement === before, "the focus is back");
}));

test("esc audit: a confirm closes with null, nothing done, the focus back", () => fromButton(async (before) => {
  let ran = false;
  const result = confirmDialog({ title: "Delete the task?", text: "Sample", confirm: "Delete", danger: true, run: async () => { ran = true; } });
  pressEscape();
  assertEqual(await result, null);
  assertTrue(!ran && !document.querySelector("dialog.dialog"));
  assertTrue(document.activeElement === before);
}));

test("esc audit: a picker closes with null, the focus back", () => fromButton(async (before) => {
  const result = pickFrom({ title: "Person", items: [{ id: 4, title: "Priya Shah" }] });
  pressEscape();
  assertEqual(await result, null);
  assertTrue(!document.querySelector(".picker"));
  assertTrue(document.activeElement === before);
}));

test("esc audit: a popup menu closes with nothing run, the focus back on its button", () => fromButton(async (before) => {
  let ran = false;
  openMenu(before, [{ label: "Delete", run: () => { ran = true; } }]);
  try {
    assertTrue(Boolean(openedMenu()));
    pressEscape();
    assertTrue(!ran && openedMenu() === null && !document.querySelector(".menu"));
    assertTrue(document.activeElement === before);
  } finally {
    closeMenu();
  }
}));

test("esc audit: the keys dialog closes, the focus back", () => fromButton(async (before) => {
  const closed = openKeysDialog({ title: "Keys", groups: [] });
  pressEscape();
  await closed;
  await tick();
  assertTrue(!document.querySelector("dialog.keys-dialog"));
  assertTrue(document.activeElement === before);
}));

test("esc audit: the follow-up dialog closes with null, nothing logged, the focus back", () => fromButton(async (before) => {
  const posted = [];
  const done = followUpDialog(app({ tasksApi: { followedUp: async (id, body) => posted.push(body) } }), 12);
  assertTrue(Boolean(document.querySelector(".follow-up-dialog")), "open");
  pressEscape();
  assertEqual(await done, null);
  assertTrue(!posted.length && !document.querySelector(".follow-up-dialog"));
  assertTrue(document.activeElement === before);
}));

test("esc audit: Insert diagram closes with null, nothing inserted, the focus back", () => fromButton(async (before) => {
  let inserted = false;
  const editor = { value: "", cursor: { line: 0, col: 0 }, focus() {}, replaceLines: () => { inserted = true; } };
  const result = insertDiagramDialog(editor, () => {});
  pressEscape();
  assertEqual(await result, null);
  assertTrue(!inserted && !document.querySelector(".diagram-picker"));
  assertTrue(document.activeElement === before);
}));

test("esc audit: Triage inbox stops, nothing filed, the focus back", () => fromButton(async (before) => {
  const done = triageInbox(app());
  await ticks();
  const dialog = document.querySelector("dialog.triage");
  assertTrue(dialog?.open, "open on the Inbox's note");
  pressEscape();
  await done;
  assertTrue(!document.querySelector("dialog.triage"));
  assertTrue(document.activeElement === before);
}));

test("esc audit: the folder browser closes with null, the focus back", () => fromButton(async (before) => {
  const listing = { roots: ["/od"], path: "/od", parent: null, folders: [], files: [{ name: "plan.xlsx", size: 10, modified: T }] };
  const done = browseForFile({ api: { browse: async () => listing }, start: "/od" });
  await ticks();
  assertTrue(Boolean(document.querySelector("dialog.folder-browser")), "open");
  pressEscape();
  assertEqual(await done, null);
  assertTrue(!document.querySelector("dialog.folder-browser"));
  assertTrue(document.activeElement === before);
}));

test("esc audit: the palette closes with nothing opened or run, the focus back", () => fromButton(async (before) => {
  let opened = false;
  const closed = openPalette(app({ open: async () => { opened = true; return true; } }), "kick");
  pressEscape();
  await closed;
  await tick();
  assertTrue(!opened && !document.querySelector(".palette"));
  assertTrue(document.activeElement === before);
}));

test("esc audit: the image viewer closes, the focus back", () => fromButton(async (before) => {
  const viewer = document.createElement("pd-image-viewer");
  document.body.append(viewer);
  before.focus();
  try {
    viewer.open({ src: "data:image/gif;base64,R0lGODlhAQABAAAAACw=", alt: "Chart" });
    assertTrue(viewer.isOpen);
    pressEscape();
    assertTrue(!viewer.isOpen);
    await tick();
    assertTrue(document.activeElement === before);
  } finally {
    viewer.remove();
  }
}));

test("esc audit: the capture sheet cancels, nothing saved", () => fromButton(async () => {
  const root = document.createElement("section");
  document.body.append(root);
  const saved = [];
  let cancelled = 0;
  try {
    const sheet = new CaptureSheet(root, { tree: () => tree, today: () => "2026-11-27", onSave: async (payload) => saved.push(payload),
      onCancel: () => { cancelled += 1; }, pickHub: async () => null });
    sheet.open(sheetState({ kind: "task", text: "Book the room", line: 0, sourceId: 2, tree, meetingDay: "2026-11-27", today: "2026-11-27" }));
    assertTrue(root.contains(document.activeElement), "the sheet has the focus");
    pressEscape();
    assertEqual(cancelled, 1, "cancelled: the host hands the text its focus back");
    assertEqual(saved.length, 0);
  } finally {
    root.remove();
  }
}));

test("esc audit: the \\ menu closes with nothing run, the focus where it was", () => fromButton(async (before) => {
  const chosen = [];
  let closed = 0;
  const groups = leaderMenu({ commands: NOTE_COMMANDS, tree, id: 2, mode: "normal", place: {}, lineCaptured: false });
  openLeaderMenu(groups, { left: 40, top: 60, bottom: 80 }, { choose: (line) => chosen.push(line.key), close: () => { closed += 1; } });
  pressEscape();
  assertTrue(closed === 1 && !chosen.length && openedLeaderMenu() === null && !document.querySelector(".leader-menu"));
  assertTrue(document.activeElement === before);
}));

test("esc audit: follow mode ends with nothing clicked, the focus where it was", () => fromButton(async (before) => {
  const root = document.createElement("div");
  // In view, over the test page: follow mode labels only what is on screen.
  for (const [name, value] of [["position", "fixed"], ["left", "0"], ["top", "0"], ["z-index", "1000"]]) root.style.setProperty(name, value);
  const target = Object.assign(document.createElement("button"), { textContent: "Target" });
  let clicked = 0;
  target.addEventListener("click", () => { clicked += 1; });
  root.append(target);
  document.body.append(root);
  before.focus();
  try {
    const follow = installFollowMode(root, { root });
    assertTrue(follow.start(), "labels shown");
    pressEscape(target);
    assertTrue(!follow.active && !document.querySelector(".follow-hints") && clicked === 0);
    assertTrue(document.activeElement === before);
  } finally {
    root.remove();
  }
}));

test("esc audit: the Import panel closes as its second button, the page behind never sees it", () => fromButton(async () => {
  const cell = document.createElement("div");
  const grid = document.createElement("section");
  cell.append(grid);
  document.body.append(cell);
  let without = 0;
  try {
    const panel = new ImportPanel({ cell, grid, onPick() {}, onPlanWithout: () => { without += 1; } });
    panel.draw({ shown: true, lastText: "" });
    panel.focus();
    pressEscape();
    assertEqual(without, 1, "Plan without it, nothing imported");
  } finally {
    cell.remove();
  }
}));
