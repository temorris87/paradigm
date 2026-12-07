// The note window's \ menu: which lines it shows for a note and the cursor's place, and what a
// key in it means. Pure: leader-menu-view.js draws it, capture-actions.js wires it.
//
//   leaderMenu({ commands, tree, id, mode, place, lineCaptured, taskNotes })
//     commands      NOTE_COMMANDS (commands.js): those with a menu field
//     mode          the editor's ("normal" | "visual"): visual has only the capture lines' keys
//     place         { inTable, inFence } at the cursor (the editor's table and fence test)
//     lineCaptured  the cursor's line has a capture (\u)
//     taskNotes     the editor holds a task's notes: no captures, nothing onNote or notTaskNotes
//   -> [{ id, label, lines: [{ key, words, command, leader? | name? }] }]   groups with lines
//      only; leader: the editor's own key after \ (leaderKey); name: a note command's
//   menuLines(groups)          every line, in order (j k move through them)
//   lineForKey(groups, key)    the line a typed key runs, or null
//
// The capture lines come from the editor's own leader table (editor/keys.js), the others from
// the note commands' menu fields, so ":", the palette and \ never disagree. A line that doesn't
// apply is left out, never greyed.
import { LEADER, NORMAL_KEYS, VISUAL_KEYS } from "../editor/keys.js";
import { hubOf, isDecisionOrQuestion, isMeeting } from "./hub-groups.js";

// The groups in order; a command group's lines in the order of its keys.
export const LEADER_GROUPS = [
  { id: "capture", label: "Capture" },
  { id: "insert", label: "Insert", keys: ["D", "T", "p", "m", "n"] },
  { id: "note", label: "This Note", keys: ["a", "w", "s", "c", "e"] },
];

// menu.when -> whether the line shows.
const SHOWN_WHEN = {
  hub: ({ tree, id, hasNote }) => hasNote && Boolean(hubOf(tree, id)),
  meeting: ({ tree, id, hasNote }) => hasNote && isMeeting(tree, id),
  record: ({ tree, id, hasNote }) => hasNote && isDecisionOrQuestion(tree, id),
  table: ({ place }) => Boolean(place.inTable),
  notTable: ({ place }) => !place.inTable && !place.inFence,
};

export function leaderMenu({ commands, tree, id, mode = "normal", place = {}, lineCaptured = false, taskNotes = false }) {
  const hasNote = !taskNotes && id !== null && id !== undefined && Boolean(tree?.has(id));
  const here = { tree, id, place, hasNote };
  const shown = (command) => command.menu && (!command.onNote || here.hasNote)
    && !(taskNotes && (command.onNote || command.notTaskNotes))
    && (!command.menu.when || Boolean(SHOWN_WHEN[command.menu.when]?.(here)));
  const usable = commands.filter(shown);
  const groups = LEADER_GROUPS.map((group) => ({
    id: group.id,
    label: group.label,
    // A task's notes capture nothing: captures are a note's (108).
    lines: group.id !== "capture" ? commandLines(usable, group) : taskNotes ? [] : captureLines(mode, lineCaptured),
  }));
  return groups.filter((group) => group.lines.length > 0);
}

export function menuLines(groups) {
  return groups.flatMap((group) => group.lines);
}

export function lineForKey(groups, key) {
  return menuLines(groups).find((line) => line.key === key) ?? null;
}

function captureLines(mode, lineCaptured) {
  const table = mode === "visual" ? VISUAL_KEYS : NORMAL_KEYS;
  return table.filter((entry) => entry.keys.startsWith(LEADER) && entry.words)
    .filter((entry) => entry.name !== "uncapture" || lineCaptured)
    .map((entry) => ({ key: entry.keys.slice(LEADER.length), words: entry.words, command: entry.keys, leader: true }));
}

function commandLines(usable, group) {
  return usable.filter((command) => command.menu.group === group.id)
    .sort((one, two) => group.keys.indexOf(one.menu.key) - group.keys.indexOf(two.menu.key))
    .map((command) => ({ key: command.menu.key, words: command.menu.words ?? command.label, command: `:${command.name}`, name: command.name }));
}
