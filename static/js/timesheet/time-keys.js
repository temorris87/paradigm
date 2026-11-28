// THE key table of the timesheet window. Its key handling and any help listing both read it;
// nothing else binds keys there. Keys typed in a text box or dialog are theirs; keys with Ctrl,
// Alt or Cmd held are left to the browser, and Tab moves the focus on, as everywhere.
export const TIME_KEYS = [
  // h l no longer change the week (Tyson, 2026-11-28): h goes into the sidebar, as on every page.
  { keys: ["["], action: "previousWeek", help: "the week before", hint: "week", label: "[ ]" },
  { keys: ["]"], action: "nextWeek", help: "the week after" },
  { keys: ["h"], action: "sidebar", help: "into the sidebar, on the lit link (l comes back)", hint: "sidebar" },
  { keys: ["t"], action: "thisWeek", help: "this week", hint: "this week" },
  { keys: ["c"], action: "copy", help: "copy the grid", hint: "copy the grid" },
];

const BY_KEY = new Map(TIME_KEYS.flatMap(({ keys, action }) => keys.map((key) => [key, action])));

export function timeAction(event) {
  if (event.ctrlKey || event.altKey || event.metaKey) return null;
  if (event.target?.closest?.("input, select, textarea, dialog, .menu, summary, button")) return null;
  return BY_KEY.get(event.key) ?? null;
}
