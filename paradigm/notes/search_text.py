"""Full-text search's words and lines (103-full-text-search). Pure: db/search_repo.py asks the
index for the fields holding every word, and this picks the line a hit shows and marks it.

The index (db/migrations/042_search_index.sql) splits text into trigrams, so only a word of
MIN_WORD characters or more can be looked up there; a shorter one only narrows the fields
found by the others."""
import re
from typing import List, Optional, Tuple

MIN_WORD = 3
MAX_QUERY = 200
# The longest line sent back; the page trims it again for display.
MAX_LINE = 400
# How much of a long line is kept before its first mark.
_LEAD = 100

Mark = List[int]


def query_words(query: str) -> List[str]:
    """The typed words, split on spaces, repeats (ignoring case) dropped, in their order."""
    words, seen = [], set()
    for word in query.split():
        key = word.casefold()
        if key not in seen:
            seen.add(key)
            words.append(word)
    return words


def long_words(words: List[str]) -> List[str]:
    return [word for word in words if len(word) >= MIN_WORD]


def short_words(words: List[str]) -> List[str]:
    return [word for word in words if len(word) < MIN_WORD]


def match_expression(words: List[str]) -> Optional[str]:
    """The FTS5 query asking for every long word (AND), each a quoted string so that
    punctuation and FTS5's own keywords (OR, NOT, NEAR) are only text. None: no long word."""
    terms = ['"{}"'.format(word.replace('"', '""')) for word in long_words(words)]
    return " ".join(terms) if terms else None


def holds(text: str, word: str) -> bool:
    return re.search(re.escape(word), text, re.IGNORECASE) is not None


def holds_all(text: str, words: List[str]) -> bool:
    return all(holds(text, word) for word in words)


def hit_line(text: str, words: List[str]) -> Tuple[int, str, List[Mark]]:
    """(0-based line, its text, marks) for a field that matched: the first line holding every
    word, else the first holding any. The line is cut to MAX_LINE characters around its first
    mark; marks are [start, end) offsets in what is sent."""
    lines = text.split("\n")
    number = _first_line(lines, lambda line: holds_all(line, words))
    if number is None:
        number = _first_line(lines, lambda line: any(holds(line, word) for word in words))
    if number is None:
        number = 0
    line = lines[number]
    return (number,) + _trimmed(line, marks_in(line, words))


def marks_in(line: str, words: List[str]) -> List[Mark]:
    """Every occurrence of every word in line, ignoring case, sorted, overlaps joined."""
    spans = sorted(match.span() for word in words
                   for match in re.finditer(re.escape(word), line, re.IGNORECASE) if word)
    joined: List[Mark] = []
    for start, end in spans:
        if joined and start < joined[-1][1]:
            joined[-1][1] = max(joined[-1][1], end)
        else:
            joined.append([start, end])
    return joined


def _first_line(lines: List[str], test) -> Optional[int]:
    return next((number for number, line in enumerate(lines) if test(line)), None)


def _trimmed(line: str, marks: List[Mark]) -> Tuple[str, List[Mark]]:
    if len(line) <= MAX_LINE:
        return line, marks
    first = marks[0][0] if marks else 0
    start = max(0, min(first - _LEAD, len(line) - MAX_LINE))
    end = start + MAX_LINE
    kept = [[max(a, start) - start, min(b, end) - start] for a, b in marks if a < end and b > start]
    return line[start:end], kept
