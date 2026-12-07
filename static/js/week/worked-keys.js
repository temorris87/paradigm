// THE key table of the Week page's Worked On tab (spec 107). Its key handling and any help
// listing both read it (layout/view-keys.js points the tab at it); nothing else binds keys
// there. Keys typed in a text box or dialog are theirs; keys with Ctrl, Alt or Cmd held are left
// to the browser, and Tab moves the focus on, as everywhere.
export const WORKED_KEYS = [
  { keys: ["j"], action: "down", help: "the next row of the day", hint: "move", label: "j k" },
  { keys: ["k"], action: "up", help: "the row before" },
  { keys: ["h"], action: "left", help: "the day before (the nearest row)", hint: "days", label: "h l" },
  { keys: ["l"], action: "right", help: "the day after (the nearest row)" },
  { keys: ["Enter"], action: "open", help: "open it: a task's page, a note in the note window, a meeting or record", hint: "open" },
  { keys: ["["], action: "previousWeek", help: "the week before", hint: "week", label: "[ ]" },
  { keys: ["]"], action: "nextWeek", help: "the week after" },
  { keys: ["t"], action: "thisWeek", help: "this week", hint: "this week" },
];

const BY_KEY = new Map(WORKED_KEYS.flatMap(({ keys, action }) => keys.map((key) => [key, action])));

/** The action a keydown means on the Worked On tab, or null. */
export function workedAction(event) {
  if (event.ctrlKey || event.altKey || event.metaKey) return null;
  if (event.target?.closest?.("input, select, textarea, dialog, .menu, [contenteditable]")) return null;
  return BY_KEY.get(event.key) ?? null;
}
