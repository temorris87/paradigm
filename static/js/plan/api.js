// The plan endpoints (paradigm/api/plans.py): a project's phases and milestones, the history
// of their dates, and the plan templates, all kept in the Templates area.
import { call } from "../notes/api.js";

export const planApi = {
  // -> { phases, milestones, changes, applied, holidays } (holidays: the timesheet's, so slips
  // count working days)
  list: () => call("/api/plan"),
  createPhase: (projectId, title, start, end) => call("/api/phase/create", { payload: { project_id: projectId, title, start, end } }),
  makePhase: (id, start, end) => call("/api/phase/make", { payload: { id, start, end } }),
  unmakePhase: (id) => call("/api/phase/unmake", { payload: { id } }),
  createMilestone: (ownerId, title, day) => call("/api/milestone/create", { payload: { owner_id: ownerId, title, day } }),
  setMilestoneDone: (id, done) => call("/api/milestone/done", { payload: { id, done } }),
  // Mark a phase done (today) or reopen it -> { ok, done_day } ("" when reopened)
  phaseDone: (id, done) => call("/api/phase/done", { payload: { id, done } }),
  // values: { start?, end? } of a phase, { day? } of a milestone; every move is logged -> { changes }
  setDates: (id, values, reason = "") => call("/api/plan/dates", { payload: { id, ...values, reason } }),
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
  addTask: (itemId, title, parentId = null) => call("/api/plan_template/task",
    { payload: { item_id: itemId, title, parent_id: parentId } }),
  // values: { title } -> { task }
  updateTask: (id, values) => call("/api/plan_template/task/update", { payload: { id, ...values } }),
  removeTask: (id) => call("/api/plan_template/task/remove", { payload: { id } }),
  // -> { phases, milestones, tasks, notes }: how many were made; notes: the ids of the notes
  // filled from a text template
  apply: (id, projectId, start) => call("/api/plan_template/apply", { payload: { id, project_id: projectId, start } }),
  saveFrom: (projectId, title) => call("/api/plan_template/save", { payload: { project_id: projectId, title } }),
};
