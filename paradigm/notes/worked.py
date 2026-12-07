"""The range of days /api/worked may be asked for. Pure."""
from datetime import date
from typing import Tuple

from paradigm.notes.meetings import BadWhen, clean_day

__all__ = ["BadRange", "BadWhen", "MAX_RANGE_DAYS", "clean_range"]

# Two months: the page asks for one week; more is a mistake, not a use.
MAX_RANGE_DAYS = 62


class BadRange(ValueError):
    pass


def clean_range(first: object, last: object) -> Tuple[str, str]:
    """(from, to) as 'YYYY-MM-DD', from <= to and at most MAX_RANGE_DAYS apart; else BadWhen
    for a bad day, BadRange for a bad range."""
    first, last = clean_day(first), clean_day(last)
    apart = (date.fromisoformat(last) - date.fromisoformat(first)).days
    if apart < 0:
        raise BadRange("from must not be after to")
    if apart > MAX_RANGE_DAYS:
        raise BadRange("from and to must be at most {} days apart".format(MAX_RANGE_DAYS))
    return first, last
