// What this browser remembers about the sections on hub pages: the tab chosen over a grouped
// task list (spec 065), per hub and section ("tab:12:tasks": "late"); a tab that has gone empty
// stays chosen. A dashboard's tabbed card (spec 078) keeps its chosen section the same way, under
// the card's key ("tab:13:projectCard": "latestDecisions"). load/save use localStorage and
// quietly forget when it is off.
// The store once kept folded sections too ("project:notes": true); sections no longer fold
// (spec 093), so those entries are dropped on load and gone from the store at the next write.
import { TASK_TABS, isTab } from "../tasks/task-groups.js";

const FOLDS_KEY = "paradigm.hub.folds";
const TAB_PREFIX = "tab:";

/** { "tab:hubId:section": tab key }: the tab choices alone, an old fold dropped. */
export function loadTabChoices() {
  const stored = read(FOLDS_KEY);
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
  return Object.fromEntries(Object.entries(stored).filter(([key]) => key.startsWith(TAB_PREFIX)));
}

/** One tab choice, set on the store as it is now: both windows write to it, so a window's copy
 *  from its start would drop the other's choices. Returns the store as saved. */
export function rememberTab(key, value) {
  const choices = { ...loadTabChoices(), [key]: value };
  write(FOLDS_KEY, choices);
  return choices;
}

export function tabKey(hubId, section) {
  return `${TAB_PREFIX}${hubId}:${section.key}`;
}

/** The tab remembered over a hub's task section (or tabbed card), or null: none chosen yet, or
 *  a key that is none of tabs (a stored "all" from before All went, spec 074; an old or
 *  renamed section), which opens on the default tab instead. */
export function chosenTab(choices, hubId, section, tabs = TASK_TABS) {
  const key = choices[tabKey(hubId, section)];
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
