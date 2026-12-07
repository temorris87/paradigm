// A tree's notes by title, built once per tree, so resolving a link looks titles up instead of
// scanning every note (resolve.js). Pure.
//
//   titleIndex(tree).under(parentId, title)   the notes under parentId (null: the top level)
//                                             with that title, in the tree's order
//   titleIndex(tree).anywhere(title)          { live, archived }: every note with that title
//   taskTitleIndex(tree, tasks).find(title)   the tasks with that title whose note is in the
//                                             tree (a trashed note's are not), in id order
//
// Trees never change once built (a change builds a new one), so the index is kept per tree in
// a WeakMap and goes when the tree does; the task index likewise per (tree, tasks).
import { isArchived } from "./hub-groups.js";
import { memoised } from "./memo.js";
import { titleKey } from "./titles.js";

const indexes = new WeakMap();

export function titleIndex(tree) {
  let index = indexes.get(tree);
  if (!index) {
    index = new TitleIndex(tree);
    indexes.set(tree, index);
  }
  return index;
}

const NONE = Object.freeze([]);
const NOWHERE = Object.freeze({ live: NONE, archived: NONE });

class TitleIndex {
  constructor(tree) {
    this.byParent = new Map();
    this.all = new Map();
    // Walking each parent's children keeps the tree's order (by title, then id) in every list.
    for (const [parent, kids] of tree.kids) {
      const keyed = new Map();
      for (const note of kids) push(keyed, titleKey(note.title), note);
      this.byParent.set(parent, keyed);
    }
    for (const note of tree.notes.values()) {
      const key = titleKey(note.title);
      if (!this.all.has(key)) this.all.set(key, { live: [], archived: [] });
      this.all.get(key)[isArchived(tree, note.id) ? "archived" : "live"].push(note);
    }
  }

  under(parentId, title) {
    return this.byParent.get(parentId ?? null)?.get(titleKey(title)) ?? NONE;
  }

  anywhere(title) {
    return this.all.get(titleKey(title)) ?? NOWHERE;
  }
}

function push(map, key, value) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const taskIndexes = new WeakMap();

export function taskTitleIndex(tree, tasks) {
  return memoised(taskIndexes, [tree, tasks], () => new TaskTitleIndex(tree, tasks));
}

class TaskTitleIndex {
  constructor(tree, tasks) {
    this.all = new Map();
    const list = (tasks?.all?.() ?? []).filter((task) => tree.has(task.note_id)).sort((a, b) => a.id - b.id);
    for (const task of list) push(this.all, titleKey(task.title ?? ""), task);
  }

  find(title) {
    return this.all.get(titleKey(title)) ?? NONE;
  }
}
