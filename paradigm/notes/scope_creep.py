"""The Scope Creep report of a project: which phases and milestones moved after its scope was
finalized, by how many working days, and the moves themselves. Pure: it is built from the rows
plan_repo.py reads, with the holidays the Gantt skips."""
from datetime import date
from typing import Collection, Dict, List, Mapping, Sequence

from paradigm.notes.days import working_days_between
from paradigm.notes.schedule import WORKED_OUT_REASON

__all__ = ["build_report", "empty_report"]


def empty_report(project_id: int, title: str) -> Dict:
    """A project whose scope is not finalized: nothing is counted yet."""
    return {"project_id": project_id, "project_title": title, "scope_final_day": "", "moved_count": 0,
            "move_count": 0, "end_slip_days": 0, "items": []}


def build_report(project_id: int, title: str, scope_final_day: str, items: Sequence[Mapping],
                 changes: Sequence[Mapping], holidays: Collection[date] = ()) -> Dict:
    """items: every live phase and milestone of the project ({note_id, kind, title, baseline_start,
    baseline_end, start, end}; a milestone's start and end are its day). changes: their logged
    moves since scope_final_day ({id, note_id, field, old, new, changed_at, reason}). Only the
    items that moved are listed, the biggest slip first (ties: title order)."""
    if not scope_final_day:
        return empty_report(project_id, title)
    by_note: Dict[int, List[Mapping]] = {}
    for change in changes:
        by_note.setdefault(change["note_id"], []).append(change)
    listed = [_item(item, by_note[item["note_id"]], holidays) for item in items if item["note_id"] in by_note]
    listed.sort(key=lambda each: (-each["slip_days"], each["title"].casefold(), each["note_id"]))
    return {"project_id": project_id, "project_title": title, "scope_final_day": scope_final_day,
            "moved_count": len(listed), "move_count": sum(_moves(by_note[each["note_id"]]) for each in listed),
            "end_slip_days": _end_slip(items, holidays), "items": listed}


def _moves(changes: Sequence[Mapping]) -> int:
    """How many moves the changes are: one edit of a start and end together logs two rows with
    the same changed_at and reason, and counts once (as the Gantt's slip does)."""
    return len({(each["changed_at"], each["reason"]) for each in changes})


def _item(item: Mapping, changes: Sequence[Mapping], holidays: Collection[date]) -> Dict:
    newest_first = sorted(changes, key=lambda each: (each["changed_at"], each["id"]), reverse=True)
    return {"note_id": item["note_id"], "kind": item["kind"], "title": item["title"],
            "baseline_start": item["baseline_start"], "baseline_end": item["baseline_end"],
            "start": item["start"], "end": item["end"],
            "slip_days": _between(item["baseline_end"], item["end"], holidays),
            "changes": [_change(each, holidays) for each in newest_first]}


def _change(change: Mapping, holidays: Collection[date]) -> Dict:
    return {"changed_at": change["changed_at"], "field": change["field"], "old": change["old"],
            "new": change["new"], "delta_days": _between(change["old"], change["new"], holidays),
            "reason": change["reason"], "worked_out": change["reason"] == WORKED_OUT_REASON}


def _end_slip(items: Sequence[Mapping], holidays: Collection[date]) -> int:
    """When the work ends now against when it was first planned to: the latest end of all the
    project's phases and milestones, moved or not."""
    if not items:
        return 0
    return _between(max(each["baseline_end"] for each in items), max(each["end"] for each in items), holidays)


def _between(first: str, last: str, holidays: Collection[date]) -> int:
    return working_days_between(date.fromisoformat(first), date.fromisoformat(last), holidays)
