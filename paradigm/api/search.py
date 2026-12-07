"""Full-text search (paradigm/db/search_repo.py): the words inside note bodies, meetings'
agendas and task notes. Titles are not searched here (the palette has them already).

GET /api/search?q=…&limit=30
    q      up to 200 characters; every word must be in the same field (AND, ignoring case,
           inside words too). A word shorter than 3 characters only narrows; with no longer
           word the answer is empty.
    limit  1-100, 30 when left out
    -> {hits: [{kind: "note"|"task", id, note_id, field: "body"|"agenda"|"notes", line,
                text, marks: [[start, end]], archived}], more}
       id: the note's (an agenda hit's is its meeting's note) or the task's; note_id: the note
       the hit lives on. line: 0-based in the field. text: that whole line, at most 400
       characters. marks: [start, end) of each typed word in text. more: how many matching
       fields there are beyond limit. Live before archived, then the best match, then the note
       edited last; trashed notes and removed tasks never show.
    400 {"error": "q is too long"}, or a bad limit
"""
from http.server import BaseHTTPRequestHandler
from typing import Dict

from paradigm.api.answers import answering
from paradigm.db.search_repo import SearchRepository
from paradigm.notes.search_text import MAX_QUERY, query_words
from paradigm.web.requests import BadRequest
from paradigm.web.router import Router

DEFAULT_LIMIT = 30
MAX_LIMIT = 100

_answer = answering({BadRequest: 400})


class SearchApi:
    def __init__(self, search: SearchRepository):
        self._search = search

    def register(self, router: Router) -> None:
        router.add("GET", "/api/search", _answer(self.search))

    def search(self, req: BaseHTTPRequestHandler) -> Dict:
        query = req.query.get("q", "")
        if len(query) > MAX_QUERY:
            raise BadRequest("q is too long")
        return self._search.search(query_words(query), _limit(req.query.get("limit")))


def _limit(raw) -> int:
    if raw is None:
        return DEFAULT_LIMIT
    # isdigit alone passes Unicode digits such as "²" that int() refuses.
    if not (raw.isascii() and raw.isdigit()) or not 1 <= int(raw) <= MAX_LIMIT:
        raise BadRequest("limit must be a whole number from 1 to {}".format(MAX_LIMIT))
    return int(raw)
