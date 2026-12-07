// A tree's notes by title, built once per tree, so resolving a link looks titles up instead of
// scanning every note (resolve.js). Pure.
//
//   titleIndex(tree).under(parentId, title)   the notes under parentId (null: the top level)
//                                             with that title, in the tree's order
//   titleIndex(tree).anywhere(title)          { live, archived }: every note with that title
//
// Trees never change once built (a change builds a new one), so the index is kept per tree in
// a WeakMap and goes when the tree does.
import { isArchived } from "./hub-groups.js";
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
