// Add Story and Edit Story on a project's Gantt (spec 076, its whole-story form spec 083; Figma
// 85:2849, without the sprint chip): ID · Title · Phase in a row, Story, Acceptance Criteria, a row
// per project step (its days, Who and dates), Waits For as chips with Add…; under them, the new
// roles Who makes and the steps a capacity under 100% stretches (spec 080). Edit Story also has
// its priority line under the title and Delete Story (a confirm over the form: Cancel goes back
// to it, its edits kept). The server makes or changes the step tasks and works the dates out; the
// chart is drawn again from /api/plan. Takes the NotesApp (static/js/notes/app.js); errors are
// thrown for the app (or the dialog) to show.
//
//   storyDialog(app, project, { phaseId, story })   Add Story (in phaseId, else the first phase)
//                                                   / Edit Story (story given). With no phase yet,
//                                                   New Phase first, then Add Story in it (null
//                                                   when New Phase is cancelled)
import { KEEP_OPEN, confirmDialog, formDialog } from "../ui/dialog.js";
import { localDay } from "../meetings/meeting-days.js";
import { newPhaseDialog } from "./plan-commands.js";
import { phasesOf } from "./plan-model.js";
import { chosenCode, codeTaken, deleteStoryText, loopText, nextCode, priorityText, stepDates, stepDays, stepFields, stepRows,
  storyLabel, storyLoop, waitChoices, waitsUpdate } from "./plan-stories-model.js";
import { resolveWho, whoChoices, whoHint, whoOf, whoSuggestions, withAssignee } from "./plan-tasks-model.js";
import { capacityHint } from "./plan-team-model.js";

const FIRST_PHASE = "A story belongs to a phase: add the first one, and Add Story opens in it.";
const STEPS_HINT = "Steps come from the project's step list (Plan Settings). 0 d skips a step for this story.";
const DELETED = "deleted";
// Paste Stories still refuses with this when there is no phase (spec 082); Add Story opens New
// Phase instead (spec 084).
export const NO_PHASE = "E: add a phase first: a task on the chart belongs to one";

export async function storyDialog(app, project, { phaseId = null, story = null } = {}) {
  const phases = phasesOf(app.tree, app.plan, project.id);
  if (!phases.length) {
    const note = await newPhaseDialog(app, project, { text: FIRST_PHASE });
    return note ? storyDialog(app, project, { phaseId: note.id }) : null;
  }
  const inPhase = story?.phase_id ?? phaseId;
  const phase = phases.find(({ note }) => note.id === inPhase)?.note ?? phases[0].note;
  const steps = stepRows(app.plan, project, story);
  // Each step's own person stays among the choices (even one trashed since), so Who left as it
  // was keeps them, never makes a role of their name.
  const choices = steps.reduce((all, { task }) => withAssignee(all, task), whoChoices(app.tree, app.people, project, app.plan));
  const suggestions = whoSuggestions(choices);
  const today = localDay(app.today?.() ?? new Date());
  const stepInputs = steps.flatMap(({ step, days, task }, index) => [
    { key: `days:${index}`, label: "", ariaLabel: `${step} Days`, type: "number", min: "0", max: "260", value: String(days),
      optional: true, row: `step:${index}`, rowLabel: step, suffix: "d", ...(index === 0 ? { heading: "Steps" } : {}) },
    { key: `who:${index}`, label: "", ariaLabel: `${step} Who`, value: task ? whoOf(task) : "You", optional: true,
      placeholder: "You, a person, or a role", suggestions, row: `step:${index}`, after: story ? stepDates(task, today) : "",
      ...(index === steps.length - 1 ? { below: STEPS_HINT } : {}) },
  ]);
  // Stories in trashed phases aren't in the plan, so this ID is a guess: left as it is, the
  // server picks the next free one (which counts them too).
  const suggested = story ? null : nextCode(app.plan, project.id);
  const result = await formDialog({
    title: story ? `Edit Story · ${story.code}` : `Add Story to ${phase.title}`,
    subtitle: story ? priorityText(app.plan, story, today) : "",
    wide: true,
    fields: [
      { key: "code", label: "ID", value: story?.code ?? suggested, row: "head", width: "narrow" },
      { key: "title", label: "Title", value: story?.title ?? "", placeholder: "Request form, Sign-in…", row: "head", width: "wide" },
      { key: "phase", label: "Phase", type: "select", value: String(phase.id), row: "head",
        options: phases.map(({ note }) => [String(note.id), note.title]) },
      { key: "story", label: "Story", type: "textarea", rows: 1, grow: 3, value: story?.story_text ?? "", optional: true,
        placeholder: "As a … I want … so that …" },
      { key: "criteria", label: "Acceptance Criteria", type: "textarea", rows: 3, value: story?.criteria ?? "", optional: true },
      ...stepInputs,
      { key: "waits", label: "Waits For", type: "chips", value: (story?.waits_for ?? []).map(String),
        options: waitChoices(app.plan, project.id, story?.id ?? null), empty: "No other stories yet", pickTitle: "Add to Waits For" },
    ],
    submit: story ? "Save" : "Add Story",
    extra: story ? { text: "Delete Story", title: "Its step tasks are removed (their logged time stays)", run: () => confirmDelete(app, story) } : null,
    live: (values) => ({ plain: true, text: liveText(app.plan, project, steps, choices, values) }),
    run: async (values) => {
      let fields = storyFields(values, steps, choices, story ? null : suggested);
      if (fields.code && codeTaken(app.plan, project.id, fields.code, story?.id ?? null)) throw new Error(`${fields.code} is already used`);
      // Edit Story sends waits_for only when they changed: a wait on a story in a trashed phase
      // has no box, and sending the rest would drop it.
      if (story) {
        const { waits_for: ticked, ...rest } = fields;
        fields = { ...rest, ...waitsUpdate(app.plan, story, ticked) };
      }
      const loop = story && fields.waits_for ? storyLoop(app.plan, story.id, fields.waits_for) : null;
      if (loop) throw new Error(loopText(loop));
      const saved = story ? await app.planApi.updateStory(story.id, fields) : await app.planApi.createStory(fields);
      app.changes.send({ type: "changed", what: ["plan", "tasks"] });
      await app.refreshTree();
      const code = saved?.story?.code ?? fields.code ?? suggested;
      const where = phases.find(({ note }) => note.id === fields.phase_id)?.note.title ?? phase.title;
      app.say(story ? `${code} "${fields.title}" saved` : `${code} "${fields.title}" added to ${where}`);
    },
    fallbackFocus: () => app.focusNote(),
  });
  if (result === DELETED) app.say(`${story.code} deleted`);
  return result;
}

/** The line under the fields: what each Who box's text begins or the new role it would make
 * (whoHint, spec 084), then each step whose Who is under 100% on the project and what that does
 * to its days ("Build: Ben Ortiz at 50%, 4 d take 8"). */
function liveText(plan, project, steps, choices, values) {
  const who = steps.map((_, index) => resolveWho(values[`who:${index}`], choices));
  const roles = [...new Set(steps.map((_, index) => whoHint(values[`who:${index}`], choices)))];
  const hints = steps.map(({ step }, index) => capacityHint(plan, project.id, who[index], daysOrZero(values[`days:${index}`]), step));
  return [...roles, ...hints].filter(Boolean).join(" · ");
}

/** A step's typed days, or 0 while they aren't a whole number yet (Save says why). */
function daysOrZero(text) {
  try {
    return stepDays(text);
  } catch {
    return 0;
  }
}

/** Delete Story's confirm, over the form: DELETED once the story is gone, else KEEP_OPEN (the
 * form stays, its edits kept). */
async function confirmDelete(app, story) {
  const done = await confirmDialog({
    title: `Delete ${storyLabel(story)}?`,
    text: deleteStoryText(app.plan.tasksOfStory(story.id).length),
    confirm: "Delete",
    danger: true,
    run: async () => {
      await app.planApi.removeStory(story.id);
      app.changes.send({ type: "changed", what: ["plan", "tasks"] });
      await app.refreshTree();
      return true;
    },
  });
  return done ? DELETED : KEEP_OPEN;
}

/** The form's values as the API's story fields (throws the form's error on bad days); with a
 * suggested ID left as it was, no code (the server picks it). */
function storyFields(values, steps, choices, suggested) {
  const code = suggested ? chosenCode(values.code, suggested) : values.code.trim();
  return {
    phase_id: Number(values.phase),
    ...(code === null ? {} : { code }),
    title: values.title.trim(),
    story_text: values.story,
    criteria: values.criteria,
    steps: steps.map(({ step }, index) => stepFields(step, stepDays(values[`days:${index}`]), resolveWho(values[`who:${index}`], choices))),
    waits_for: values.waits.map(Number),
  };
}
