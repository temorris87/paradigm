"""Endpoints for note templates, which live under the templates area. A template's title and
text are its note's (/api/note/rename, /api/note/save); the tree lists them with kind "template".

GET  /api/template/area      -> {id, title}: the area holding every text and plan template
                                (404 while it is gone; only reads)
POST /api/template/create    {title, body?}   -> {note}, under the templates area
"""
from http.server import BaseHTTPRequestHandler
from typing import Dict

from paradigm.api.answers import answering
from paradigm.db.notes_repo import NoteRepository, NotFound, TitleTaken
from paradigm.db.special_hubs_repo import TemplatesArea
from paradigm.db.templates_repo import TemplateRepository
from paradigm.notes.titles import BadTitle
from paradigm.web.requests import BadRequest, read_json
from paradigm.web.router import Router

_answer = answering({NotFound: 404, TitleTaken: 409, BadTitle: 400, BadRequest: 400})


class TemplatesApi:
    def __init__(self, templates: TemplateRepository, notes: NoteRepository, area: TemplatesArea):
        self._templates = templates
        self._notes = notes
        self._area = area

    def register(self, router: Router) -> None:
        router.add("GET", "/api/template/area", _answer(self.area))
        router.add("POST", "/api/template/create", _answer(self.create))

    def area(self, req: BaseHTTPRequestHandler) -> Dict:
        return self._area.templates_area()

    def create(self, req: BaseHTTPRequestHandler) -> Dict:
        p = read_json(req)
        return {"note": self._notes.get(self._templates.create(p.get("title"), p.get("body", "")))}
