// Tasks as the palette lists them (spec 104): every live task, done ones and subtasks too, with
// where its note is. Pure.
//
//   noteCrumb(tree, id)              "Projects › Acme › Kickoff": the note's group, the notes
//                                    above it and its own title
//   taskItems(tree, tasks, today?)   [{ id, title, crumb, detail, done, doneDay }]: every task
//                                    whose note is in the tree; detail "subtask of {parent} ·
//                                    {crumb}", then " · Done {Mon 7 Dec}" once done
//   matchTasks(items, query, max?)   the items with every typed word in the title or crumb:
//                                    title matches first, then open before done, then the most
//                                    recent (done: done_day; open: id); at most max (20)
import { groupOf } from "./hub-groups.js";
import { dayText } from "../ui/dates.js";

export const MAX_TASKS = 20;

export function noteCrumb(tree, id) {
  if (!tree.has(id)) return "";
  const above = tree.ancestors(id).reverse().map((each) => tree.get(each).title);
  return [groupOf(tree, id).heading, ...above, tree.get(id).title].filter(Boolean).join(" › ");
}

export function taskItems(tree, tasks, today = new Date()) {
  return (tasks?.all?.() ?? []).filter((task) => tree.has(task.note_id)).map((task) => {
    const crumb = noteCrumb(tree, task.note_id);
    const parent = task.parent_id === null || task.parent_id === undefined ? null : tasks.get(task.parent_id);
    const done = Boolean(task.done);
    const detail = [parent ? `subtask of ${parent.title}` : "", crumb].filter(Boolean).join(" · ")
      + (done ? ` · Done${task.done_day ? ` ${dayText(task.done_day, { today })}` : ""}` : "");
    return { id: task.id, title: task.title ?? "", crumb, detail, done, doneDay: String(task.done_day ?? "") };
  });
}

export function matchTasks(items, query, max = MAX_TASKS) {
  const words = String(query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const found = [];
  for (const item of items) {
    const title = item.title.toLowerCase();
    const all = `${title} ${item.crumb.toLowerCase()}`;
    if (!words.every((word) => all.includes(word))) continue;
    found.push({ item, inTitle: words.every((word) => title.includes(word)) });
  }
  return found.sort((a, b) => Number(b.inTitle) - Number(a.inTitle) || newerFirst(a.item, b.item))
    .slice(0, max).map(({ item }) => item);
}

function newerFirst(a, b) {
  if (a.done !== b.done) return Number(a.done) - Number(b.done);
  if (a.done) return b.doneDay.localeCompare(a.doneDay) || b.id - a.id;
  return b.id - a.id;
}
