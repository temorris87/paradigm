// What this browser remembers about the sections on hub pages: which ones are folded, per
// kind of page ("project:notes"). A section folded by default (a person's Archived) is
// remembered both ways. load/save use localStorage and quietly forget when it is off.
// The same store keeps the tab chosen over a grouped task list (spec 065), per hub and section
// ("tab:12:tasks": "late"); a tab that has gone empty stays chosen. A dashboard's tabbed card
// (spec 078) keeps its chosen section the same way, under the card's key
// ("tab:13:projectCard": "latestDecisions"), and folds under it ("project:projectCard").
import { TASK_TABS, isTab } from "../tasks/task-groups.js";

const FOLDS_KEY = "paradigm.hub.folds";

/** { "kind:section": true (folded) | false (open) } */
export function loadFolds() {
  const folds = read(FOLDS_KEY);
  return folds && typeof folds === "object" && !Array.isArray(folds) ? folds : {};
}

export function saveFolds(folds) {
  write(FOLDS_KEY, folds);
}

/** One fold or tab choice, set on the store as it is now: both windows write to it, so a
 *  window's copy from its start would drop the other's choices. Returns the store as saved. */
export function rememberFold(key, value) {
  const folds = { ...loadFolds(), [key]: value };
  saveFolds(folds);
  return folds;
}

export function foldKey(kind, section) {
  return `${kind}:${section.key}`;
}

export function isFolded(folds, kind, section) {
  return folds[foldKey(kind, section)] ?? Boolean(section.folded);
}

export function tabKey(hubId, section) {
  return `tab:${hubId}:${section.key}`;
}

/** The tab remembered over a hub's task section (or tabbed card), or null: none chosen yet, or
 *  a key that is none of tabs (a stored "all" from before All went, spec 074; an old or
 *  renamed section), which opens on the default tab instead. */
export function chosenTab(folds, hubId, section, tabs = TASK_TABS) {
  const key = folds[tabKey(hubId, section)];
  return isTab(key, tabs) ? key : null;
}

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or off: the page just forgets.
  }
}
