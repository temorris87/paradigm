"""A Gantt story's fields and a project's step list (037_gantt_stories.sql). Pure.

A story has an ID like "US1", unique in its project; a new one gets the next number. Its steps
come from the project's step list (Build, Test unless the project says otherwise)."""
import re
import unicodedata
from typing import Iterable, List, Mapping, Optional, Sequence

from paradigm.notes.schedule import LOOP_MESSAGE, BadSchedule

__all__ = ["DEFAULT_STEPS", "MAX_STEPS", "MAX_STEP_NAME", "MAX_CODE", "MAX_STORY_TEXT", "clean_steps",
           "clean_step_name", "clean_code", "clean_story_text", "next_code", "steps_from_text", "steps_to_text",
           "find_step", "loop_message"]

DEFAULT_STEPS = ("Build", "Test")
MAX_STEPS = 12
MAX_STEP_NAME = 40
MAX_CODE = 20
# Story text and acceptance criteria: a few screens of Markdown.
MAX_STORY_TEXT = 20000

_US_NUMBER = re.compile(r"US(\d+)", re.IGNORECASE)


def _one_line(raw: object, what: str, longest: int) -> str:
    if not isinstance(raw, str):
        raise BadSchedule("{} must be text".format(what))
    text = " ".join(raw.split())
    if not text:
        raise BadSchedule("{} can't be blank".format(what))
    if len(text) > longest or any(unicodedata.category(char) == "Cc" for char in text):
        raise BadSchedule("{} must be one line of at most {} characters".format(what, longest))
    return text


def clean_step_name(raw: object) -> str:
    return _one_line(raw, "A step's name", MAX_STEP_NAME)


def clean_steps(raw: object) -> List[str]:
    """A project's step list: 1 to MAX_STEPS names, none blank, none twice (any case)."""
    if not isinstance(raw, list) or not raw:
        raise BadSchedule("A plan needs at least one step")
    if len(raw) > MAX_STEPS:
        raise BadSchedule("A plan has at most {} steps".format(MAX_STEPS))
    names = [clean_step_name(each) for each in raw]
    seen = set()
    for name in names:
        if name.casefold() in seen:
            raise BadSchedule('"{}" is in the list twice'.format(name))
        seen.add(name.casefold())
    return names


def find_step(steps: Sequence[str], name: object) -> Optional[str]:
    """The list's own spelling of a step name given in any case, or None."""
    if not isinstance(name, str):
        return None
    wanted = " ".join(name.split()).casefold()
    return next((each for each in steps if each.casefold() == wanted), None)


def steps_from_text(text: Optional[str]) -> List[str]:
    """The stored list (newline-separated); none stored means the default."""
    names = [line.strip() for line in (text or "").split("\n") if line.strip()]
    return names or list(DEFAULT_STEPS)


def steps_to_text(steps: Iterable[str]) -> str:
    return "\n".join(steps)


def clean_code(raw: object) -> str:
    return _one_line(raw, "A story's ID", MAX_CODE)


def clean_story_text(raw: object, what: str = "A story's text") -> str:
    """Story text or acceptance criteria: plain text (Markdown allowed), empty allowed."""
    if raw is None:
        return ""
    if not isinstance(raw, str) or len(raw) > MAX_STORY_TEXT:
        raise BadSchedule("{} must be text of at most {} characters".format(what, MAX_STORY_TEXT))
    return raw.replace("\r\n", "\n").strip()


def next_code(codes: Iterable[str]) -> str:
    """US<n+1>, n the highest number among the codes that are US<number>."""
    numbers = [int(found.group(1)) for found in (_US_NUMBER.fullmatch(each) for each in codes) if found]
    return "US{}".format(max(numbers, default=0) + 1)


def loop_message(path: Sequence[int], codes: Mapping[int, str]) -> str:
    """'That would make a loop: US1 waits for US2, which waits for US1'."""
    names = [codes.get(each, str(each)) for each in path]
    return "{}: {} waits for {}".format(LOOP_MESSAGE, names[0], ", which waits for ".join(names[1:]))
