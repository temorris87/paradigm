"""Reading a pasted list of stories (082-gantt-paste). Pure.

One block per story, most important first; a block starts at a story line ("## US1 · Title")
and runs to the next one. Inside it, key lines (Criteria:, Story:, Waits for:, and one line per
step of the project, "Build: 5 d · Ben Ortiz") give its parts; other lines are its story text,
or, after Criteria:, its criteria. Problems never stop the read: the part with the problem is
left out and reported, and the rest goes in. Who is kept as written; the repository resolves it."""
import re
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Sequence, Tuple

from paradigm.notes.schedule import MAX_PLAN_DAYS, BadSchedule
from paradigm.notes.stories import clean_code, clean_story_text, find_step
from paradigm.notes.tasks import BadTask, clean_task_title

__all__ = ["Block", "Problem", "Parsed", "parse_paste", "MAX_PASTE_CHARS", "MAX_PASTE_STORIES", "NOTHING_TO_ADD"]

MAX_PASTE_CHARS = 200000
MAX_PASTE_STORIES = 200
NOTHING_TO_ADD = "Nothing to add: paste at least one story, starting with ## US1 · Title"

_STORY_LINE = re.compile(r"#{1,3}(?!#)(.*)$")
# Separators that end an ID wherever they are; "-" and "." only with a space after them, so
# an ID like "AB-12" stays whole.
_HARD_SEPARATORS = "·:–—"
_ID_WORD = re.compile(r"[^\s" + _HARD_SEPARATORS + r"]+")
_TITLE_SEPARATOR = re.compile(r"[" + _HARD_SEPARATORS + r"]\s*|[\-.](?:\s+|$)")
_KEY_LINE = re.compile(r"\s*([^:]*?)\s*:(.*)$")
_CRITERIA_KEYS = ("criteria", "acceptance criteria")
_STORY_KEYS = ("story",)
_WAIT_KEYS = ("waits for", "waits on")
_NO_WAITS = ("", "—", "-", "–", "none")
# A name of up to a few words that starts with a letter: what an unknown step looks like.
_STEP_NAME = re.compile(r"[^\W\d_][\w ]{0,39}")
_LOOKS_LIKE_DAYS = re.compile(r"[0-9]+\s*(?:days|day|d)\b", re.IGNORECASE)
_STEP_VALUE = re.compile(r"([0-9]+)\s*(?:days|day|d)?(?:\s*(?:[·\-–—,/]|\bby\b)\s*|\s+|$)(.*)$",
                         re.IGNORECASE | re.DOTALL)


@dataclass
class Block:
    """One story as pasted. steps: {step name (the list's spelling): (days, Who as written)};
    step_lines and waits_line: where they were, for the repository's problems."""
    line: int
    code: str
    title: str
    story_text: str = ""
    criteria: str = ""
    steps: Dict[str, Tuple[int, str]] = field(default_factory=dict)
    waits: List[str] = field(default_factory=list)
    step_lines: Dict[str, int] = field(default_factory=dict)
    waits_line: int = 0


@dataclass(frozen=True)
class Problem:
    line: int
    code: str
    message: str


@dataclass
class Parsed:
    blocks: List[Block]
    problems: List[Problem]


def parse_paste(text: object, steps: Sequence[str]) -> Parsed:
    """The blocks that go in, in paste order, and the problems, in line order. BadSchedule
    when text is not text or is past the limits."""
    if not isinstance(text, str):
        raise BadSchedule("text must be text")
    if len(text) > MAX_PASTE_CHARS:
        raise BadSchedule("A paste is at most {} characters".format(MAX_PASTE_CHARS))
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    starts = [number for number, line in enumerate(lines) if _STORY_LINE.match(line.strip())]
    if len(starts) > MAX_PASTE_STORIES:
        raise BadSchedule("At most {} stories in one paste".format(MAX_PASTE_STORIES))
    problems: List[Problem] = []
    before = lines[:starts[0]] if starts else lines
    first_text = next((number for number, line in enumerate(before) if line.strip()), None)
    if first_text is not None:
        problems.append(Problem(first_text + 1, "", "Line {}: text before the first story (## US1 · Title) is left "
                                                    "out".format(first_text + 1)))
    blocks: List[Block] = []
    seen: Dict[str, str] = {}
    for place, start in enumerate(starts):
        end = starts[place + 1] if place + 1 < len(starts) else len(lines)
        block = _read_block(lines, start, end, steps, problems)
        if block is None:
            continue
        key = block.code.casefold()
        if key in seen:
            problems.append(Problem(block.line, seen[key],
                                    "{} is given twice: the second is left out".format(seen[key])))
            continue
        seen[key] = block.code
        blocks.append(block)
    problems.sort(key=lambda each: each.line)
    return Parsed(blocks, problems)


def _read_block(lines: List[str], start: int, end: int, steps: Sequence[str],
                problems: List[Problem]) -> Optional[Block]:
    """The block from its story line (lines[start]) up to end, or None when its head is bad
    (the problem added)."""
    line = start + 1
    found: List[Problem] = []
    head = _read_head(lines[start].strip(), line, found)
    if head is None:
        problems.extend(found)
        return None
    block = Block(line, *head)
    story, criteria = [], []
    into = story
    for number in range(start + 1, end):
        raw = lines[number]
        into = _read_line(block, raw, number + 1, steps, found, story, criteria, into)
    try:
        block.story_text = clean_story_text("\n".join(story))
        block.criteria = clean_story_text("\n".join(criteria), "Acceptance criteria")
    except BadSchedule as error:
        problems.extend(found)
        problems.append(Problem(line, block.code, "{} · {}: the story is left out".format(block.code, error)))
        return None
    problems.extend(found)
    return block


def _read_head(text: str, line: int, problems: List[Problem]) -> Optional[Tuple[str, str]]:
    """(ID, title) from a story line, or None with a problem."""
    rest = _STORY_LINE.match(text).group(1).strip()
    word = _ID_WORD.match(rest)
    code = word.group(0) if word else ""
    after = rest[len(code):]
    if code.endswith(("-", ".")) and (after == "" or after[0].isspace()):
        stripped = code.rstrip("-.")
        after, code = code[len(stripped):] + after, stripped
    after = after.strip()
    separator = _TITLE_SEPARATOR.match(after)
    if separator:
        after = after[separator.end():].strip()
    if not code or not after:
        problems.append(Problem(line, code, "Line {}: a story starts with ## US1 · Title".format(line)))
        return None
    try:
        return clean_code(code), clean_task_title(after)
    except (BadSchedule, BadTask) as error:
        problems.append(Problem(line, code, "{} · {}: the story is left out".format(code, error)))
        return None


def _read_line(block: Block, raw: str, line: int, steps: Sequence[str], problems: List[Problem],
               story: List[str], criteria: List[str], into: List[str]) -> List[str]:
    """Takes one line into the block; returns where the next plain line goes."""
    key = _KEY_LINE.match(raw)
    if key is None:
        into.append(raw)
        return into
    name, value = " ".join(key.group(1).split()).casefold(), key.group(2).strip()
    if name in _CRITERIA_KEYS:
        if value:
            criteria.append(value)
        return criteria
    if name in _STORY_KEYS:
        if value:
            story.append(value)
        return story
    if name in _WAIT_KEYS:
        block.waits = _read_waits(value)
        block.waits_line = line
        return story
    step = find_step(steps, key.group(1))
    if step is not None:
        _read_step(block, step, value, line, problems)
        return story
    if _STEP_NAME.fullmatch(key.group(1).strip()) and _LOOKS_LIKE_DAYS.match(value):
        problems.append(Problem(line, block.code, '{} · {}: there is no step "{}" in this plan ({})'.format(
            block.code, key.group(1).strip(), key.group(1).strip(), ", ".join(steps))))
        return into
    into.append(raw)
    return into


def _read_step(block: Block, step: str, value: str, line: int, problems: List[Problem]) -> None:
    if step in block.steps:
        problems.append(Problem(line, block.code, "{} · {} is given twice: the second is left out".format(
            block.code, step)))
        return
    found = _STEP_VALUE.match(value)
    days = int(found.group(1)) if found else -1
    if not 0 <= days <= MAX_PLAN_DAYS:
        problems.append(Problem(line, block.code, '{} · {}: "{}": days must be a whole number from 0 to {}'.format(
            block.code, step, value, MAX_PLAN_DAYS)))
        return
    block.steps[step] = (days, found.group(2).strip())
    block.step_lines[step] = line


def _read_waits(value: str) -> List[str]:
    if value.casefold() in _NO_WAITS:
        return []
    codes: List[str] = []
    for each in re.split(r"[,\s]+", value):
        if each and each.casefold() not in (code.casefold() for code in codes):
            codes.append(each)
    return codes
