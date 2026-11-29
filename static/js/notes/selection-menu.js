// The menu on a right-click in the text (or Shift-F10, the Menu key): make a question or a
// decision from the selected text. The record goes in the note's hub and remembers the note
// and the text; the note stays open, and the text gets a badge (on the Live page).
// Then the table at the cursor (sort, align, copy), or Insert table… when there is none; then
// Insert diagram… (a Mermaid block from the picker), in the note window's note text only: the
// picker's sheet and the Mermaid help as you type are there.
//
//   openSelectionMenu(app, { text, table, x, y }, editor)   from the editor's "menu" event
//   tableMenuItems(table, { readOnly, diagram }) -> menu entries, each with command: [name, arg] (pure)
//   insertTableDialog(editor, fallbackFocus)   columns and rows, then the table goes in
//   recordFromSelectionDialog(app, kind, sourceId, text)
//   titleFromSelection(text)    the selection as a one-line note title (pure)
import { localDay } from "../meetings/meeting-days.js";
import { hubOf, isMeeting, meetingOf } from "./hub-groups.js";
import { MENTION, trimName } from "../markdown/mentions.js";
import { plainWords } from "../live/highlights.js";
import { personForMention } from "./mentions.js";
import { peopleNamed } from "../people/people-commands.js";
import { allPeople } from "../people/people-model.js";
import { recordFromText } from "../records/records-commands.js";
import { insertDiagramDialog } from "../diagrams/insert-diagram.js";
import { formDialog } from "../ui/dialog.js";
import { openMenu } from "../ui/menu.js";

const KINDS = [
  { kind: "question", label: "Add Question…", heading: "New Question", field: "The Question" },
  { kind: "decision", label: "Add Decision…", heading: "New Decision", field: "What Was Decided" },
];
const MAX_TITLE = 200;

export function openSelectionMenu(app, { text, table = null, x, y }, editor) {
  const sourceId = app.currentId;
  const hub = sourceId === null ? null : hubOf(app.tree, sourceId);
  const why = !hub ? "File this note in a project or area first" : !text?.trim() ? "Select text first (drag over it, or v)" : "";
  const records = KINDS.map(({ kind, label }) => ({
    label,
    disabled: Boolean(why),
    hint: why,
    run: () => app.guard(recordFromSelectionDialog(app, kind, sourceId, text)),
  }));
  const diagram = app.role === "note" && editor === app.editor;
  const tables = tableMenuItems(table, { readOnly: editor.readOnly, diagram }).map((item) => {
    if (typeof item === "string" || !item.command) return item;
    const [name, arg] = item.command;
    if (name === "diagram") return { ...item, run: () => app.guard(insertDiagramDialog(editor)) };
    return { ...item, run: () => (name === "table" ? app.guard(insertTableDialog(editor)) : editor.tableCommand(name, arg)) };
  });
  openMenu(pointAnchor(x, y, editor), [...records, "separator", ...tables], { label: "Text actions" });
}

/** The table part of the menu: the table at the cursor's, or Insert table… (and Insert
 * diagram… after it when diagram is set). */
export function tableMenuItems(table, { readOnly = false, diagram = false } = {}) {
  const locked = readOnly ? { disabled: true, hint: "This text is read-only" } : {};
  const diagrams = diagram ? [{ label: "Insert Diagram…", command: ["diagram", ""], ...locked }] : [];
  if (!table) return [{ label: "Insert Table…", command: ["table", ""], ...locked }, ...diagrams];
  const column = table.title ? `"${table.title}"` : `column ${table.column + 1}`;
  return [
    { group: "Table" },
    { label: `Sort by ${column}`, command: ["tsort", ""], hint: "again: the other way", ...locked },
    ...["left", "center", "right"].map((how) => ({
      label: `Align ${column} ${how[0].toUpperCase()}${how.slice(1)}`, checked: table.align === how, command: ["talign", how], ...locked })),
    { label: "Copy Table", command: ["tcopy", ""], hint: "for Word, Outlook or Excel" },
  ];
}

/** Ask for the size, then put an empty table in below the cursor (insert mode in its first cell). */
export function insertTableDialog(editor, fallbackFocus = () => editor.focus()) {
  return formDialog({
    title: "Insert Table",
    fields: [
      { key: "columns", label: "Columns", value: "3" },
      { key: "rows", label: "Rows, the header row included", value: "2" },
    ],
    submit: "Insert Table",
    run: async ({ columns, rows }) => {
      const size = [columns, rows].map((value) => Number(String(value).trim()));
      if (!size.every((number) => Number.isInteger(number) && number >= 1 && number <= 50)) {
        throw new Error("Columns and rows are whole numbers from 1 to 50");
      }
      editor.tableCommand("table", size.join(" "));
    },
    fallbackFocus,
  });
}

export function recordFromSelectionDialog(app, kind, sourceId, text) {
  const { heading, field } = KINDS.find((each) => each.kind === kind);
  const tree = app.tree;
  const source = tree.get(sourceId);
  const hub = hubOf(tree, sourceId);
  const meeting = isMeeting(tree, sourceId) ? source : meetingOf(tree, sourceId);
  const where = [`Goes to ${hub.title}`, source.id !== hub.id ? `from ${meeting?.title ?? source.title}` : ""].filter(Boolean).join(", ");
  const day = (meeting ? app.meetings.get(meeting.id).day : "") || localDay(app.today());
  return formDialog({
    title: heading,
    text: where,
    fields: [
      { key: "title", label: field, value: titleFromSelection(text) },
      { key: "day", label: kind === "decision" ? "Decided On" : "Asked On", type: "date", value: day },
      { key: "people", label: "People (names, with commas)", optional: true, value: mentionedPeople(tree, text).join(", "),
        suggestions: allPeople(tree).map((person) => person.title) },
    ],
    submit: kind === "decision" ? "Add Decision" : "Add Question",
    run: async (values) => {
      // The quote is checked against the saved text: what was typed goes first.
      await app.session.save();
      await app.agenda?.save();
      const names = values.people.split(",").map((name) => name.trim()).filter(Boolean);
      const { people } = names.length ? await peopleNamed(app, names, false, "") : { people: [] };
      await recordFromText(app, kind, sourceId, values.title.trim(), values.day, text.trim(), people.map((person) => person.id));
    },
    fallbackFocus: () => app.focusNote(),
  });
}

export function titleFromSelection(text) {
  const words = String(text ?? "").split("\n").map(plainWords).filter(Boolean).join(" ")
    .replace(/[/|]/g, "-").replace(/[#[\]]/g, "").replace(/\s+/g, " ").trim();
  return words.length > MAX_TITLE ? words.slice(0, MAX_TITLE - 1).trimEnd() + "…" : words;
}

/** The people @mentioned in the text, by their note titles. */
function mentionedPeople(tree, text) {
  const found = new Set();
  MENTION.lastIndex = 0;
  for (let match = MENTION.exec(text ?? ""); match; match = MENTION.exec(text ?? "")) {
    const person = personForMention(tree, trimName(match[2]));
    if (person) found.add(person.title);
  }
  return [...found];
}

// openMenu places a menu under a button; here it goes at a point in the text. Menu.close
// focuses the anchor only while it is connected, so the point counts as connected while the
// editor is: Esc then puts the focus back in the text, not on <body>.
function pointAnchor(x, y, editor) {
  return {
    getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y, width: 0, height: 0 }),
    setAttribute() {},
    contains: () => false,
    get isConnected() { return editor.isConnected; },
    focus: () => editor.focus(),
  };
}
