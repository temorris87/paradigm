// [[ completion in the note window's editor (spec 104): note and task titles for the unclosed
// [[ before the cursor. A context source for <pd-editor> (editor.contextCompletion); notes/app.js
// chains it after Mermaid's, which answers only inside its fence. Pure.
//
//   openLinkAt(lines, row, col)        { query, start } of the unclosed [[ on the cursor's line
//                                      (query: the text after it up to the cursor, spaces
//                                      included); null with none, after its ]], in a code fence,
//                                      or once a "#" or "|" is typed
//   linkItems(tree, tasks)             [{ title, detail, kind: "note" | "task" }]: every note
//                                      (detail: where it is) and every task whose note is in the
//                                      tree (detail: "Task · {hub}", " · Done"); per (tree, tasks)
//   rankTitles(items, query, max?)     the items whose title has the query, case ignored: those
//                                      it starts first, then a word in it, then anywhere; on a
//                                      tie notes before tasks, then shorter titles; at most max
//   linkCompletion(context, items)     context: { lines, row, col } -> { replace, items: [{ label,
//                                      detail, insert }] } or null; insert is "Title]]", or just
//                                      "Title" when "]]" follows the cursor already
import { fenceStateAt } from "../editor/markdown-tokens.js";
import { groupOf, hubOf, topNoteOf } from "./hub-groups.js";
import { memoised } from "./memo.js";
import { noteCrumb } from "./task-items.js";

export const MAX_LINKS = 12;
const OPEN = "[[";
const CLOSE = "]]";
// CommonMark's fences, as the renderer and Mermaid read them: up to 3 spaces before the opener,
// and a closer of the same character, at least as long, with nothing after it.
const FENCE_OPENER = /^ {0,3}(`{3,}|~{3,})/;

export function openLinkAt(lines, row, col) {
  const line = String(lines[row] ?? "");
  const before = line.slice(0, col);
  const at = before.lastIndexOf(OPEN);
  if (at < 0) return null;
  const query = before.slice(at + OPEN.length);
  if (/[\]|#[]/.test(query)) return null;
  if (inCodeFence(lines, row) || fenceStateAt(lines, row) === "math") return null;
  return { query, start: at + OPEN.length };
}

/** True when line `row` is a fence line or inside a fenced code block. */
function inCodeFence(lines, row) {
  let fence = null;
  for (let index = 0; index <= row && index < lines.length; index += 1) {
    const text = String(lines[index] ?? "");
    if (!fence) {
      const found = FENCE_OPENER.exec(text);
      if (found) fence = found[1];
      if (index === row) return Boolean(found);
      continue;
    }
    if (index === row) return true;
    const closes = new RegExp(`^ {0,3}${fence[0] === "`" ? "`" : "~"}{${fence.length},}\\s*$`).test(text);
    if (closes) fence = null;
  }
  return false;
}

const itemsMemo = new WeakMap();

export function linkItems(tree, tasks) {
  return memoised(itemsMemo, [tree, tasks], () => buildItems(tree, tasks));
}

function buildItems(tree, tasks) {
  const items = [];
  const seen = new Set();
  for (const note of tree.inOrder()) {
    const parent = tree.parentId(note.id);
    const detail = parent === null ? groupOf(tree, note.id)?.heading ?? "" : noteCrumb(tree, parent);
    // A weekly meeting's many notes are one title to link to.
    const key = `${note.title}\u0000${detail}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ title: note.title, detail, kind: "note" });
  }
  for (const task of tasks?.all?.() ?? []) {
    if (!tree.has(task.note_id) || !task.title) continue;
    const hub = hubOf(tree, task.note_id) ?? topNoteOf(tree, task.note_id);
    items.push({ title: task.title, detail: ["Task", hub?.title, task.done ? "Done" : ""].filter(Boolean).join(" · "), kind: "task" });
  }
  return Object.freeze(items);
}

export function rankTitles(items, query, max = MAX_LINKS) {
  const wanted = String(query ?? "").toLowerCase();
  const ranked = [];
  for (const item of items) {
    const rank = matchRank(item.title.toLowerCase(), wanted);
    if (rank !== null) ranked.push({ item, rank });
  }
  return ranked.sort((a, b) => a.rank - b.rank || Number(a.item.kind === "task") - Number(b.item.kind === "task")
    || a.item.title.length - b.item.title.length || a.item.title.localeCompare(b.item.title))
    .slice(0, max).map(({ item }) => item);
}

/** 0: the title starts with it; 1: a word in it does; 2: it is anywhere; null: not at all. */
function matchRank(title, wanted) {
  if (title.startsWith(wanted)) return 0;
  const at = title.indexOf(wanted);
  if (at < 0) return null;
  for (let from = at; from >= 0; from = title.indexOf(wanted, from + 1)) {
    if (!/[\p{L}\p{N}]/u.test(title[from - 1])) return 1;
  }
  return 2;
}

export function linkCompletion({ lines, row, col }, items) {
  const open = openLinkAt(lines, row, col);
  if (!open) return null;
  const closed = String(lines[row] ?? "").slice(col).startsWith(CLOSE);
  const found = rankTitles(items, open.query).filter((item) => item.title !== open.query || !closed);
  if (!found.length) return null;
  return {
    replace: open.query.length,
    items: found.map((item) => ({ label: item.title, detail: item.detail, insert: closed ? item.title : `${item.title}${CLOSE}` })),
  };
}
