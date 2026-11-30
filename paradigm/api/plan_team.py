"""Endpoints for a project's Team on the Gantt (080-gantt-queue): each one's capacity there.
GET /api/plan's "team" comes from the same repository (plans.py).

POST /api/plan/team         {project_id, person_id | role_id | you: true, capacity (1-100), dry_run?}
                            -> {member: Member, plan_end_before, plan_end, saved}: plan_end* the latest
                            end of the project's open steps ('' with none); a dry run keeps nothing
                            (saved false). 400 bad capacity, not exactly one of person_id, role_id or
                            you, a role of another project, a filled role, an archived project;
                            404 no such project, person or role
POST /api/plan/team/remove  {project_id, person_id}  -> {ok}; 409 while they have open steps here
Member: {kind: you|person|role, id (null for you), name ("You"), capacity, steps, booked_days,
        work_days, free_from ('' with no open steps), filled_by: {id, name} | null, roles: [ids]}
"""
from http.server import BaseHTTPRequestHandler
from typing import Dict, Optional, Tuple

from paradigm.api.answers import answering
from paradigm.db.notes_repo import NotFound
from paradigm.db.plan_repo import NotInAProject
from paradigm.db.plan_team_repo import BadCapacity, PlanTeamRepository, StillBooked
from paradigm.notes.schedule import BadSchedule
from paradigm.web.requests import BadRequest, bool_field, int_field, read_json
from paradigm.web.router import Router

_answer = answering({NotFound: 404, BadCapacity: 400, BadSchedule: 400, NotInAProject: 400, BadRequest: 400,
                     StillBooked: 409})
_ONE_OF = "Give one of person_id, role_id or you"


class PlanTeamApi:
    def __init__(self, team: PlanTeamRepository):
        self._team = team

    def register(self, router: Router) -> None:
        router.add("POST", "/api/plan/team", _answer(self.set_capacity))
        router.add("POST", "/api/plan/team/remove", _answer(self.remove))

    def set_capacity(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        project_id = int_field(p, "project_id")
        who = _who(p)
        return self._team.set_capacity(project_id, who, p.get("capacity"), dry_run=bool_field(p, "dry_run"))

    def remove(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        self._team.remove_person(int_field(p, "project_id"), int_field(p, "person_id"))
        return {"ok": True}


def _who(p: Dict) -> Tuple[str, Optional[int]]:
    """("you", None), ("person", id) or ("role", id): exactly one of them given."""
    given = [key for key in ("person_id", "role_id") if p.get(key) is not None]
    you = p.get("you") is True
    if len(given) + you != 1:
        raise BadRequest(_ONE_OF)
    if you:
        return "you", None
    return given[0].split("_")[0], int_field(p, given[0])
