// What the plan's buttons, dialogs and the Gantt chart do: new phases and milestones, moving
// their dates (each change recorded, with why when an end slips later), the date history,
// a plain note made a phase and back, and plan templates applied to a project or saved from
// one. Each takes the NotesApp (static/js/notes/app.js); errors are thrown for the app (or the
// dialog) to show.
//
//   newPhaseDialog(app, project, { text })  -> the new phase's note (null on Cancel); text in
//                                           place of its usual words. Starts the first working day
//                                           after the latest phase end (none: on or after today),
//                                           Ends PHASE_WORKING_DAYS working days long
//   newMilestoneDialog(app, owner)
//   editDatesDialog(app, noteId)            a phase's start and end, a milestone's day, and why
//   dropDates(app, noteId, values)          a drag on the chart: { start, end } or { day }
//   historyDialog(app, noteId)
//   setScopeFinal(app, project, final)     Scope Finalized on, or off after "Back to planning?";
//                                           -> true when it changed
//   setMilestoneDone(app, noteId, done)
//   togglePhaseDone(app, noteId)            Mark phase done (today) / Reopen phase: c, :phase done
//   openNeighbourPhase(app, noteId, step)   the phase before (-1) or after (1) in its project: [ ]
//   makePhaseDialog(app, note) / unmakePhase(app, note)   (Starts the first working day on or
//                                           after today, PHASE_WORKING_DAYS long)
//   applyTemplateDialog(app, project) / saveTemplateDialog(app, project)   (into the Templates area)
//   applyToProjectDialog(app, template, { returnFocus, fallbackFocus })
//   newPlanTemplateDialog(app)              made in the Templates area, its page opened
//   addBlockDialog(app, template)           + Block: another plan template at a working day
import { localDay } from "../meetings/meeting-days.js";
import { confirmDialog, formDialog } from "../ui/dialog.js";
import { dayText } from "../ui/dates.js";
import { addDays, addWorkingDays, changeText, firstWorkingDay, moveImpact, movesLogged, phasesOf, savedText, slipOf, slipText } from "./plan-model.js";
import { neighbourPhases } from "./phase-state.js";
import { topNoteOf } from "../notes/hub-groups.js";
import { appliedText, blockChoices, templateCounts } from "../templates/templates-model.js";

// A new phase's length: two working weeks, so it ends on a Friday unless a holiday is in it.
export const PHASE_WORKING_DAYS = 10;

async function changed(app) {
  app.changes.send({ type: "changed", what: ["plan", "tasks"] });
  await app.refreshTree();
}

function today(app) {
  return localDay(app.today());
}

function holidays(app) {
  return app.plan?.holidays ?? new Set();
}

/** A new phase's first dates: from the first working day on or after `from`, 10 working days. */
function phaseDates(app, from) {
  const start = firstWorkingDay(from, holidays(app));
  return { start, end: addWorkingDays(start, PHASE_WORKING_DAYS - 1, holidays(app)) };
}

/** The latest end among the project's phases (an earlier phase may end after a later one). */
function latestEnd(app, project) {
  return phasesOf(app.tree, app.plan, project.id).map(({ phase }) => phase.end).filter(Boolean).sort().at(-1) ?? null;
}

export function newPhaseDialog(app, project, { text = null } = {}) {
  const last = latestEnd(app, project);
  const { start, end } = phaseDates(app, last ? addDays(last, 1) : today(app));
  return formDialog({
    title: `New Phase in "${project.title}"`,
    text: text ?? "A stretch of the work, with its own tasks and notes. Its first dates are its baseline: later moves are recorded.",
    fields: [
      { key: "title", label: "Phase", placeholder: "Design, Procurement, Install…" },
      { key: "start", label: "Starts", type: "date", value: start },
      { key: "end", label: "Ends", type: "date", value: end },
    ],
    submit: "Add Phase",
    run: async ({ title, start: from, end }) => {
      const { note } = await app.planApi.createPhase(project.id, title.trim(), from, end);
      await changed(app);
      app.say(`Phase "${note.title}" added to "${project.title}"`);
      return note;
    },
    fallbackFocus: () => app.focusNote(),
  });
}

/** owner: a project (then an "In" choice offers its phases) or a phase. */
export function newMilestoneDialog(app, owner) {
  const phases = owner.kind === "project" ? phasesOf(app.tree, app.plan, owner.id) : [];
  return formDialog({
    title: `New Milestone in "${owner.title}"`,
    text: "A dated point that has to be reached. Its first day is its baseline.",
    fields: [
      { key: "title", label: "Milestone", placeholder: "PO signed, Go-live…" },
      { key: "day", label: "On", type: "date", value: today(app) },
      ...(phases.length ? [{ key: "in", label: "In", type: "select", value: String(owner.id),
        options: [[String(owner.id), `${owner.title} (the project)`], ...phases.map(({ note }) => [String(note.id), `${note.title} (phase)`])] }] : []),
    ],
    submit: "Add Milestone",
    run: async ({ title, day, in: place }) => {
      const { note } = await app.planApi.createMilestone(place ? Number(place) : owner.id, title.trim(), day);
      await changed(app);
      app.say(`Milestone "${note.title}" on ${day}`);
    },
    fallbackFocus: () => app.focusNote(),
  });
}

function planned(app, noteId) {
  const note = app.tree.get(noteId);
  const phase = app.plan.phase(noteId);
  const milestone = app.plan.milestone(noteId);
  if (!note || (!phase && !milestone)) throw new Error("E: that note is not a phase or a milestone");
  return { note, phase, milestone };
}

/** Whether moving to values pushes the end (or a milestone's day) later, in a plan whose
 * moves are logged (before the scope is finalized there is no history to ask why for). */
function slipsLater(app, noteId, values) {
  const { phase, milestone } = planned(app, noteId);
  if (!movesLogged(app.tree, app.plan, noteId)) return false;
  return phase ? Boolean(values.end && values.end > phase.end) : Boolean(values.day && values.day > milestone.day);
}

export function editDatesDialog(app, noteId) {
  const { note, phase, milestone } = planned(app, noteId);
  const fields = phase
    ? [{ key: "start", label: "Starts", type: "date", value: phase.start }, { key: "end", label: "Ends", type: "date", value: phase.end }]
    : [{ key: "day", label: "On", type: "date", value: milestone.day }];
  const slip = slipText(slipOf(app.plan, noteId));
  return formDialog({
    title: `Dates of "${note.title}"`,
    // Before the scope is finalized the baseline only follows the dates: no "first planned" yet.
    text: movesLogged(app.tree, app.plan, noteId)
      ? [firstPlanned(app, phase, milestone) + ".", slip ? `Now ${slip}.` : ""].filter(Boolean).join(" ") : SCOPE_NOT_FINAL,
    fields: movesLogged(app.tree, app.plan, noteId) ? [...fields, { key: "reason", label: "Why It Moved (kept in its history)",
      optional: true, placeholder: "vendor late, scope added…" }] : fields,
    submit: "Save Dates",
    // What the move does to the rest of the plan, as the dates change.
    live: (values) => moveImpact(app.tree, app.plan, noteId, values, topNoteOf(app.tree, noteId)?.due ?? ""),
    run: async (values) => {
      const { reason = "", ...dates } = values;
      await saveDates(app, noteId, dates, reason.trim());
    },
    fallbackFocus: () => app.focusNote(),
  });
}

async function saveDates(app, noteId, values, reason) {
  // Read before the save: the refresh after it holds the new dates.
  const { phase, milestone } = planned(app, noteId);
  const before = phase ? { start: phase.start, end: phase.end } : { day: milestone.day };
  const { changes } = await app.planApi.setDates(noteId, values, reason);
  await changed(app);
  const note = app.tree.get(noteId);
  app.say(savedText(note.title, before, values, changes, today(app)));
}

/** A drop on the chart. A later end asks why first (optional); anything else just saves. */
export async function dropDates(app, noteId, values) {
  if (!slipsLater(app, noteId, values)) return saveDates(app, noteId, values, "");
  const note = app.tree.get(noteId);
  const moved = values.end ?? values.day;
  return formDialog({
    title: `"${note.title}" moves later, to ${dayText(moved, { today: today(app) })}`,
    text: "Why? It is kept in its history, so a plan that keeps slipping shows.",
    fields: [{ key: "reason", label: "Why It Moved (optional)", optional: true, placeholder: "vendor late, scope added…" }],
    submit: "Move It",
    run: ({ reason }) => saveDates(app, noteId, values, reason.trim()),
    fallbackFocus: () => app.focusNote(),
  }).then((result) => {
    // Cancelled: the chart is drawn again where it was.
    if (result === null) app.redraw();
  });
}

export function historyDialog(app, noteId) {
  const { note, phase, milestone } = planned(app, noteId);
  const changes = app.plan.changesOf(noteId);
  const slip = slipOf(app.plan, noteId);
  const first = firstPlanned(app, phase, milestone);
  return confirmDialog({
    title: `Date History of "${note.title}"`,
    text: movesLogged(app.tree, app.plan, noteId) ? [first, slipText(slip)
      ? `now ${slipText(slip)}${slip.keepsSlipping ? " (keeps slipping)" : ""}` : "never moved"].join(", ") : SCOPE_NOT_FINAL,
    lines: changes.map((change) => changeText(change, today(app))).reverse(),
    confirm: "Close",
    fallbackFocus: () => app.focusNote(),
  });
}

/** "First planned Mon 23 Nov → Fri 4 Dec" (a phase) or "First planned for Tue 1 Dec" (a milestone). */
function firstPlanned(app, phase, milestone) {
  const day = (value) => dayText(value, { today: today(app) });
  return phase ? `First planned ${day(phase.baseline_start)} → ${day(phase.baseline_end)}` : `First planned for ${day(milestone.baseline_day)}`;
}

export const SCOPE_NOT_FINAL = "Scope not finalized: date moves aren't logged yet.";

export async function setScopeFinal(app, project, final) {
  if (!final) {
    const sure = await confirmDialog({
      title: "Back to planning?",
      text: "Date moves stop being logged until you finalize again; the history so far is kept.",
      confirm: "Back to Planning",
      // Like Remove role or Delete task: a reflex Enter changes nothing.
      safeFocus: true,
      fallbackFocus: () => app.focusNote(),
    });
    if (!sure) return false;
  }
  await app.planApi.setScope(project.id, final);
  await changed(app);
  app.say(final ? `"${project.title}": scope finalized, date moves are logged from now`
    : `"${project.title}": back to planning, date moves aren't logged`);
  return true;
}

export async function setMilestoneDone(app, noteId, done) {
  const { note } = planned(app, noteId);
  await app.planApi.setMilestoneDone(noteId, done);
  await changed(app);
  app.say(`"${note.title}" ${done ? "reached" : "not reached yet"}`);
}

export async function togglePhaseDone(app, noteId) {
  const { note, phase } = planned(app, noteId);
  if (!phase) throw new Error("E: that note is not a phase");
  // The head greys its button out in an archived project; c and :phase done obey the same rule.
  const { project } = neighbourPhases(app.tree, app.plan, noteId);
  if (project?.archived_at) throw new Error(`E: "${project.title}" is archived (restore it first)`);
  const done = !phase.done_day;
  await app.planApi.phaseDone(noteId, done);
  await changed(app);
  app.say(done ? `Phase "${note.title}" is done` : `Phase "${note.title}" is open again`);
}

export async function openNeighbourPhase(app, noteId, step) {
  const { previous, next } = neighbourPhases(app.tree, app.plan, noteId);
  const to = step < 0 ? previous : next;
  if (!to) throw new Error(step < 0 ? "E: this is the project's first phase" : "E: this is the project's last phase");
  await app.open(to.id);
}

export function makePhaseDialog(app, note) {
  const { start, end } = phaseDates(app, today(app));
  return formDialog({
    title: `Make "${note.title}" a Phase`,
    text: "It goes on the project's Gantt chart, with its own Tasks. Its first dates are its baseline.",
    fields: [
      { key: "start", label: "Starts", type: "date", value: start },
      { key: "end", label: "Ends", type: "date", value: end },
    ],
    submit: "Make It a Phase",
    run: async ({ start, end }) => {
      await app.planApi.makePhase(note.id, start, end);
      await changed(app);
      app.say(`"${note.title}" is a phase now`);
    },
    fallbackFocus: () => app.focusNote(),
  });
}

export function unmakePhase(app, note) {
  return confirmDialog({
    title: `Make "${note.title}" a Plain Note`,
    text: "It leaves the Gantt chart, and its date history goes. Its text, notes and tasks stay.",
    confirm: "Make It a Plain Note",
    run: async () => {
      await app.planApi.unmakePhase(note.id);
      await changed(app);
      // A plain note is no dashboard: the main window, showing it, goes back to its project.
      if (app.role === "main" && app.currentId === note.id) {
        const next = app.dashboardAfter(app.tree.parentId(note.id), note.id);
        if (next !== null) await app.open(next);
      }
      app.say(`"${note.title}" is a plain note again`);
    },
    fallbackFocus: () => app.focusNote(),
  });
}

/** Every plan template, by name, with its length: they all live in the Templates area. */
function templateChoices(app) {
  return [...app.planTemplates].sort((a, b) => a.title.localeCompare(b.title))
    .map((template) => [String(template.id), `${template.title} (${templateCounts(template, app.planTemplates).days} working days)`]);
}

/** Next Monday, or today when it is one. */
function nextMonday(app) {
  const now = app.today();
  const day = now.getDay();
  return addDays(localDay(now), day === 1 ? 0 : (8 - day) % 7);
}

export function applyTemplateDialog(app, project) {
  const options = templateChoices(app);
  if (!options.length) {
    throw new Error("E: no plan templates yet: make one on the Templates dashboard, or save this project's plan as one");
  }
  return formDialog({
    title: `Apply a Plan Template to "${project.title}"`,
    text: "Its phases, milestones and tasks are made here, counting working days (weekends and holidays skipped) from the start. Nothing here is replaced.",
    fields: [
      { key: "template", label: "Template", type: "select", options },
      { key: "start", label: "Starts On", type: "date", value: nextMonday(app) },
    ],
    submit: "Apply",
    run: async ({ template, start }) => {
      const made = await app.planTemplatesApi.apply(Number(template), project.id, start);
      await changed(app);
      app.say(`${appliedText(made)} in "${project.title}"`);
    },
    fallbackFocus: () => app.focusNote(),
  });
}

/** A template's Apply to a project…: which project (live, with no plan yet first), from when. */
export function applyToProjectDialog(app, template, { returnFocus = null, fallbackFocus = () => app.focusNote() } = {}) {
  const projects = app.tree.children(null).filter((note) => note.kind === "project" && !note.archived_at)
    .sort((a, b) => Number(phasesOf(app.tree, app.plan, a.id).length > 0) - Number(phasesOf(app.tree, app.plan, b.id).length > 0)
      || a.title.localeCompare(b.title));
  if (!projects.length) throw new Error("E: no live project to apply it to");
  return formDialog({
    title: `Apply "${template.title}" to a Project`,
    text: "Its phases, milestones and tasks are made in the project, counting working days from the start. Nothing there is replaced.",
    fields: [
      { key: "project", label: "Project", type: "select", options: projects.map((project) => [String(project.id),
        `${project.title}${phasesOf(app.tree, app.plan, project.id).length ? " (has a plan)" : ""}`]) },
      { key: "start", label: "Starts On", type: "date", value: nextMonday(app) },
    ],
    submit: "Apply",
    run: async ({ project, start }) => {
      const made = await app.planTemplatesApi.apply(template.id, Number(project), start);
      await changed(app);
      app.say(`${appliedText(made)} in "${app.tree.get(Number(project))?.title}"`);
    },
    returnFocus,
    fallbackFocus,
  });
}

export function saveTemplateDialog(app, project) {
  return formDialog({
    title: `Save "${project.title}"'s Plan as a Template`,
    text: "Kept in the Templates area. Its phases and milestones become working days from the first one, with their tasks.",
    fields: [{ key: "title", label: "Template Name", value: project.title }],
    submit: "Save Template",
    run: async ({ title }) => {
      await app.planTemplatesApi.saveFrom(project.id, title.trim());
      await changed(app);
      app.say(`Plan template "${title.trim()}" saved in Templates`);
    },
    fallbackFocus: () => app.focusNote(),
  });
}

/** + Plan template: made in the Templates area, then its page opens. */
export function newPlanTemplateDialog(app) {
  return formDialog({
    title: "New Plan Template",
    text: "Phases, milestones, tasks and blocks of other templates, in working days: applied to a project, they become its plan.",
    fields: [{ key: "title", label: "Template Name", placeholder: "Incident response, Deployment…" }],
    submit: "Make It",
    run: async ({ title }) => {
      const template = await app.planTemplatesApi.create(title.trim());
      await changed(app);
      app.showTemplate(template.id);
    },
    fallbackFocus: () => app.focusNote(),
  });
}

/** + Block on a template's page: another plan template placed at a working day. The server
 * refuses one that would contain itself ("A template can't contain itself"). */
export function addBlockDialog(app, template, { fallbackFocus = () => app.focusNote() } = {}) {
  const options = blockChoices(app.planTemplates, template.id).map((each) => [String(each.id),
    `${each.title} (${templateCounts(each, app.planTemplates).days} working days)`]);
  if (!options.length) throw new Error("E: no other plan template to add as a block: make one first");
  return formDialog({
    title: `Add a Block to "${template.title}"`,
    text: "Its phases, milestones and tasks come along, from the day it starts; a change to it shows here too.",
    fields: [
      { key: "block", label: "Plan Template", type: "select", options },
      { key: "start", label: "At Day (working days from 0)", type: "number", value: String(templateCounts(template, app.planTemplates).days) },
    ],
    submit: "Add",
    run: async ({ block, start }) => {
      const day = Number(start);
      if (!Number.isInteger(day) || day < 0) throw new Error("Days are whole numbers from 0");
      await app.planTemplatesApi.addItem(template.id, { kind: "block", start: day, blockTemplateId: Number(block) });
      await changed(app);
      app.say(`Block "${app.planTemplates.find((each) => each.id === Number(block))?.title ?? ""}" added at day ${day}`);
    },
    fallbackFocus,
  });
}
