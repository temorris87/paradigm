// THE key table of a Gantt chart (a project's or an area's, a plan template's). The chart's
// key handling and any help listing both read it; nothing else binds keys there. Keys with
// Ctrl, Alt or Cmd held are left to the browser, and Tab moves the focus on, as everywhere.
import { keyReader } from "../ui/key-sequence.js";

export const GANTT_KEYS = [
  { keys: ["j", "ArrowDown"], action: "next", help: "next row", hint: "move", label: "j k" },
  { keys: ["k", "ArrowUp"], action: "previous", help: "previous row" },
  { keys: ["gg", "Home"], action: "first", help: "first row" },
  { keys: ["G", "End"], action: "last", help: "last row" },
  { keys: ["Enter"], action: "open", help: "open the row: a phase or milestone's note, a task's page, a project's dashboard", hint: "open" },
  { keys: ["e"], action: "edit", help: "Edit dates…; on a step row Edit Task (its days and who), on a story's row Edit Story", hint: "edit dates" },
  { keys: ["E"], action: "editStory", help: "Edit Story (also a click on the story's name)" },
  { keys: ["J"], action: "moveStoryDown", help: "move the story down the priority (dates follow)" },
  { keys: ["K"], action: "moveStoryUp", help: "move the story up the priority" },
  { keys: [" "], action: "done", help: "mark a milestone done, or not done", hint: "done" },
  { keys: ["t"], action: "history", help: "Date History (in a window); on a task row, its page's history" },
  { keys: ["c"], action: "scopeCreep", help: "Scope Creep (in a window): the dates moved since the scope was finalized" },
  { keys: ["p"], action: "newPhase", help: "+ Phase", hint: "phase" },
  { keys: ["m"], action: "newMilestone", help: "+ Milestone (in the chosen phase, if one is)", hint: "milestone" },
  { keys: ["P"], action: "pasteStories", help: "Paste Stories: add or update stories from a pasted list (a preview first when the plan has some)" },
  { keys: ["a"], action: "addStory", help: "Add Story: a user story with its steps in the chosen row's phase (or the first); on a plan template, + Task", hint: "story" },
];

const read = keyReader(GANTT_KEYS);

/** The action a keydown means on a chart ("pending" partway through gg), or null. */
export function ganttAction(event) {
  return read(event);
}
