// Add Story and Edit Story on a project's Gantt (spec 076; Figma 85:2849, without Delete and the
// sprint or queue parts): ID, Title, Phase, a row per project step (its days and Who), Waits For,
// Story Text and Acceptance Criteria. The server makes or changes the step tasks and works the
// dates out; the chart is drawn again from /api/plan. Takes the NotesApp (static/js/notes/app.js);
// errors are thrown for the app (or the dialog) to show.
//
//   storyDialog(app, project, { phaseId, story })   Add Story (in phaseId, else the first phase)
//                                                   / Edit Story (story given). With no phase yet,
//                                                   New Phase first, then Add Story in it (null
//                                                   when New Phase is cancelled)
import { formDialog } from "../ui/dialog.js";
import { newPhaseDialog } from "./plan-commands.js";
import { phasesOf } from "./plan-model.js";
import { chosenCode, codeTaken, loopText, nextCode, stepDays, stepFields, stepRows, storyLoop, waitChoices,
  waitsUpdate } from "./plan-stories-model.js";
import { resolveWho, whoChoices, whoHint, whoOf, whoSuggestions, withAssignee } from "./plan-tasks-model.js";

const FIRST_PHASE = "A story belongs to a phase: add the first one, and Add Story opens in it.";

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
  const stepInputs = steps.flatMap(({ step, days, task }, index) => [
    { key: `days:${index}`, label: "", ariaLabel: `${step} Days`, type: "number", min: "0", max: "260", value: String(days),
      optional: true, row: `step:${index}`, rowLabel: step, ...(index === 0 ? { heading: "Steps" } : {}) },
    { key: `who:${index}`, label: "", ariaLabel: `${step} Who`, value: task ? whoOf(task) : "You", optional: true,
      placeholder: "You, a person, or a role", suggestions, row: `step:${index}` },
  ]);
  // Stories in trashed phases aren't in the plan, so this ID is a guess: left as it is, the
  // server picks the next free one (which counts them too).
  const suggested = story ? null : nextCode(app.plan, project.id);
  const result = await formDialog({
    title: story ? "Edit Story" : `Add Story to ${phase.title}`,
    fields: [
      { key: "code", label: "ID", value: story?.code ?? suggested },
      { key: "title", label: "Title", value: story?.title ?? "", placeholder: "Request form, Sign-in…" },
      { key: "phase", label: "Phase", type: "select", value: String(phase.id),
        options: phases.map(({ note }) => [String(note.id), note.title]) },
      ...stepInputs,
      { key: "waits", label: "Waits For", type: "checks", value: (story?.waits_for ?? []).map(String),
        options: waitChoices(app.plan, project.id, story?.id ?? null), empty: "No other stories yet" },
      { key: "story", label: "Story Text", type: "textarea", rows: 3, value: story?.story_text ?? "", optional: true,
        placeholder: "As a … I want … so that …" },
      { key: "criteria", label: "Acceptance Criteria", type: "textarea", rows: 3, value: story?.criteria ?? "", optional: true },
    ],
    submit: story ? "Save" : "Add Story",
    live: (values) => ({ plain: true, text: [...new Set(steps.map((_, index) => whoHint(values[`who:${index}`], choices)))]
      .filter(Boolean).join(" · ") }),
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
  return result;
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
