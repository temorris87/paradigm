"""A text template's body made ready to be a note: the Python twin of
static/js/templates/template-text.js fillTemplate, used when a plan template is applied (a
phase or milestone that brings a note). Pure. The same cases are tested on both sides.

    fill_template(body, date, time, title) -> Filled(text, tasks, cursor_at)

{{date}}, {{time}} and {{title}} are filled in as given (on apply {{date}} is the item's start
day as YYYY-MM-DD, as the note window's commands write it); {{cursor}} is taken out, and cursor_at is the
line it was on (None when there is none). Each "- [ ]" box becomes a task instead of a line:
tasks in order, each with the index of the task it is nested under (one level deep, as tasks
go: a box under a subtask counts as a subtask of the same task), and its line leaves the text.
Boxes inside fenced code are text, as the Markdown renderer has it."""
import re
from datetime import date as Date
from typing import List, NamedTuple, Optional

CURSOR = "{{cursor}}"
MAX_TITLE = 500

# A list item with a box: its indent, then "-", "*", "+" or "1." / "1)", then [ ], [x] or [X].
_BOX = re.compile(r"^([ \t]*)(?:[-*+]|\d{1,9}[.)])[ \t]+\[([ xX])\](?:[ \t]+(.*))?$")
_ITEM = re.compile(r"^([ \t]*)(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)")
_FENCE = re.compile(r"^[ \t]{0,3}(```|~~~)")
# The inline marks a task's title loses, as the renderer's plain text has it.
_MARKS = [re.compile(pattern) for pattern in (
    r"\[\[(?:[^\]|]*\|)?([^\]]+)\]\]",                       # [[Page]], [[Page|shown]]
    r"\[([^\]]+)\]\([^)]*\)",                                 # [text](url)
    r"\*\*(.+?)\*\*", r"__(.+?)__", r"~~(.+?)~~", r"`([^`]+)`",
    r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])",             # *em*, not a*b
    r"(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])")]                # _em_, not snake_case


class FilledTask(NamedTuple):
    title: str
    done: bool
    parent: Optional[int]


class Filled(NamedTuple):
    text: str
    tasks: List[FilledTask]
    cursor_at: Optional[int]


def day_text(day: Date) -> str:
    """A day as a filled {{date}} reads: "2026-11-23", ISO everywhere (Tyson, 2026-11-28)."""
    return day.isoformat()


def fill_template(body: object, date: str = "", time: str = "", title: str = "") -> Filled:
    text = body if isinstance(body, str) else ""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("{{date}}", date).replace("{{time}}", time).replace("{{title}}", title)
    lines = text.split("\n")
    tasks, box_lines = _boxes(lines)
    kept = [line for at, line in enumerate(lines) if at not in box_lines]
    cursor_at = next((at for at, line in enumerate(kept) if CURSOR in line), None)
    filled = "\n".join(line.replace(CURSOR, "") for line in kept).rstrip("\n")
    return Filled(filled, tasks, cursor_at)


def _boxes(lines: List[str]):
    """The tasks the boxes make, and the lines they were on."""
    tasks: List[FilledTask] = []
    box_lines = set()
    # Open list items, outermost first: (indent, index of the task they are or sit in, or None).
    open_items: List[tuple] = []
    in_fence = False
    for at, line in enumerate(lines):
        if _FENCE.match(line):
            in_fence = not in_fence
            open_items = []
            continue
        if in_fence or not line.strip():
            continue
        item = _ITEM.match(line)
        if item is None:
            # A line at the left margin ends the list; an indented one continues an item.
            if _indent(line) == 0:
                open_items = []
            continue
        indent = _indent(item.group(1))
        if not open_items and indent >= 4:
            continue   # indented code, not a list
        while open_items and open_items[-1][0] >= indent:
            open_items.pop()
        holder = open_items[-1][1] if open_items else None
        box = _BOX.match(line)
        if box is None:
            # A plain bullet: a box under it belongs to the task the bullet sits in.
            open_items.append((indent, holder))
            continue
        parent = holder
        if parent is not None and tasks[parent].parent is not None:
            parent = tasks[parent].parent
        tasks.append(FilledTask(_title(box.group(3)), box.group(2) != " ", parent))
        box_lines.add(at)
        open_items.append((indent, len(tasks) - 1))
    return tasks, box_lines


def _indent(text: str) -> int:
    return len(text.expandtabs(4)) - len(text.expandtabs(4).lstrip(" "))


def _title(raw: Optional[str]) -> str:
    words = raw or ""
    for mark in _MARKS:
        words = mark.sub(r"\1", words)
    words = " ".join(words.split())[:MAX_TITLE]
    return words or "(no text)"
