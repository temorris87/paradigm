"""Full-text search over the search_text index (042_search_index.sql): note bodies, meetings'
agendas and task notes. The only code that reads search_text; the triggers in the migration
write it. Picking the line and its marks is paradigm/notes/search_text.py's."""
import sqlite3
from typing import Dict, List

from paradigm.db.connection import Database
from paradigm.notes.search_text import hit_line, holds_all, match_expression, short_words

__all__ = ["SearchRepository"]

# Every note under an archived one (only a top-level note carries archived_at), itself too.
_ARCHIVED = (
    "WITH RECURSIVE archived (id) AS ("
    " SELECT id FROM notes WHERE archived_at IS NOT NULL"
    " UNION SELECT notes.id FROM notes JOIN archived ON notes.parent_id = archived.id) "
)

# A task's hit lives on its task's note; trashed notes and removed tasks never show. Order:
# live first, then bm25 (lower is better), then the note edited last.
_HITS = _ARCHIVED + (
    "SELECT search_text.text, search_text.kind, search_text.ref_id, search_text.field,"
    " notes.id AS note_id, notes.id IN archived AS archived "
    "FROM search_text "
    "LEFT JOIN tasks ON search_text.kind = 'task' AND tasks.id = search_text.ref_id "
    "JOIN notes ON notes.id = CASE search_text.kind WHEN 'task' THEN tasks.note_id ELSE search_text.ref_id END "
    "WHERE search_text MATCH ? AND notes.deleted_at IS NULL"
    " AND (search_text.kind <> 'task' OR tasks.removed_at IS NULL) "
    "ORDER BY archived, bm25(search_text), notes.updated_at DESC, search_text.rowid"
)


class SearchRepository:
    def __init__(self, db: Database):
        self._db = db

    def search(self, words: List[str], limit: int) -> Dict:
        """The fields holding every word, at most limit of them, as hits:
        {hits: [{kind, id, note_id, field, line, text, marks, archived}], more}. Words shorter
        than MIN_WORD only narrow; with no longer word there is nothing to look up."""
        expression = match_expression(words)
        if expression is None:
            return {"hits": [], "more": 0}
        narrowing = short_words(words)
        with self._db.reading() as conn:
            rows = [row for row in conn.execute(_HITS, (expression,))
                    if holds_all(row["text"], narrowing)]
        return {"hits": [_hit(row, words) for row in rows[:limit]], "more": max(0, len(rows) - limit)}


def _hit(row: sqlite3.Row, words: List[str]) -> Dict:
    line, text, marks = hit_line(row["text"], words)
    task = row["kind"] == "task"
    return {
        "kind": "task" if task else "note",
        "id": row["ref_id"],
        "note_id": row["note_id"],
        "field": row["field"],
        "line": line,
        "text": text,
        "marks": marks,
        "archived": bool(row["archived"]),
    }
