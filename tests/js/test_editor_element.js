// The <pd-editor> element in a real page: keys in, events out, Tab only taken in insert mode.
import "../../static/js/editor/pd-editor.js";
import { assertEqual, assertTrue, test } from "./harness.js";

function makeEditor(text) {
  const editor = document.createElement("pd-editor");
  document.body.append(editor);
  editor.value = text;
  return editor;
}

function input(editor) {
  return editor.shadowRoot.querySelector(".pd-input");
}

function press(editor, key, mods = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, composed: true, ...mods });
  input(editor).dispatchEvent(event);
  return event;
}

function typeText(editor, text) {
  for (const key of text) press(editor, key);
}

function withEditor(text, body) {
  const editor = makeEditor(text);
  try {
    body(editor);
  } finally {
    editor.remove();
  }
}

test("element: keys edit the text and fire change", () => withEditor("foo bar", (editor) => {
  const changes = [];
  editor.addEventListener("change", (event) => changes.push(event.detail.value));
  typeText(editor, "dw");
  assertEqual(editor.value, "bar");
  assertEqual(changes.join("|"), "bar");
}));

test("element: Tab moves focus on outside insert mode", () => withEditor("foo", (editor) => {
  assertTrue(!press(editor, "Tab").defaultPrevented);
  assertTrue(!press(editor, "Tab", { shiftKey: true }).defaultPrevented);
  press(editor, "v");
  assertTrue(!press(editor, "Tab").defaultPrevented, "visual mode");
  press(editor, "Escape");
  press(editor, ":");
  assertTrue(!press(editor, "Tab").defaultPrevented, "command line");
  press(editor, "Escape");
  assertTrue(!press(editor, "Tab", { ctrlKey: true }).defaultPrevented, "Ctrl-Tab belongs to the browser");
  assertEqual(editor.value, "foo");
}));

test("element: Tab and Shift-Tab indent in insert mode", () => withEditor("foo", (editor) => {
  press(editor, "i");
  assertTrue(press(editor, "Tab").defaultPrevented);
  assertEqual(editor.value, "  foo");
  assertTrue(press(editor, "Tab", { shiftKey: true }).defaultPrevented);
  assertEqual(editor.value, "foo");
  press(editor, "Escape");
  assertTrue(!press(editor, "Tab").defaultPrevented);
}));

test("element: bound keys are taken, browser-owned ones are not", () => withEditor("foo", (editor) => {
  assertTrue(press(editor, "x").defaultPrevented);
  assertTrue(press(editor, "r", { ctrlKey: true }).defaultPrevented, "Ctrl-R is redo, not reload");
  assertTrue(!press(editor, "w", { ctrlKey: true }).defaultPrevented);
  assertTrue(!press(editor, "l", { ctrlKey: true }).defaultPrevented);
  assertTrue(!press(editor, "c", { metaKey: true }).defaultPrevented);
}));

test("element: Ctrl-V is visual block in normal mode, the browser's paste in insert mode", () => withEditor("foo", (editor) => {
  assertTrue(press(editor, "v", { ctrlKey: true }).defaultPrevented);
  assertEqual(editor.mode, "visual");
  press(editor, "Escape");
  press(editor, "i");
  assertTrue(!press(editor, "v", { ctrlKey: true }).defaultPrevented);
}));

test("element: a paste event inserts its text", () => withEditor("foo", (editor) => {
  press(editor, "A");
  // Browsers drop clipboardData from synthetic paste events, so hand the handler one.
  let prevented = false;
  editor.onPaste({ preventDefault: () => { prevented = true; }, clipboardData: { getData: () => " bar\r\nbaz" } });
  assertTrue(prevented);
  press(editor, "Escape");
  assertEqual(editor.value, "foo bar\nbaz");
}));

test("element: text from the textarea (dead keys, IME) is typed in", () => withEditor("", (editor) => {
  press(editor, "i");
  input(editor).value = "é";
  input(editor).dispatchEvent(new InputEvent("input", { data: "é", bubbles: true }));
  press(editor, "Escape");
  assertEqual(editor.value, "é");
  assertEqual(input(editor).value, "");
}));

test("element: :w fires save, :q fires quit, mode changes fire mode", () => withEditor("foo", (editor) => {
  const seen = [];
  editor.addEventListener("save", (event) => seen.push(`save:${event.detail.value}`));
  editor.addEventListener("quit", () => seen.push("quit"));
  editor.addEventListener("mode", (event) => seen.push(`mode:${event.detail.mode}`));
  typeText(editor, ":x");
  press(editor, "Enter");
  assertEqual(seen.join(" "), "mode:cmdline save:foo quit mode:normal");
}));

test("element: the status line shows the mode and messages", () => withEditor("foo", (editor) => {
  const status = () => editor.shadowRoot.querySelector(".pd-status").textContent;
  press(editor, "i");
  assertTrue(status().includes("-- INSERT --"), status());
  press(editor, "Escape");
  editor.showMessage("Saved");
  assertTrue(status().includes("Saved"));
  assertTrue(status().includes("1:1"));
}));

test("element: a long error wraps in a narrow editor, never cut off", async () => {
  const editor = makeEditor("foo");
  editor.style.cssText = "display: block; width: 320px; height: 240px";
  try {
    editor.showMessage("another note or task was opened while the image uploaded, so its link was not added", { error: true });
    // editor.css loads into the shadow root by a <link>; wait for it to apply. The status
    // line is drawn again on a measure, so the span is looked up each time.
    const left = () => editor.shadowRoot.querySelector(".pd-status__left");
    for (let tries = 0; tries < 50 && getComputedStyle(left()).whiteSpace !== "pre-wrap"; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const shown = left();
    assertEqual(getComputedStyle(shown).whiteSpace, "pre-wrap");
    assertTrue(shown.scrollWidth <= shown.clientWidth + 1, `${shown.scrollWidth} > ${shown.clientWidth}`);
    assertTrue(shown.scrollHeight <= shown.clientHeight + 1, "all its rows show");
    assertTrue(shown.getBoundingClientRect().height > 30, "it takes more than one row");
  } finally {
    editor.remove();
  }
});

test("element: the cursor is drawn, as a bar in insert mode", () => withEditor("foo", (editor) => {
  const root = editor.shadowRoot;
  assertEqual(root.querySelector(".pd-cursor").textContent, "f");
  press(editor, "A");
  assertEqual(root.querySelectorAll(".pd-cursor-bar").length, 1);
}));

test("element: a long line wraps between words; a click on the second row lands on its character", async () => {
  const editor = makeEditor("one two three four");
  try {
    await wrappedClicks(editor);
  } finally {
    editor.remove();
  }
});

async function wrappedClicks(editor) {
  const root = editor.shadowRoot;
  // Rows have their height once the stylesheets are in, and the observer has measured.
  await Promise.all([...root.querySelectorAll('link[rel="stylesheet"]')].filter((link) => !link.sheet)
    .map((link) => new Promise((resolve) => {
      link.addEventListener("load", resolve, { once: true });
      link.addEventListener("error", resolve, { once: true });
    })));
  for (let step = 0; step < 3; step += 1) await new Promise((resolve) => requestAnimationFrame(resolve));
  // Focused first: focusing scrolls the page to the editor, which would move the rows clicked.
  editor.focus();
  editor.vim.resize(5, 10);
  editor.render();
  const rows = [...root.querySelectorAll('.pd-row[data-line="0"]')];
  assertEqual(rows.map((row) => row.textContent).join("|"), "one two |three four");
  assertEqual(rows.map((row) => `${row.dataset.start}-${row.dataset.end}`).join(), "0-8,8-18");
  const click = (row, cell) => {
    const box = row.getBoundingClientRect();
    const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0,
      clientX: box.left + (cell + 0.5) * editor.view.charWidth, clientY: box.top + box.height / 2 });
    row.dispatchEvent(event);
  };
  click(rows[1], 2);
  assertEqual(`${editor.cursor.line}:${editor.cursor.col}`, "0:10", "the r of three");
  const again = [...root.querySelectorAll('.pd-row[data-line="0"]')];
  assertEqual(again[1].querySelector(".pd-cursor").textContent, "r", "drawn where it was clicked");
  click(again[0], 9);
  assertEqual(editor.cursor.col, 7, "past the first row's end: its last character, not the row below's");
  press(editor, "A");
  const inserted = [...root.querySelectorAll('.pd-row[data-line="0"]')];
  assertEqual(inserted.map((row) => row.textContent).join("|"), "one two |three four| ",
    "a full row: the insert cursor's cell on a row of its own, four stays");
  assertTrue(inserted[2].querySelector(".pd-cursor-bar") !== null);
}

test("element: Markdown is coloured unless syntax is plain", () => withEditor("# Title", (editor) => {
  assertTrue(editor.shadowRoot.querySelector(".md-h1") !== null);
  editor.setAttribute("syntax", "plain");
  assertEqual(editor.shadowRoot.querySelector(".md-h1"), null);
}));

test("element: readonly refuses changes", () => withEditor("foo", (editor) => {
  editor.readOnly = true;
  press(editor, "x");
  assertEqual(editor.value, "foo");
  editor.readOnly = false;
  press(editor, "x");
  assertEqual(editor.value, "oo");
}));

test("element: setting value resets the cursor and undo", () => withEditor("foo", (editor) => {
  press(editor, "x");
  editor.value = "new";
  press(editor, "u");
  assertEqual(editor.value, "new");
}));
