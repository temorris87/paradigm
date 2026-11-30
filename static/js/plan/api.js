// The plan endpoints (paradigm/api/plans.py): a project's phases and milestones, the history
// of their dates, and the plan templates, all kept in the Templates area.
import { call } from "../notes/api.js";

export const planApi = {
  // -> { phases, milestones, changes, applied, tasks, roles, scope, stories, settings, team, next_codes } (tasks:
  // the scheduled ones, spec 061, each a story's step: story_id, step, step_pos, and since spec 080
  // worker ("person:7") and queued_from ("" when it never waited); scope: { "projectId":
  // "YYYY-MM-DD" finalized, or "" still planning }; settings: { "projectId": [step names] };
  // team: { "projectId": [MEMBER] } in the Team strip's order, spec 080; next_codes:
  // { "projectId": "US8" }, the ID a new story would get, trashed phases counted, spec 082)
  list: () => call("/api/plan"),
  createPhase: (projectId, title, start, end) => call("/api/phase/create", { payload: { project_id: projectId, title, start, end } }),
  makePhase: (id, start, end) => call("/api/phase/make", { payload: { id, start, end } }),
  unmakePhase: (id) => call("/api/phase/unmake", { payload: { id } }),
  createMilestone: (ownerId, title, day) => call("/api/milestone/create", { payload: { owner_id: ownerId, title, day } }),
  setMilestoneDone: (id, done) => call("/api/milestone/done", { payload: { id, done } }),
  // Mark a phase done (today) or reopen it -> { ok, done_day } ("" when reopened)
  phaseDone: (id, done) => call("/api/phase/done", { payload: { id, done } }),
  // Scope Finalized on (date moves logged from now, baseline = current) or off. -> { project_id, scope_final_day }
  setScope: (projectId, final) => call("/api/plan/scope", { payload: { project_id: projectId, final } }),
  // The moves since Scope Finalized went on (spec 072) -> { project_id, project_title,
  // scope_final_day ("" not finalized), moved_count, move_count, end_slip_days, items }
  scopeCreep: (projectId) => call(`/api/plan/scope-creep?project_id=${encodeURIComponent(projectId)}`),
  // values: { start?, end? } of a phase, { day? } of a milestone -> { changes }
  setDates: (id, values, reason = "") => call("/api/plan/dates", { payload: { id, ...values, reason } }),
  // A user story (spec 076). fields: { phase_id, title, code?, story_text?, criteria?, steps:
  // [{ step, days, assignee_id?, role_id?, role_name? }] (a step at 0 days makes no task; on
  // update it removes its task, as task remove does), waits_for?: [story ids] } -> { story }
  createStory: (fields) => call("/api/plan/story/create", { payload: fields }),
  updateStory: (id, fields) => call("/api/plan/story/update", { payload: { id, ...fields } }),
  // Its step tasks are removed (not to the Trash: their time stays); its waits both ways are deleted. -> { ok }
  removeStory: (id) => call("/api/plan/story/remove", { payload: { id } }),
  // One place up (-1, earlier) or down (1, later) the priority, past the next story of its phase
  // (spec 083). -> { story, moved, swapped_with } (moved false at the phase's end: nothing changed)
  moveStory: (id, direction) => call("/api/plan/story/move", { payload: { id, direction } }),
  // Paste Stories (spec 082): the pasted text, parsed by the server; new stories go into phaseId.
  // dryRun: nothing is kept (the dialog's counts and the Preview); removeMissing: the project's
  // stories not in the paste go too. -> { applied, stories, steps, problems, new, changed, missing,
  // unchanged, removed, plan_end_before, plan_end, end_shift }; a dry run with nothing to add
  // answers 200 with { error, problems } and zeros (the 400 only when not dry)
  pasteStories: (projectId, phaseId, text, { removeMissing = false, dryRun = false } = {}) => call("/api/plan/story/paste",
    { payload: { project_id: projectId, phase_id: phaseId, text, remove_missing: removeMissing, dry_run: dryRun } }),
  // The project's step list (["Design", "Build", "Test"]); rename { from, to } renames the step on
  // every step task of the project. -> { settings: { project_id, steps } }
  setSteps: (projectId, steps, rename = null) => call("/api/plan/settings",
    { payload: { project_id: projectId, steps, ...(rename ? { rename } : {}) } }),
  // One step task's days and Who (spec 061 fields: { plan_days, assignee_id, role_id, role_name };
  // role_name makes or reuses a role by that name; null clears). -> { task }
  updateTask: (id, fields) => call("/api/plan/task/update", { payload: { id, ...fields } }),
  // -> { role }
  createRole: (projectId, name) => call("/api/plan/role/create", { payload: { project_id: projectId, name } }),
  renameRole: (id, name) => call("/api/plan/role/update", { payload: { id, name } }),
  // Its tasks move to the person. -> { role, moved }
  fillRole: (id, personId) => call("/api/plan/role/fill", { payload: { id, person_id: personId } }),
  // Its tasks become yours.
  removeRole: (id) => call("/api/plan/role/remove", { payload: { id } }),
  // One worker's capacity on a project (spec 080): who { kind: "you" | "person" | "role", id }, a
  // whole 1–100. dryRun: worked out and answered, nothing kept. -> { member, plan_end_before,
  // plan_end, saved }
  setCapacity: (projectId, who, capacity, { dryRun = false } = {}) => call("/api/plan/team",
    { payload: { project_id: projectId, ...workerKey(who), capacity, ...(dryRun ? { dry_run: true } : {}) } }),
  // A person off the project's Team (refused while they have open steps there). -> { ok }
  removeFromTeam: (projectId, personId) => call("/api/plan/team/remove", { payload: { project_id: projectId, person_id: personId } }),
};

/** Who a Team route is about, as the API names it: person_id, role_id or you. */
function workerKey(who) {
  if (who.kind === "person") return { person_id: who.id };
  if (who.kind === "role") return { role_id: who.id };
  return { you: true };
}

export const planTemplatesApi = {
  list: async () => (await call("/api/plan_templates")).templates,
  // Always made in the Templates area (the server ignores any area_id).
  create: (title) => call("/api/plan_template/create", { payload: { title } }),
  rename: (id, title) => call("/api/plan_template/rename", { payload: { id, title } }),
  remove: (id) => call("/api/plan_template/remove", { payload: { id } }),
  // kind "phase" | "milestone" (noteTemplateId: the text template its note is made from, or
  // null) | "block" (blockTemplateId: the plan template placed at start; no title, no end).
  addItem: (templateId, { kind, title = "", start, end = null, phaseId = null, blockTemplateId = null, noteTemplateId = null }) =>
    call("/api/plan_template/item", { payload: { template_id: templateId, kind, title, start, end, phase_id: phaseId,
      ...(kind === "block" ? { block_template_id: blockTemplateId } : { note_template_id: noteTemplateId }) } }),
  // values: { title?, start?, end?, note_template_id? (null: none) }
  updateItem: (id, values) => call("/api/plan_template/item/update", { payload: { id, ...values } }),
  removeItem: (id) => call("/api/plan_template/item/remove", { payload: { id } }),
  // schedule (top-level tasks only, spec 061): { plan_days, role_name, after_task_id }
  addTask: (itemId, title, parentId = null, schedule = {}) => call("/api/plan_template/task",
    { payload: { item_id: itemId, title, parent_id: parentId, ...schedule } }),
  // values: any of { title, plan_days, role_name, after_task_id } (null clears) -> { task }
  updateTask: (id, values) => call("/api/plan_template/task/update", { payload: { id, ...values } }),
  removeTask: (id) => call("/api/plan_template/task/remove", { payload: { id } }),
  // -> { phases, milestones, tasks, notes }: how many were made; notes: the ids of the notes
  // filled from a text template
  apply: (id, projectId, start) => call("/api/plan_template/apply", { payload: { id, project_id: projectId, start } }),
  saveFrom: (projectId, title) => call("/api/plan_template/save", { payload: { project_id: projectId, title } }),
};
