// The forecast against the target (spec 081): when the open steps' work ends, the Due or the
// last open milestone, late and spare in working days, the head's chip and words.
import { dueForecast, forecastChip, forecastOf, forecastText, laterText, missedBy, phaseWorkEnd, targetOf, workEnd }
  from "../../static/js/plan/forecast-model.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const T = "2026-11-21T12:00:00.000Z";
const TODAY = "2026-11-29";
const notes = (due = "", extra = []) => new NoteTree([
  { id: 1, parent_id: null, title: "Self-service returns", kind: "project", status: "active", due, updated_at: T },
  { id: 2, parent_id: 1, title: "Build", kind: "phase", updated_at: T },
  { id: 3, parent_id: 2, title: "Go-live", kind: "milestone", updated_at: T },
  { id: 4, parent_id: 1, title: "Design", kind: "phase", updated_at: T },
  ...extra,
]);
const step = (id, phase, end, done = false) => ({ id, project_id: 1, phase_id: phase, title: `Step ${id}`, start: "2026-11-30", end, done });
const plan = ({ tasks = [step(10, 2, "2026-12-24"), step(11, 2, "2026-12-30", true), step(12, 4, "2026-12-04")],
  milestones = [{ id: 3, day: "2026-12-11", baseline_day: "2026-12-11", done_day: "" }] } = {}) => new Plan({
  phases: [
    { id: 2, start: "2026-11-30", end: "2026-12-11", baseline_start: "2026-11-30", baseline_end: "2026-12-11" },
    { id: 4, start: "2026-11-30", end: "2026-12-04", baseline_start: "2026-11-30", baseline_end: "2026-12-04" },
  ],
  milestones, tasks, holidays: ["2026-12-25"],
});

test("forecast: work ends at the latest open step; done steps left out; none with no open step", () => {
  assertEqual(workEnd(plan(), 1), "2026-12-24", "the done step ending 30 Dec doesn't count");
  assertEqual(phaseWorkEnd(plan(), 4), "2026-12-04");
  assertEqual(phaseWorkEnd(plan(), 99), "");
  assertEqual(workEnd(plan({ tasks: [] }), 1), "", "no stories yet");
  const allDone = plan({ tasks: [step(10, 2, "2026-12-24", true)] });
  assertEqual(workEnd(allDone, 1), "");
  assertEqual(forecastOf(notes(), allDone, notes().get(1)), null, "every step done: no forecast");
  assertEqual(workEnd(null, 1), "", "no plan read yet");
});

test("forecast: the target is the Due, else the last open milestone, else none", () => {
  const due = targetOf(notes("2026-12-29"), plan(), notes("2026-12-29").get(1));
  assertEqual(`${due.kind}|${due.day}|${due.label}`, "due|2026-12-29|Due");
  const milestone = targetOf(notes(), plan(), notes().get(1));
  assertEqual(`${milestone.kind}|${milestone.day}|${milestone.label}|${milestone.id}`, "milestone|2026-12-11|Go-live|3");
  const pilot = { id: 5, parent_id: 1, title: "Pilot", kind: "milestone", updated_at: T };
  const two = plan({ milestones: [{ id: 3, day: "2026-12-11", done_day: "" }, { id: 5, day: "2026-12-14", done_day: "2026-12-14" }] });
  assertEqual(targetOf(notes("", [pilot]), two, notes("", [pilot]).get(1)).label, "Go-live", "a milestone ticked done is no target");
  const reached = plan({ milestones: [{ id: 3, day: "2026-12-11", done_day: "2026-12-11" }] });
  assertEqual(targetOf(notes(), reached, notes().get(1)), null);
});

test("forecast: late and spare count working days over a weekend and a holiday", () => {
  const late = forecastOf(notes(), plan(), notes().get(1));
  assertEqual(`${late.end}|${late.late}|${late.spare}`, "2026-12-24|9|0", "Fri 11 Dec → Thu 24 Dec");
  const spare = forecastOf(notes("2026-12-29"), plan(), notes("2026-12-29").get(1));
  assertEqual(`${spare.late}|${spare.spare}`, "0|2", "Fri 25 Dec, a holiday, isn't counted");
  const none = forecastOf(notes(), plan({ milestones: [] }), notes().get(1));
  assertEqual(`${none.end}|${none.target}`, "2026-12-24|null");
  assertEqual(missedBy(plan(), "2026-12-18", "2026-12-24"), 4);
  assertEqual(missedBy(plan(), "2026-12-24", "2026-12-24"), 0, "the same day isn't after");
  assertEqual(missedBy(plan(), "2026-12-29", "2026-12-24"), 0);
  assertEqual(missedBy(plan(), "2026-12-11", ""), 0, "no work end");
});

test("forecast: the chip's words and tones", () => {
  const of = (late, spare) => forecastChip({ end: "2026-12-24", target: { kind: "due" }, late, spare });
  assertEqual(JSON.stringify(of(9, 0)), JSON.stringify({ text: "9 working days late", tone: "danger" }));
  assertEqual(of(1, 0).text, "1 working day late");
  assertEqual(JSON.stringify(of(0, 0)), JSON.stringify({ text: "0 d spare", tone: "caution" }));
  assertEqual(of(0, 3).tone, "caution");
  assertEqual(JSON.stringify(of(0, 4)), JSON.stringify({ text: "4 d spare", tone: "success" }));
  assertEqual(forecastChip({ end: "2026-12-24", target: null, late: 0, spare: 0 }), null, "no target, no chip");
  assertEqual(forecastChip(null), null);
});

test("forecast: the head's words, the later text and the Due fact's forecast", () => {
  const project = notes().get(1);
  assertEqual(forecastText(forecastOf(notes(), plan(), project), TODAY), "Work ends Thu 24 Dec · Go-live Fri 11 Dec");
  const withDue = notes("2026-12-29");
  assertEqual(forecastText(forecastOf(withDue, plan(), withDue.get(1)), TODAY), "Work ends Thu 24 Dec · Due Tue 29 Dec");
  assertEqual(forecastText(forecastOf(notes(), plan({ milestones: [] }), project), TODAY), "Work ends Thu 24 Dec");
  assertEqual(forecastText({ end: "2027-01-05", target: null }, TODAY), "Work ends Tue 5 Jan 2027", "another year's day says its year");
  assertEqual(laterText(9), "work ends 9 working days later");
  assertEqual(laterText(1), "work ends 1 working day later");
  assertEqual(dueForecast(plan(), project, TODAY), "~ Thu 24 Dec (forecast)");
  assertEqual(dueForecast(plan(), withDue.get(1), TODAY), "", "a Due set shows the Due");
  assertTrue(dueForecast(plan({ tasks: [] }), project, TODAY) === "", "no forecast, nothing");
});
