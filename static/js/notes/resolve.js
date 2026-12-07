// Which note a [[wiki link]] (or :e, :parent) names, seen from the note it is written in. Pure.
//
// "Name" finds the nearest note called that: the current note's children, then its
// siblings, then the siblings of each ancestor up to the top level; failing all of those, a
// note with that title anywhere, if there is only one (live notes counted before archived ones). "A/B" finds A that way, then B under
// it. "/A/B" starts at the top level. Meetings, decisions and questions may share a title
// with their siblings (a weekly meeting): among those a plain note wins, then the one made
// last.
//
// resolveLink(tree, fromId, text) ->
//   { note }                                       found
//   { note: null, reason, create: { parentId, title } | null }
// create says where a note made from this link goes: beside the current note for "Name",
// under A for "A/B" (when A exists), at the top for "/Name". It is null when the link is
// ambiguous or more than its last part is missing.
//
// resolveTarget(tree, tasks, fromId, text) -> resolveLink's answer, or { note: null, task }
// when no note has that name (live or archived) but a task's title is it (spec 104): a task
// on the linking note's hub first, then anywhere (exact case first within each, as for notes);
// open before done; then the newest. Tasks on notes not in the tree (trashed) and
// removed ones are never reached.
import { isRecordKind, topNoteOf } from "./hub-groups.js";
import { taskTitleIndex, titleIndex } from "./title-index.js";
import { normalTitle } from "./titles.js";

export function resolveLink(tree, fromId, text) {
  const raw = String(text ?? "").trim();
  const absolute = raw.startsWith("/");
  const parts = raw.split("/").map(normalTitle);
  if (absolute) parts.shift();
  if (parts.length === 0 || parts.some((part) => part === "")) return missing("bad", null);

  const titles = titleIndex(tree);
  const [first, ...rest] = parts;
  let note;
  if (absolute) {
    note = pick(titles.under(null, first), first);
    if (!note) return missing("none", rest.length ? null : { parentId: null, title: first });
  } else {
    const found = nearest(tree, titles, fromId, first);
    if (found.ambiguous) return missing("ambiguous", null);
    note = found.note;
    const besideHere = tree.has(fromId) ? tree.parentId(fromId) : null;
    if (!note) return missing("none", rest.length ? null : { parentId: besideHere, title: first });
  }
  for (const [index, title] of rest.entries()) {
    const child = pick(titles.under(note.id, title), title);
    if (!child) return missing("none", index === rest.length - 1 ? { parentId: note.id, title } : null);
    note = child;
  }
  return { note };
}

export function resolveTarget(tree, tasks, fromId, text) {
  const found = resolveLink(tree, fromId, text);
  if (found.note || found.reason !== "none" || !tasks) return found;
  const task = taskNamed(tree, tasks, fromId, text);
  return task ? { note: null, task } : found;
}

function taskNamed(tree, tasks, fromId, text) {
  const title = normalTitle(String(text ?? "").trim());
  const matches = taskTitleIndex(tree, tasks).find(title);
  if (!matches.length) return null;
  const home = topNoteOf(tree, fromId)?.id ?? null;
  const rank = (task) => [home !== null && topNoteOf(tree, task.note_id)?.id === home ? 0 : 1,
    normalTitle(task.title) === title ? 0 : 1, task.done ? 1 : 0, -task.id];
  const before = (a, b) => {
    const [x, y] = [rank(a), rank(b)];
    for (const [index, value] of x.entries()) if (value !== y[index]) return value - y[index];
    return 0;
  };
  return [...matches].sort(before)[0];
}

function nearest(tree, titles, fromId, title) {
  if (tree.has(fromId)) {
    // The scopes in turn: its children, its siblings, then each ancestor's siblings.
    const parents = [fromId, tree.parentId(fromId), ...tree.ancestors(fromId).map((id) => tree.parentId(id))];
    for (const parent of parents) {
      const note = pickShared(titles.under(parent, title), title);
      if (note) return { note };
    }
  } else {
    const note = pick(titles.under(null, title), title);
    if (note) return { note };
  }
  // An archived note with the same title as a live one doesn't make the link ambiguous.
  const { live, archived } = titles.anywhere(title);
  const anywhere = live.length ? live : archived;
  if (anywhere.length > 1) return { note: null, ambiguous: true };
  return { note: anywhere[0] ?? null };
}

/** Among notes sharing a title (titleKey): exact case first, as NoteTree.pick. */
function pick(matches, title) {
  return matches.find((note) => note.title === title) ?? matches[0] ?? null;
}

function pickShared(matches, title) {
  if (matches.length < 2) return pick(matches, title);
  const plain = matches.filter((note) => !isRecordKind(note.kind));
  if (plain.length) return pick(plain, title);
  return matches.reduce((last, note) => (note.id > last.id ? note : last));
}

function missing(reason, create) {
  return { note: null, reason, create };
}

/** "Name#Heading" -> { link: "Name", heading: "Heading" } (the editor's link detail.target). */
export function splitTarget(target) {
  const at = String(target).indexOf("#");
  if (at < 0) return { link: String(target).trim(), heading: "" };
  return { link: target.slice(0, at).trim(), heading: target.slice(at + 1).trim() };
}
