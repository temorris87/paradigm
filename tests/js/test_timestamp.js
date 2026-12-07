// The timestamp heading (105): :now and \ n put "## 2026-12-08 Tue 14:30" below the cursor's line
// (notes/timestamp.js), through the editor's insertLines in one undo step (commands.js).
import "../../static/js/editor/pd-editor.js";
import { NOTE_COMMANDS, runNoteCommand } from "../../static/js/notes/commands.js";
import { timestampHeading, timestampLines } from "../../static/js/notes/timestamp.js";
import { show, type, vimAt } from "./editor-helpers.js";
import { assertEqual, assertTrue, test } from "./harness.js";

// Tuesday 2026-12-08, 14:30 local; and a Sunday morning, to see the padding.
const NOW = new Date(2026, 11, 8, 14, 30, 59);
const SUNDAY = new Date(2026, 11, 6, 9, 5);
const HEADING = "## 2026-12-08 Tue 14:30";

/** The heading's lines put into a "|"-marked text as the note window does. */
function timestamped(textWithCursor, now = NOW) {
  const vim = vimAt(textWithCursor);
  const editor = {
    get value() { return vim.text; },
    get cursor() { return { ...vim.cursor }; },
    insertLines(text, { insert, line, cursorAt }) {
      assertTrue(insert, "insert mode");
      vim.insertLinesFromOutside(text, line, { cursorAt });
    },
  };
  runNoteCommand({ editor, today: () => now }, { name: "now" });
  return vim;
}

test("timestamp: the heading is the ISO day, the English weekday and the 24 h time", () => {
  assertEqual(timestampHeading(NOW), HEADING);
  assertEqual(timestampHeading(SUNDAY), "## 2026-12-06 Sun 09:05");
  assertEqual(timestampHeading(new Date(2026, 11, 12, 0, 0)), "## 2026-12-12 Sat 00:00");
});

test("timestamp lines: below a line with text a blank line first; a blank line takes the heading", () => {
  assertEqual(JSON.stringify(timestampLines(["a", "b"], 0, NOW)), JSON.stringify({ at: 0, insert: ["", HEADING, ""], cursor: 2 }));
  assertEqual(JSON.stringify(timestampLines(["a", "", "b"], 1, NOW)), JSON.stringify({ at: 0, insert: [HEADING], cursor: 1 }));
  assertEqual(JSON.stringify(timestampLines([""], 0, NOW)), JSON.stringify({ at: -1, insert: [HEADING], cursor: 1 }));
  assertEqual(JSON.stringify(timestampLines(["  "], 0, NOW)), JSON.stringify({ at: -1, insert: [HEADING], cursor: 1 }), "spaces only: blank");
  assertEqual(timestampLines(["a"], 9, NOW).at, 0, "a row past the end is the last line");
});

test(":now on a line with text: a blank line, the heading, insert mode on the empty line after it", () => {
  const vim = timestamped("Fixed the |build\nnext");
  assertEqual(show(vim), `Fixed the build\n\n${HEADING}\n|\nnext`);
  assertEqual(vim.mode, "insert");
  type(vim, "Rolled back<Esc>");
  assertEqual(vim.text, `Fixed the build\n\n${HEADING}\nRolled back\nnext`);
  const last = timestamped("only |line");
  assertEqual(show(last), `only line\n\n${HEADING}\n|`, "on the last line");
});

test(":now on a blank line: the heading goes on that line, the empty line after it", () => {
  assertEqual(show(timestamped("a\n|\nb")), `a\n${HEADING}\n|\nb`);
  assertEqual(show(timestamped("a\n|")), `a\n${HEADING}\n|`, "the last line blank");
  assertEqual(show(timestamped("|\nb")), `${HEADING}\n|\nb`, "the first line blank");
});

test(":now in an empty buffer: just the heading and the empty line", () => {
  const vim = timestamped("|");
  assertEqual(show(vim), `${HEADING}\n|`);
  assertEqual(vim.mode, "insert");
});

test(":now is one change: u takes it all back, with what was typed after it", () => {
  const vim = timestamped("log |here\nend");
  type(vim, "step one<Esc>u");
  assertEqual(vim.text, "log here\nend");
  const blank = timestamped("a\n|\nb");
  type(blank, "<Esc>u");
  assertEqual(blank.text, "a\n\nb");
  const empty = timestamped("|");
  type(empty, "x<Esc>u");
  assertEqual(empty.text, "");
});

test(":now: note-only (not in the main window's palette), min 3, \\ n in the Insert group", () => {
  const now = NOTE_COMMANDS.find((command) => command.name === "now");
  assertEqual([now.label, now.min, now.usage, now.noteOnly, Boolean(now.onNote)].join(), "Timestamp,3,:now,true,false");
  assertEqual([now.menu.key, now.menu.group, now.menu.words, now.menu.when ?? ""].join(), "n,insert,Timestamp,");
});

test(":now in <pd-editor>: insertLines puts the heading in and starts insert mode", async () => {
  const editor = document.createElement("pd-editor");
  document.body.append(editor);
  try {
    editor.value = "first\nsecond";
    editor.goToLine(0);
    await runNoteCommand({ editor, today: () => NOW }, { name: "now" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assertEqual(editor.value, `first\n\n${HEADING}\n\nsecond`);
    assertEqual(JSON.stringify(editor.cursor), JSON.stringify({ line: 3, col: 0 }));
    assertEqual(editor.vim.mode, "insert");
  } finally {
    editor.remove();
  }
});
