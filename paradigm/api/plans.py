"""Endpoints for a project's plan (phases, milestones, the history of their dates) and the
plan templates kept in the templates area. A phase's or milestone's title and text are its note's
(/api/note/rename, /api/note/save).

GET  /api/plan                  -> {phases: [{id, start, end, baseline_start, baseline_end, done_day,
                                              tasks_done, tasks_total}],
                                    milestones: [{id, day, baseline_day, done_day}],
                                    changes: [{id, note_id, field, old, new, changed_at, reason}],
                                    applied: [{project_id, template_id, title, applied_at}],
                                    tasks: [Task], roles: [Role],
                                    scope: {project id: scope_final_day}: every live project's, '' = not
                                    finalized (its date moves carry the baseline and aren't logged)}
                                    Task: {id, phase_id, project_id, title, plan_days, assignee_id,
                                    assignee_title, role_id, role_name, role_filled, after_id, start,
                                    end, done}: a task on the Gantt (plan_tasks_repo.py)
                                    Role: {id, project_id, name, person_id, person_title, tasks}
POST /api/phase/create          {project_id, title, start, end}       -> {note}
POST /api/phase/make            {id, start, end}  a plain note in a project becomes a phase -> {note}
POST /api/phase/unmake          {id}              back to a plain note                       -> {note}
POST /api/phase/done            {id, done}  done: today, else ''  -> {ok, done_day}; not a phase: 404
POST /api/milestone/create      {owner_id, title, day}  (owner: a project or a phase)  -> {note}
POST /api/milestone/done        {id, done}                            -> milestone
POST /api/plan/dates            {id, start?, end?, day?, reason?}     -> {changes: [...]}
                                (a phase: its tasks' dates are worked out again)
POST /api/plan/scope           {project_id, final}  finalize on today (re-baselined) or back to planning
                                -> {project_id, scope_final_day}; not a project: 404
GET  /api/plan/scope-creep?project_id=N -> {project_id, project_title, scope_final_day, moved_count,
                                move_count, end_slip_days, items: [{note_id, kind, title, baseline_start,
                                baseline_end, start, end, slip_days, changes: [{changed_at, field, old,
                                new, delta_days, reason, worked_out}]}]}: the moves logged since the
                                scope was finalized, in working days (notes/scope_creep.py;
                                move_count: a start and end moved in one edit count once);
                                400 bad id, 404 not a live project
POST /api/plan/task/create      {phase_id, title, plan_days, assignee_id?, role_id?, role_name?, after_id?}
                                -> {task}; 404 phase, 409 "That would make a loop"
POST /api/plan/task/update      {id, any of title, plan_days, assignee_id, role_id, role_name, after_id}
                                (null clears) -> {task}; role_name makes or reuses a role and wins
                                over role_id; a person clears the role, a role the person
POST /api/plan/task/unplan      {id}  off the Gantt, the task stays   -> {ok}
POST /api/plan/role/create      {project_id, name}   409 name taken   -> {role}
POST /api/plan/role/update      {id, name}                            -> {role}
POST /api/plan/role/fill        {id, person_id}  its tasks move to the person -> {role, moved}
POST /api/plan/role/remove      {id}             its tasks become yours -> {ok}
GET  /api/plan_templates        -> {templates: [{id, area_id, title, days, blocks, used_as_block,
                                    items: [{id, kind, title, start, end, phase_id, block_template_id,
                                    block_title, note_template_id, note_template_title,
                                    tasks: [{id, parent_id, title, plan_days, role_name,
                                    after_task_id}]}]}]}
                                    days: working days, blocks included; blocks: its block items;
                                    used_as_block: how many other templates place it as a block
POST /api/plan_template/create  {title}  (area_id ignored: the templates area) -> template
POST /api/plan_template/rename  {id, title}                           -> template
POST /api/plan_template/remove  {id}             409 "Used as a block in ..." -> {}
POST /api/plan_template/item    {template_id, kind, title, start, end?, phase_id?, note_template_id?}
                                or {template_id, kind: "block", block_template_id, start}
                                400 "A template can't contain itself"; 404 unknown template -> template
POST /api/plan_template/item/update {id, title?, start?, end?, note_template_id? (null clears)} -> template
POST /api/plan_template/item/remove {id}                              -> template
POST /api/plan_template/task    {item_id, title, parent_id?, plan_days?, role_name?, after_task_id?}
                                -> template (a length only on a phase's own task; 409 loop)
POST /api/plan_template/task/update {id, title?, plan_days?, role_name?, after_task_id?} -> {task}
POST /api/plan_template/task/remove {id}                              -> template
POST /api/plan_template/apply   {id, project_id, start}  -> {phases, milestones, tasks}: made,
                                    notes: [ids of the notes filled from a text template]
POST /api/plan_template/save    {project_id, title}                   -> template
"""
from http.server import BaseHTTPRequestHandler
from typing import Dict

from paradigm.api.answers import answering
from paradigm.db.notes_repo import NoteRepository, StaysInAHub, TitleTaken
from paradigm.db.plan_repo import BadTitle, BadWhen, HasMilestones, NotFound, NotInAProject, NotPlanned, PlanRepository
from paradigm.db.plan_tasks_repo import (PLAN_TASK_FIELDS, AfterLoop, BadSchedule, NotAPerson, PlanTaskRepository,
                                         RoleTaken)
from paradigm.db.plan_templates_repo import BadPlan, BlockInUse, NotAnArea, PlanTemplateRepository, TemplateLoop
from paradigm.db.tasks_repo import BadTask, NoTasksHere
from paradigm.web.requests import BadRequest, bool_field, int_field, optional_int_field, read_json
from paradigm.web.router import Router

_answer = answering({NotFound: 404, TitleTaken: 409, NotInAProject: 400, NotPlanned: 400, HasMilestones: 400,
                     NotAnArea: 400, BadPlan: 400, BadWhen: 400, BadTitle: 400, BadTask: 400, NoTasksHere: 400,
                     StaysInAHub: 400, BadRequest: 400, TemplateLoop: 400, BlockInUse: 409, AfterLoop: 409,
                     RoleTaken: 409, BadSchedule: 400, NotAPerson: 400})
# The plan task fields that are ids, and so whole numbers or null.
_ID_FIELDS = ("assignee_id", "role_id", "after_id")


class PlansApi:
    def __init__(self, plan: PlanRepository, templates: PlanTemplateRepository, notes: NoteRepository,
                 plan_tasks: PlanTaskRepository):
        self._plan = plan
        self._templates = templates
        self._notes = notes
        self._plan_tasks = plan_tasks

    def register(self, router: Router) -> None:
        routes = [
            ("GET", "/api/plan", self.plan), ("POST", "/api/phase/create", self.create_phase),
            ("POST", "/api/phase/make", self.make_phase), ("POST", "/api/phase/unmake", self.unmake_phase),
            ("POST", "/api/phase/done", self.phase_done),
            ("POST", "/api/milestone/create", self.create_milestone), ("POST", "/api/milestone/done", self.done),
            ("POST", "/api/plan/dates", self.dates), ("POST", "/api/plan/scope", self.scope),
            ("GET", "/api/plan/scope-creep", self.scope_creep),
            ("POST", "/api/plan/task/create", self.create_plan_task), ("POST", "/api/plan/task/update", self.update_plan_task),
            ("POST", "/api/plan/task/unplan", self.unplan_task),
            ("POST", "/api/plan/role/create", self.create_role), ("POST", "/api/plan/role/update", self.rename_role),
            ("POST", "/api/plan/role/fill", self.fill_role), ("POST", "/api/plan/role/remove", self.remove_role),
            ("GET", "/api/plan_templates", self.templates), ("POST", "/api/plan_template/create", self.create_template),
            ("POST", "/api/plan_template/rename", self.rename_template),
            ("POST", "/api/plan_template/remove", self.remove_template),
            ("POST", "/api/plan_template/item", self.add_item), ("POST", "/api/plan_template/item/update", self.update_item),
            ("POST", "/api/plan_template/item/remove", self.remove_item),
            ("POST", "/api/plan_template/task", self.add_task), ("POST", "/api/plan_template/task/remove", self.remove_task),
            ("POST", "/api/plan_template/task/update", self.update_task),
            ("POST", "/api/plan_template/apply", self.apply), ("POST", "/api/plan_template/save", self.save),
        ]
        for method, path, handler in routes:
            router.add(method, path, _answer(handler))

    def plan(self, req: BaseHTTPRequestHandler) -> Dict:
        return dict(self._plan.plan(), applied=self._templates.applied(), tasks=self._plan_tasks.tasks(),
                    roles=self._plan_tasks.roles(), scope=self._plan.scopes())

    def scope(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        project_id = int_field(p, "project_id")
        if "final" not in p:
            raise BadRequest("final must be true or false")
        return {"project_id": project_id, "scope_final_day": self._plan.set_scope(project_id, bool_field(p, "final"))}

    def scope_creep(self, req: BaseHTTPRequestHandler) -> Dict:
        raw = req.query.get("project_id", "")
        # isdigit alone passes Unicode digits such as "²" that int() refuses.
        if not (raw.isascii() and raw.isdigit()):
            raise BadRequest("project_id must be a whole number")
        return self._plan.scope_creep(int(raw))

    def create_phase(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        note_id = self._plan.create_phase(int_field(p, "project_id"), p.get("title"), p.get("start"), p.get("end"))
        return {"note": self._notes.get(note_id)}

    def make_phase(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        self._plan.make_phase(int_field(p, "id"), p.get("start"), p.get("end"))
        return {"note": self._notes.get(int_field(p, "id"))}

    def unmake_phase(self, req: BaseHTTPRequestHandler) -> Dict:
        note_id = int_field(read_json(req), "id")
        self._plan.unmake_phase(note_id)
        return {"note": self._notes.get(note_id)}

    def phase_done(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return {"ok": True, "done_day": self._plan.set_phase_done(int_field(p, "id"), bool_field(p, "done"))}

    def create_milestone(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        note_id = self._plan.create_milestone(int_field(p, "owner_id"), p.get("title"), p.get("day"))
        return {"note": self._notes.get(note_id)}

    def done(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return self._plan.set_milestone_done(int_field(p, "id"), bool_field(p, "done"))

    def dates(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        values = {key: p[key] for key in ("start", "end", "day") if key in p}
        return {"changes": self._plan.set_dates(int_field(p, "id"), values, p.get("reason", ""))}

    def create_plan_task(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return {"task": self._plan_tasks.create(int_field(p, "phase_id"), _plan_task_values(p))}

    def update_plan_task(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return {"task": self._plan_tasks.update(int_field(p, "id"), _plan_task_values(p))}

    def unplan_task(self, req: BaseHTTPRequestHandler) -> Dict:
        self._plan_tasks.unplan(int_field(read_json(req), "id"))
        return {"ok": True}

    def create_role(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return {"role": self._plan_tasks.create_role(int_field(p, "project_id"), p.get("name"))}

    def rename_role(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return {"role": self._plan_tasks.rename_role(int_field(p, "id"), p.get("name"))}

    def fill_role(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return self._plan_tasks.fill_role(int_field(p, "id"), int_field(p, "person_id"))

    def remove_role(self, req: BaseHTTPRequestHandler) -> Dict:
        self._plan_tasks.remove_role(int_field(read_json(req), "id"))
        return {"ok": True}

    def templates(self, req: BaseHTTPRequestHandler) -> Dict:
        return {"templates": self._templates.list()}

    def create_template(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return self._templates.create(p.get("title"))

    def rename_template(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return self._templates.rename(int_field(p, "id"), p.get("title"))

    def remove_template(self, req: BaseHTTPRequestHandler) -> Dict:
        self._templates.remove(int_field(read_json(req), "id"))
        return {}

    def add_item(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return self._templates.add_item(int_field(p, "template_id"), p.get("kind"), p.get("title"), p.get("start"),
                                        p.get("end"), optional_int_field(p, "phase_id"),
                                        optional_int_field(p, "block_template_id"),
                                        optional_int_field(p, "note_template_id"))

    def update_item(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        values = {k: p[k] for k in ("title", "start", "end") if k in p}
        if "note_template_id" in p:
            values["note_template_id"] = optional_int_field(p, "note_template_id")
        return self._templates.update_item(int_field(p, "id"), values)

    def remove_item(self, req: BaseHTTPRequestHandler) -> Dict:
        return self._templates.remove_item(int_field(read_json(req), "id"))

    def add_task(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return self._templates.add_task(int_field(p, "item_id"), p.get("title"), optional_int_field(p, "parent_id"),
                                        p.get("plan_days"), p.get("role_name", ""),
                                        optional_int_field(p, "after_task_id"))

    def update_task(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        values = {key: p[key] for key in ("title", "plan_days", "role_name") if key in p}
        if "after_task_id" in p:
            values["after_task_id"] = optional_int_field(p, "after_task_id")
        return {"task": self._templates.update_task(int_field(p, "id"), values)}

    def remove_task(self, req: BaseHTTPRequestHandler) -> Dict:
        return self._templates.remove_task(int_field(read_json(req), "id"))

    def apply(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return self._templates.apply(int_field(p, "id"), int_field(p, "project_id"), p.get("start"))

    def save(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return self._templates.save_from(int_field(p, "project_id"), p.get("title"))


def _plan_task_values(p: Dict) -> Dict:
    """The plan task fields the request has; ids checked as whole numbers or null."""
    values = {key: p[key] for key in PLAN_TASK_FIELDS if key in p}
    for key in _ID_FIELDS:
        if key in p:
            values[key] = optional_int_field(p, key)
    return values
