// The plan endpoints (paradigm/api/plans.py): a project's phases and milestones, the history
// of their dates, and the plan templates, all kept in the Templates area.
import { call } from "../notes/api.js";

export const planApi = {
  // -> { phases, milestones, changes, applied, tasks, roles, scope } (tasks: the scheduled ones,
  // spec 061; scope: { "projectId": "YYYY-MM-DD" finalized, or "" still planning })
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
  // A scheduled task (spec 061). fields: { title, plan_days, assignee_id, role_id, role_name,
  // after_id }; role_name makes (or reuses) a role by that name; null clears. -> { task }
  createTask: (phaseId, fields) => call("/api/plan/task/create", { payload: { phase_id: phaseId, ...fields } }),
  updateTask: (id, fields) => call("/api/plan/task/update", { payload: { id, ...fields } }),
  // Its length cleared: off the chart, the task stays.
  unplanTask: (id) => call("/api/plan/task/unplan", { payload: { id } }),
  // -> { role }
  createRole: (projectId, name) => call("/api/plan/role/create", { payload: { project_id: projectId, name } }),
  renameRole: (id, name) => call("/api/plan/role/update", { payload: { id, name } }),
  // Its tasks move to the person. -> { role, moved }
  fillRole: (id, personId) => call("/api/plan/role/fill", { payload: { id, person_id: personId } }),
  // Its tasks become yours.
  removeRole: (id) => call("/api/plan/role/remove", { payload: { id } }),
};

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
