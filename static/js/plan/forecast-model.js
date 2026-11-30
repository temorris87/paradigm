// When a project's work ends (the forecast) against its target: the Due when set, else its last
// milestone not done (spec 081). The ends are the server's, as GET /api/plan gives them: only the
// open steps' latest end is read here, nothing is scheduled again. Pure.
//
//   workEnd(plan, projectId)          the latest end among the project's open step tasks, or ""
//   phaseWorkEnd(plan, phaseId)       the same within one phase, or ""
//   targetOf(tree, plan, project)     { kind: "due" | "milestone", day, label, id } or null
//   forecastOf(tree, plan, project)   { end, target, late, spare } or null (no open step):
//                                     late / spare in working days (0 with no target)
//   forecastChip(forecast)            { text, tone }: "9 working days late" (danger), "3 d spare"
//                                     (caution at 3 or less, else success); null with no target
//   forecastText(forecast, today)     "Work ends Thu 24 Dec · Go-live Fri 11 Dec" (no target:
//                                     "Work ends Thu 24 Dec")
//   laterText(n)                      "work ends 9 working days later"
//   missedBy(plan, day, end)          working days the work ends after a day, 0 when not after
//   dueForecast(plan, project, today) "~ Thu 24 Dec (forecast)" with no Due and a forecast, or ""
import { dayText } from "../ui/dates.js";
import { milestonesOf } from "./plan-model.js";

// At this many spare days or fewer the chip turns caution, as the last phase's slack does.
const SPARE_WARN = 3;

/** The latest end among tasks not done: a done step's work is finished. */
function latestOpenEnd(tasks) {
  return tasks.filter((task) => !task.done && task.end).reduce((last, task) => (task.end > last ? task.end : last), "");
}

export function workEnd(plan, projectId) {
  return plan ? latestOpenEnd(plan.tasksOf(projectId)) : "";
}

export function phaseWorkEnd(plan, phaseId) {
  return plan ? latestOpenEnd(plan.tasksIn(phaseId)) : "";
}

export function targetOf(tree, plan, project) {
  if (project.due) return { kind: "due", day: project.due, label: "Due", id: project.id };
  // A reached milestone is no longer a target; on a tie the last in milestonesOf's order wins.
  const open = milestonesOf(tree, plan, project.id).filter((entry) => !entry.milestone.done_day);
  const last = open.reduce((best, entry) => (!best || entry.milestone.day >= best.milestone.day ? entry : best), null);
  return last ? { kind: "milestone", day: last.milestone.day, label: last.note.title, id: last.note.id } : null;
}

export function forecastOf(tree, plan, project) {
  const end = workEnd(plan, project.id);
  if (!end) return null;
  const target = targetOf(tree, plan, project);
  if (!target) return { end, target: null, late: 0, spare: 0 };
  const late = missedBy(plan, target.day, end);
  return { end, target, late, spare: late > 0 ? 0 : Math.max(0, plan.workingDaysBetween(end, target.day)) };
}

export function forecastChip(forecast) {
  if (!forecast?.target) return null;
  if (forecast.late > 0) return { text: `${forecast.late} working day${forecast.late === 1 ? "" : "s"} late`, tone: "danger" };
  return { text: `${forecast.spare} d spare`, tone: forecast.spare <= SPARE_WARN ? "caution" : "success" };
}

export function forecastText(forecast, today = null) {
  if (!forecast) return "";
  const ends = `Work ends ${dayText(forecast.end, { today })}`;
  return forecast.target ? `${ends} · ${forecast.target.label} ${dayText(forecast.target.day, { today })}` : ends;
}

export function laterText(n) {
  return `work ends ${n} working day${n === 1 ? "" : "s"} later`;
}

export function missedBy(plan, day, end) {
  if (!day || !end || end <= day) return 0;
  return Math.max(0, plan.workingDaysBetween(day, end));
}

export function dueForecast(plan, project, today = null) {
  if (project.due) return "";
  const end = workEnd(plan, project.id);
  return end ? `~ ${dayText(end, { today })} (forecast)` : "";
}
