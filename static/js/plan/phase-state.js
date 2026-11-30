// A phase as its card and its dashboard show it: its state (done, late, current, upcoming),
// which week of it today is, its dates, tasks, next milestone and slip, and the phases on either
// side of it in its project. Pure.
//
//   phaseState(phase, today)                "done" (done_day set) | "late" (not done, ended before
//                                           today) | "current" (start <= today <= end) | "upcoming"
//   phaseWeek(phase, today)                 { week, weeks }: today's week of it, counted from its start
//   phaseChip(phase, today)                 { text, tone, state }: "Done" success, "Current · week 2 of 3"
//                                           info, "Upcoming" neutral, "Late" danger
//   phaseDates(phase, today)                "Mon 23 Nov – Fri 4 Dec"
//   phaseShortDates(phase, today)           the Phases strip's pill: "9–20 Nov", "23 Nov – 4 Dec" (no
//                                           weekdays; the year only when not this year)
//   phaseTasks(phase, counted?)             { done, total } (the API's counts; else counted from the
//                                           tasks: { done, total })
//   phaseTaskEntries(tree, tasks, plan, id) the tasks a phase lists and counts: on the phase note and
//                                           its milestones (not its other notes), as tasksOn's entries
//   phaseTasksText(counts)                  "Tasks 3/7"
//   phaseSlip(plan, id)                     { text, later }: "+2 d, moved 1×" (later: it moved past its
//                                           first end) or "on time"
//   phaseMilestone(tree, plan, id, today)   { text, done } the next milestone ("Next: API frozen · Wed 2 Dec"),
//                                           else the last one reached ("API frozen · Wed 2 Dec ✓"), or null
//   phaseSlipShort(plan, id)                "+2 d" when it moved later, else "" (the pill's slip)
//   phaseCards(tree, plan, projectId, today, counted?)   a card per phase, in date order: its
//                                           texts, its pill's (short, slipShort) and tooltip (tip:
//                                           "Build: +2 d, moved 1× · Next: API frozen · Wed 2 Dec ·
//                                           Enter opens")
//   phasesSummary(cards)                    "3 · Build is current" (the Phases card's heading)
//   neighbourPhases(tree, plan, id)         { project, previous, next } (notes, or null)
import { dayText } from "../ui/dates.js";
import { daysBetween, milestonesOf, phasesOf, slipOf, slipText } from "./plan-model.js";
import { tasksIn } from "../tasks/tasks-model.js";

const CHIPS = {
  done: { text: "Done", tone: "success" },
  late: { text: "Late", tone: "danger" },
  current: { text: "Current", tone: "info" },
  upcoming: { text: "Upcoming", tone: "neutral" },
};

export function phaseState(phase, today) {
  if (phase.done_day) return "done";
  if (phase.end < today) return "late";
  if (phase.start <= today) return "current";
  return "upcoming";
}

export function phaseWeek(phase, today) {
  const weeks = Math.max(1, Math.ceil((daysBetween(phase.start, phase.end) + 1) / 7));
  const into = Math.max(0, daysBetween(phase.start, today));
  return { week: Math.min(weeks, Math.floor(into / 7) + 1), weeks };
}

export function phaseChip(phase, today) {
  const state = phaseState(phase, today);
  const { text, tone } = CHIPS[state];
  if (state !== "current") return { text, tone, state };
  const { week, weeks } = phaseWeek(phase, today);
  return { text: `${text} · week ${week} of ${weeks}`, tone, state };
}

export function phaseDates(phase, today) {
  return `${dayText(phase.start, { today })} – ${dayText(phase.end, { today })}`;
}

export function phaseShortDates(phase, today) {
  const [start, end] = [phase.start, phase.end].map((day) => String(day ?? "").split("-").map(Number));
  if (start.length !== 3 || end.length !== 3 || start.some(Number.isNaN) || end.some(Number.isNaN)) return phaseDates(phase, today);
  const endText = dayText(phase.end, { today, weekday: false });
  if (start[0] === end[0] && start[1] === end[1]) return `${start[2]}–${endText}`;
  return `${dayText(phase.start, { today, weekday: false })} – ${endText}`;
}

export function phaseTasks(phase, counted = null) {
  if (Number.isInteger(phase.tasks_total)) return { done: phase.tasks_done ?? 0, total: phase.tasks_total };
  return counted ?? { done: 0, total: 0 };
}

export function phaseTaskEntries(tree, tasks, plan, id) {
  // The same scope as the API's tasks_done/tasks_total, so the list and its counts agree.
  const notes = new Set([id, ...milestonesOf(tree, plan, id).map(({ note }) => note.id)]);
  return tasksIn(tree, tasks, notes);
}

export function phaseTasksText({ done, total }) {
  return `Tasks ${done}/${total}`;
}

export function phaseSlip(plan, id) {
  const slip = slipOf(plan, id);
  return slip.moves ? { text: slipText(slip), later: slip.days > 0 } : { text: "on time", later: false };
}

export function phaseSlipShort(plan, id) {
  const slip = slipOf(plan, id);
  return slip.moves && slip.days > 0 ? `+${slip.days} d` : "";
}

export function phaseMilestone(tree, plan, id, today) {
  const milestones = milestonesOf(tree, plan, id);
  const next = milestones.find(({ milestone }) => !milestone.done_day);
  if (next) return { text: `Next: ${next.note.title} · ${dayText(next.milestone.day, { today })}`, done: false };
  const reached = milestones.filter(({ milestone }) => milestone.done_day)
    .sort((a, b) => a.milestone.done_day.localeCompare(b.milestone.done_day)).at(-1);
  return reached ? { text: `${reached.note.title} · ${dayText(reached.milestone.done_day, { today })} ✓`, done: true } : null;
}

/** counted(note): the tasks under a phase, for when the plan carries no counts. */
export function phaseCards(tree, plan, projectId, today, counted = () => null) {
  return phasesOf(tree, plan, projectId).map(({ note, phase }) => {
    const chip = phaseChip(phase, today);
    const milestone = phaseMilestone(tree, plan, note.id, today);
    const slip = phaseSlip(plan, note.id);
    return {
      id: note.id, title: note.title, state: chip.state, chip: { text: chip.text, tone: chip.tone },
      dates: phaseDates(phase, today), short: phaseShortDates(phase, today), tasks: phaseTasksText(phaseTasks(phase, counted(note))),
      milestone, slip, slipShort: phaseSlipShort(plan, note.id),
      tip: `${note.title}: ${[slip.text, milestone?.text, "Enter opens"].filter(Boolean).join(" · ")}`,
      current: chip.state === "current",
    };
  });
}

export function phasesSummary(cards) {
  const current = cards.find((card) => card.current);
  return [String(cards.length), current ? `${current.title} is current` : ""].filter(Boolean).join(" · ");
}

export function neighbourPhases(tree, plan, id) {
  const projectId = tree.parentId(id);
  const project = projectId === null ? null : tree.get(projectId) ?? null;
  const phases = project ? phasesOf(tree, plan, project.id).map((entry) => entry.note) : [];
  const at = phases.findIndex((note) => note.id === id);
  return { project, previous: at > 0 ? phases[at - 1] : null, next: at >= 0 && at < phases.length - 1 ? phases[at + 1] : null };
}
