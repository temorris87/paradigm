// User stories on a project's Gantt (spec 076): a story ("US1 Request form") has its steps from
// the project's step list (Build → Test unless Plan Settings change it), each a task with its days
// and Who, and may wait for other stories. The server works the dates out; this says what the
// Add Story / Edit Story form and Plan Settings show and send. Pure.
//
//   MAX_STEPS / MAX_STEP_NAME            12 steps, 40 characters a name (the server's limits)
//   storyLabel(story)                    "US1 Request form"
//   stepLabel(story, task)               a step row's label: "US1 Request form · Build"
//   storyStepChip(plan, task)            a story's step task's chip wherever the task is listed
//                                        (the task page's head, Up Next, the Week tray, Tasks
//                                        cards): { text: "US1 · Build" (only "Build" when the plan
//                                        has no such story), tone: "task" }; null: not a step
//   nextCode(plan, projectId)            "US<n+1>", n the highest of the project's US<number> codes
//                                        here (a guess: stories in trashed phases aren't sent, so
//                                        Add Story leaves an unchanged ID for the server to pick)
//   chosenCode(typed, suggested)         the ID to send: null when the suggested one was left as it
//                                        was (the server picks the next free one), else the typed one
//   storyRows(plan, phaseId, today)      the chart's rows for a phase's stories, in priority order:
//                                        a row per step task ("US1 Request form · Build"), its
//                                        elbows from the step before and, on a first step, from
//                                        each waited-for story's last step; a story with no step
//                                        tasks one placeholder row ("US1 Request form · no steps");
//                                        a step that waited for its worker (spec 080) has queued
//                                        { start, end }: from its queued_from to the day before it
//                                        starts, and its detail says "waited 3 working days for …"
//   waitChoices(plan, projectId, selfId) [[id, "US3 Title"]]: the project's other stories
//   waitsUpdate(plan, story, ticked)     Edit Story's waits_for: {} when the ticked ones are what the
//                                        story waited for (so a wait on a story in a trashed phase,
//                                        which has no box, is kept), else { waits_for: [ids] };
//                                        throws when that would drop a wait on a trashed one
//   storyLoop(plan, storyId, waitsFor)   the loop waiting for waitsFor would make, as codes
//                                        ["US1", "US2", "US1"], or null: none
//   loopText(codes)                      "That would make a loop: US1 waits for US2, which waits
//                                        for US1" (the server's wording)
//   codeTaken(plan, projectId, code, selfId)   whether another story of the project has the code
//   stepDays(text)                       a whole number 0–260 ("" is 0), or throws the form's error
//   stepRows(plan, project, story)       the form's step rows: [{ step, days, task }] (task: the
//                                        story's step task by that name, or null); a new story's
//                                        first step 1 day, the rest 0
//   stepFields(step, days, who)          one step as the API's { step, days, ...Who fields }
//                                        (a step at 0 days: no Who)
//   checkSteps(names)                    the trimmed list, or throws: none, blank, a twin, too many
//                                        or too long
//   stepUsers(plan, projectId, step)     the codes of the stories with days on that step
//   usedText(codes)                      "Used by US1, US4 — move their days to 0 first."
//   moved(list, index, by)               the list with one entry moved up (-1) or down (1)
import { dayText } from "../ui/dates.js";
import { dayNumber } from "./plan-model.js";
import { LOOP_MESSAGE, MAX_PLAN_DAYS, taskFacts, whoFields } from "./plan-tasks-model.js";
import { waitedText } from "./plan-team-model.js";

export const MAX_STEPS = 12;
export const MAX_STEP_NAME = 40;

export function storyLabel(story) {
  return `${story.code} ${story.title}`;
}

export function stepLabel(story, task) {
  return story ? `${storyLabel(story)} · ${task.step || "Step"}` : task.title;
}

export function storyStepChip(plan, task) {
  if (!task?.story_id || !task.step) return null;
  // Two steps of one story share its title: the chip is what tells them apart in a list.
  const code = plan?.story?.(task.story_id)?.code ?? "";
  return { text: code ? `${code} · ${task.step}` : task.step, tone: "task" };
}

export function storyRows(plan, phaseId, today = null) {
  const stories = [...plan.stories.values()].filter((story) => story.phase_id === phaseId)
    .sort((a, b) => a.position - b.position || a.id - b.id);
  const inStories = new Set(stories.map((story) => story.id));
  const rows = stories.flatMap((story) => {
    const steps = plan.tasksOfStory(story.id);
    if (!steps.length) return [placeholderRow(story, phaseId)];
    // The first step starts after every waited-for story's last step; each later one after the
    // step before it.
    const waits = (story.waits_for ?? []).map((id) => plan.tasksOfStory(id).at(-1)).filter(Boolean);
    return steps.map((task, index) => stepRow(plan, story, task, {
      follows: index ? [`task:${steps[index - 1].id}`] : waits.map((last) => `task:${last.id}`),
      after: index ? [] : (story.waits_for ?? []).map((id) => plan.story(id)?.code).filter(Boolean),
    }, phaseId, today));
  });
  // A scheduled task without a story (none once the server has made them stories) still shows.
  const loose = plan.tasksIn(phaseId).filter((task) => !task.story_id || !inStories.has(task.story_id));
  return [...rows, ...loose.map((task) => stepRow(plan, plan.story(task.story_id), task, { follows: [], after: [] }, phaseId, today))];
}

function stepRow(plan, story, task, { follows, after }, phaseId, today) {
  const unfilled = Boolean(task.role_id) && !task.role_filled;
  const waited = waitedText(plan, task);
  return {
    key: `task:${task.id}`, id: task.id, kind: "task", phaseId, storyId: story?.id ?? null, label: stepLabel(story, task),
    draggable: false, start: dayNumber(task.start), end: dayNumber(task.end), done: Boolean(task.done), unfilled,
    note: [taskFacts(plan, task), after.length ? `after ${after.join(", ")}` : ""].filter(Boolean).join(" · "), noteTone: "dim",
    role: task.role_id ? { text: task.role_name, filled: Boolean(task.role_filled) } : null,
    follows,
    detail: [`${dayText(task.start, { today })} → ${dayText(task.end, { today })}`, waited].filter(Boolean).join(" · "),
    queued: waited ? { start: dayNumber(task.queued_from), end: dayNumber(task.start) - 1 } : null,
    marks: [],
  };
}

/** A story whose steps are all gone (removed one by one): one row, so it isn't lost. */
function placeholderRow(story, phaseId) {
  return {
    key: `story:${story.id}`, id: story.id, kind: "story", phaseId, storyId: story.id, label: `${storyLabel(story)} · no steps`,
    draggable: false, start: NaN, end: NaN, done: false, note: "0 d", noteTone: "dim", follows: [], detail: "", marks: [],
  };
}

export function nextCode(plan, projectId) {
  const numbers = plan.storiesOf(projectId).map((story) => /^US(\d+)$/i.exec(story.code ?? "")?.[1]).filter(Boolean).map(Number);
  return `US${Math.max(0, ...numbers) + 1}`;
}

export function chosenCode(typed, suggested) {
  const code = String(typed ?? "").trim();
  return code.toLowerCase() === String(suggested ?? "").toLowerCase() ? null : code;
}

export const HIDDEN_WAIT = "This story also waits for a story in a trashed phase: restore that phase to change Waits For";

export function waitsUpdate(plan, story, ticked) {
  const was = (story.waits_for ?? []).map(Number);
  const shown = was.filter((id) => plan.story(id));
  const now = [...new Set(ticked.map(Number))];
  const same = now.length === shown.length && now.every((id) => shown.includes(id));
  if (same) return {};
  if (shown.length < was.length) throw new Error(HIDDEN_WAIT);
  return { waits_for: now };
}

export function waitChoices(plan, projectId, selfId = null) {
  return plan.storiesOf(projectId).filter((story) => story.id !== selfId).map((story) => [String(story.id), storyLabel(story)]);
}

/** Checked before saving, so a loop is refused in the form without a 409 the browser would log:
 * the path from the story through the waits back to it, or null. */
export function storyLoop(plan, storyId, waitsFor) {
  if (storyId === null || storyId === undefined) return null;
  const code = (id) => plan.story(id)?.code ?? `#${id}`;
  const waitsOf = (id) => (id === storyId ? waitsFor : plan.story(id)?.waits_for ?? []).map(Number);
  // Depth first from the story: a path that comes back to it is the loop.
  const seen = new Set();
  const walk = (id, path) => {
    for (const next of waitsOf(id)) {
      if (next === storyId) return [...path, next];
      if (seen.has(next)) continue;
      seen.add(next);
      const found = walk(next, [...path, next]);
      if (found) return found;
    }
    return null;
  };
  const path = walk(storyId, [storyId]);
  return path ? path.map(code) : null;
}

export function loopText(codes) {
  return `${LOOP_MESSAGE}: ${codes[0]} waits for ${codes.slice(1).join(", which waits for ")}`;
}

export function codeTaken(plan, projectId, code, selfId = null) {
  const key = String(code ?? "").trim().toLowerCase();
  return plan.storiesOf(projectId).some((story) => story.id !== selfId && story.code.toLowerCase() === key);
}

export function stepDays(text) {
  const typed = String(text ?? "").trim();
  const value = typed ? Number(typed) : 0;
  if (!Number.isInteger(value) || value < 0 || value > MAX_PLAN_DAYS) {
    throw new Error(`Days are a whole number, 0–${MAX_PLAN_DAYS} (0 skips the step)`);
  }
  return value;
}

export function stepRows(plan, project, story = null) {
  const tasks = story ? plan.tasksOfStory(story.id) : [];
  return plan.stepsOf(project.id).map((step, index) => {
    const task = tasks.find((each) => each.step === step) ?? null;
    return { step, task, days: task ? task.plan_days : story || index > 0 ? 0 : 1 };
  });
}

export function stepFields(step, days, who) {
  return days ? { step, days, ...whoFields(who) } : { step, days: 0 };
}

export function checkSteps(names) {
  const steps = names.map((name) => String(name ?? "").trim());
  if (!steps.length) throw new Error("A plan needs at least one step");
  if (steps.some((name) => !name)) throw new Error("A step needs a name");
  if (steps.length > MAX_STEPS) throw new Error(`At most ${MAX_STEPS} steps`);
  const long = steps.find((name) => name.length > MAX_STEP_NAME);
  if (long) throw new Error(`A step's name is at most ${MAX_STEP_NAME} characters`);
  const twin = steps.find((name, index) => steps.findIndex((other) => other.toLowerCase() === name.toLowerCase()) !== index);
  if (twin) throw new Error(`There is a step called ${twin} already`);
  return steps;
}

export function stepUsers(plan, projectId, step) {
  return plan.storiesOf(projectId).filter((story) => plan.tasksOfStory(story.id).some((task) => task.step === step))
    .map((story) => story.code);
}

export function usedText(codes) {
  return `Used by ${codes.join(", ")} — move their days to 0 first.`;
}

export function moved(list, index, by) {
  const to = index + by;
  if (to < 0 || to >= list.length) return [...list];
  const copy = [...list];
  [copy[index], copy[to]] = [copy[to], copy[index]];
  return copy;
}
