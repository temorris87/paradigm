// Scheduled tasks on a project's Gantt (spec 061): a task under a phase with a length in working
// days, done by you, a person or a role of the project ("Dev 1"), maybe after another task. The
// server works their dates out; this says what the chart, the strip and the dialogs show. Pure.
//
//   MAX_PLAN_DAYS                        260
//   taskFacts(plan, task)                "8 d · Ben Ortiz · after API contract" ("8 d" with a role:
//                                        its chip says who)
//   taskRows(plan, phaseId, today)       the chart's rows for a phase's scheduled tasks
//   roleText(role)                       "Dev 1 · not filled · Fill…" or "QA → Grace Liu"
//   fillText(role)                       "Its 2 tasks move to the person you pick."
//   whoChoices(tree, people, project, plan)   [{ kind: "you" | "person" | "role", id, text, listed }]:
//                                        You, the project's people, its roles (listed), then
//                                        everyone else (not listed, but a typed name still finds them)
//   withAssignee(choices, task)          the choices with the task's own person among them, even a
//                                        trashed one: Who left as it was keeps them on save
//   whoSuggestions(choices)              the Who picker's list: the listed choices' names
//   whoOf(task)                          the Who box's text for a task ("You", a name, a role)
//   resolveWho(text, choices)            { kind: "you" } | { kind: "person" | "role", id, text }
//                                        | { kind: "new", text } (a new role by that name)
//   whoFields(who)                       the API's { assignee_id, role_id, role_name }
//   whoUpdate(task, who)                 Edit Task's Who fields: {} when Who is still the task's own
//                                        (a trashed person's id would be refused), else whoFields
//   whoLine(who)                         the dialog's line under the fields: 'New role "Dev 3"'
//   afterChoices(plan, projectId, selfId)  [[value, text]]: none first, then the project's tasks
//   wouldLoop(plan, taskId, afterId)     whether taskId after afterId would make a loop (afterId's
//                                        chain of After leads back to taskId)
//   planDays(text)                       a whole number 1–260, or throws the dialog's error
//   templateTaskFacts(task, tasks)       a template task's "3 d · Dev 1 · after Fix" ("" unscheduled)
//   templateSchedule({ days, who, after })   a template task dialog's values as the API's
//                                        { plan_days (null: not scheduled), role_name ('' = You),
//                                        after_task_id }; no length: no role or After either
//   templateWouldLoop(template, taskId, afterId)   wouldLoop for a template's tasks (after_task_id)
//   templateRoleNames(template)          the role names its tasks use, for the Who box
//   templateAfterChoices(template, selfId)  [[value, text]]: none, then its scheduled top-level tasks
import { allPeople, peopleOn } from "../people/people-model.js";
import { dayText } from "../ui/dates.js";
import { dayNumber } from "./plan-model.js";

export const MAX_PLAN_DAYS = 260;
export const NO_AFTER = "Nothing: starts with the phase";
// The server's words for a refused loop (paradigm/notes/schedule.py), said before it is asked.
export const LOOP_MESSAGE = "That would make a loop";

export function taskFacts(plan, task) {
  const who = task.role_id ? "" : task.assignee_id ? task.assignee_title || "Someone" : "You";
  const after = task.after_id ? plan.task(task.after_id) : null;
  return [`${task.plan_days} d`, who, after ? `after ${after.title}` : ""].filter(Boolean).join(" · ");
}

export function taskRows(plan, phaseId, today = null) {
  return plan.tasksIn(phaseId).map((task) => {
    const unfilled = Boolean(task.role_id) && !task.role_filled;
    return {
      key: `task:${task.id}`, id: task.id, kind: "task", phaseId, label: task.title, draggable: false,
      start: dayNumber(task.start), end: dayNumber(task.end), done: Boolean(task.done), unfilled,
      note: taskFacts(plan, task), noteTone: "dim",
      role: task.role_id ? { text: task.role_name, filled: Boolean(task.role_filled) } : null,
      follows: task.after_id ? `task:${task.after_id}` : null,
      detail: `${dayText(task.start, { today })} → ${dayText(task.end, { today })}`,
      marks: [],
    };
  });
}

export function roleText(role) {
  return role.person_id ? `${role.name} → ${role.person_title}` : `${role.name} · not filled · Fill…`;
}

export function fillText(role) {
  const n = role.tasks ?? 0;
  if (n === 0) return "It has no tasks yet: ones given it later go to the person you pick.";
  return n === 1 ? "Its 1 task moves to the person you pick." : `Its ${n} tasks move to the person you pick.`;
}

export function whoChoices(tree, people, project, plan) {
  const own = people ? peopleOn(tree, people, project).filter((entry) => !entry.archived).map((entry) => entry.person) : [];
  const ownIds = new Set(own.map((person) => person.id));
  const others = allPeople(tree).filter((person) => !ownIds.has(person.id)).sort((a, b) => a.title.localeCompare(b.title));
  // People not on the project stay out of the picker (spec: "the project's people"), but a typed
  // name still finds them, so it never turns into a new role by mistake.
  return [
    { kind: "you", id: null, text: "You", listed: true },
    ...own.map((person) => ({ kind: "person", id: person.id, text: person.title, listed: true })),
    ...plan.rolesOf(project.id).map((role) => ({ kind: "role", id: role.id, text: role.name, listed: true })),
    ...others.map((person) => ({ kind: "person", id: person.id, text: person.title, listed: false })),
  ];
}

/** The choices with the task's own person kept among them, even one that isn't (trashed, say):
 * Save with Who untouched keeps that person, never makes a role of their name. Unlisted, and
 * ahead of the other people, so the same name typed means them. */
export function withAssignee(choices, task) {
  if (!task?.assignee_id || task.role_id) return choices;
  if (choices.some((each) => each.kind === "person" && each.id === task.assignee_id)) return choices;
  const current = { kind: "person", id: task.assignee_id, text: task.assignee_title ?? "", listed: false };
  const at = choices.findIndex((each) => !each.listed);
  return at < 0 ? [...choices, current] : [...choices.slice(0, at), current, ...choices.slice(at)];
}

export function whoSuggestions(choices) {
  return [...new Set(choices.filter((each) => each.listed).map((each) => each.text))];
}

export function whoOf(task) {
  if (task.role_id) return task.role_name;
  if (task.assignee_id) return task.assignee_title;
  return "You";
}

export function resolveWho(text, choices) {
  const typed = String(text ?? "").trim();
  if (!typed) return { kind: "you" };
  const key = typed.toLowerCase();
  // A role first: "Dev 1" typed means the project's own Dev 1, even if a person shares the name.
  const found = choices.find((each) => each.kind === "role" && each.text.toLowerCase() === key)
    ?? choices.find((each) => each.text.toLowerCase() === key);
  if (found) return found.kind === "you" ? { kind: "you" } : { kind: found.kind, id: found.id, text: found.text };
  return { kind: "new", text: typed };
}

export function whoFields(who) {
  if (who.kind === "person") return { assignee_id: who.id, role_id: null, role_name: null };
  if (who.kind === "role") return { assignee_id: null, role_id: who.id, role_name: null };
  if (who.kind === "new") return { assignee_id: null, role_id: null, role_name: who.text };
  return { assignee_id: null, role_id: null, role_name: null };
}

/** What Save sends for Who: nothing when it still means the task's own assignee, so a person
 * trashed since (whose id the server refuses) stays on the task and the rest still saves. */
export function whoUpdate(task, who) {
  const same = who.kind === "person" ? !task.role_id && task.assignee_id === who.id
    : who.kind === "role" ? task.role_id === who.id
    : who.kind === "you" ? !task.role_id && !task.assignee_id
    : false;
  return same ? {} : whoFields(who);
}

export function whoLine(who) {
  return who.kind === "new" ? `New role "${who.text}"` : "";
}

export function afterChoices(plan, projectId, selfId = null) {
  return [["", NO_AFTER], ...plan.tasksOf(projectId).filter((task) => task.id !== selfId)
    .map((task) => [String(task.id), task.title])];
}

// Checked before saving, so a loop is refused in the dialog without a 409 the browser would log.
export function wouldLoop(plan, taskId, afterId) {
  return leadsBack((id) => plan.task(id)?.after_id ?? null, taskId, afterId);
}

export function templateWouldLoop(template, taskId, afterId) {
  const tasks = new Map(template.items.flatMap((item) => item.tasks ?? []).map((task) => [task.id, task]));
  return leadsBack((id) => tasks.get(id)?.after_task_id ?? null, taskId, afterId);
}

/** Whether following afterOf from afterId reaches taskId (a chain already looped stops). */
function leadsBack(afterOf, taskId, afterId) {
  if (taskId === null || taskId === undefined || !afterId) return false;
  const seen = new Set();
  for (let at = afterId; at && !seen.has(at); at = afterOf(at)) {
    if (at === taskId) return true;
    seen.add(at);
  }
  return false;
}

export function planDays(text) {
  const value = Number(String(text ?? "").trim());
  if (!Number.isInteger(value) || value < 1 || value > MAX_PLAN_DAYS) {
    throw new Error(`Length is a whole number of working days, 1–${MAX_PLAN_DAYS}`);
  }
  return value;
}

export function templateTaskFacts(task, tasks) {
  if (task.plan_days === null || task.plan_days === undefined) return "";
  const after = task.after_task_id ? tasks.find((each) => each.id === task.after_task_id) : null;
  return [`${task.plan_days} d`, task.role_name || "You", after ? `after ${after.title}` : ""].filter(Boolean).join(" · ");
}

export function templateAfterChoices(template, selfId = null) {
  const tasks = template.items.flatMap((item) => (item.tasks ?? [])
    .filter((task) => task.parent_id === null && task.id !== selfId && task.plan_days !== null && task.plan_days !== undefined)
    .map((task) => [String(task.id), `${task.title} (${item.title})`]));
  return [["", NO_AFTER], ...tasks];
}

export function templateSchedule({ days = "", who = "", after = "" }) {
  // No length: not on the chart, so no role or After either (the server refuses them alone).
  if (!String(days ?? "").trim()) return { plan_days: null, role_name: "", after_task_id: null };
  const name = String(who ?? "").trim();
  return {
    plan_days: planDays(days),
    role_name: name.toLowerCase() === "you" ? "" : name,
    after_task_id: after ? Number(after) : null,
  };
}

export function templateRoleNames(template) {
  const names = template.items.flatMap((item) => (item.tasks ?? []).map((task) => task.role_name ?? "")).filter(Boolean);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}
