// A result kept per set of keys, so the same lists are built once per draw, not once per card,
// person or meeting. Object keys (the tree, the tasks, the records) are held weakly: each
// refresh makes new ones and never changes them, so a new refresh is a new key and the old
// results go with the old lists. Primitive keys (an id, a kind) are held under them. Pure.
//
//   const cache = new WeakMap();
//   memoised(cache, [tree, tasks], () => build(tree, tasks))   built on the first call only
//   frozenList(list)          the list and each entry in it frozen: a shared result a caller
//                             must copy before it sorts or edits it
//   groupedBy(list, keyOf)    Map key -> [item] in the list's order, each group frozen

// Stands for a missing list (no tasks yet, say), so it can still be a key.
const NONE = Object.freeze({});

const isObject = (key) => (typeof key === "object" && key !== null) || typeof key === "function";

function level() {
  return { weak: new WeakMap(), strong: new Map(), done: false, value: undefined };
}

function child(at, key) {
  const slot = key ?? NONE;
  const map = isObject(slot) ? at.weak : at.strong;
  if (!map.has(slot)) map.set(slot, level());
  return map.get(slot);
}

export function memoised(cache, keys, build) {
  const [first, ...rest] = keys;
  const root = first ?? NONE;
  if (!cache.has(root)) cache.set(root, level());
  let at = cache.get(root);
  for (const key of rest) at = child(at, key);
  if (!at.done) {
    at.value = build();
    at.done = true;
  }
  return at.value;
}

export function frozenList(list) {
  for (const entry of list) if (isObject(entry)) Object.freeze(entry);
  return Object.freeze(list);
}

/** Map key -> frozen [item], each group in the list's order. */
export function groupedBy(list, keyOf) {
  const groups = new Map();
  for (const item of list) {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  for (const group of groups.values()) Object.freeze(group);
  return groups;
}
