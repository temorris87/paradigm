"""Endpoint for what you worked on, day by day (paradigm/db/worked_repo.py), for the Week's
Worked On tab.

GET /api/worked?from=D&to=D  -> {days: [{day, notes: [ids], tasks: [ids]}]}
                                (from <= to, at most 62 days apart, both included; only days
                                with something on them, ascending; each id list ascending and
                                live only: notes not trashed, tasks not removed and not on a
                                trashed note. 400 {error} for a bad day, from after to, or a
                                range over 62 days)
Notes are those whose body (or a meeting's agenda, or a question's answer text) changed that
day; tasks those whose title or notes changed. Done, Met, Decided and Answered come from the
tasks, meetings and records the page reads already.
"""
from http.server import BaseHTTPRequestHandler
from typing import Dict

from paradigm.api.answers import answering
from paradigm.db.worked_repo import WorkedRepository
from paradigm.notes.worked import BadRange, BadWhen
from paradigm.web.router import Router

_answer = answering({BadWhen: 400, BadRange: 400})


class WorkedApi:
    def __init__(self, worked: WorkedRepository):
        self._worked = worked

    def register(self, router: Router) -> None:
        router.add("GET", "/api/worked", _answer(self.days))

    def days(self, req: BaseHTTPRequestHandler) -> Dict:
        return {"days": self._worked.days(req.query.get("from", ""), req.query.get("to", ""))}
