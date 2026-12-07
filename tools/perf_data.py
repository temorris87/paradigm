"""Fill a new data folder with a big, made-up data set, for performance testing (spec 096).

  python tools/perf_data.py DIR [--scale 1.0] [--seed 1] [--today YYYY-MM-DD]

At scale 1.0: 12 areas, 80 projects, 300 people, 5,000 notes (in hubs and Resources' folders,
with wiki links and @mentions), 20,000 tasks (subtasks, due dates, follow-ups, notes), 2,000
PNG images (made here with zlib, linked from notes and tasks' notes), about 2,500 meetings over
two years (attendees, agendas, decisions and questions), this week's meetings and blocks of
time, timesheet codes, time off and an on-call rota. Every name is invented (Acme, Northwind).

It writes through Paradigm's own repositories (paradigm/db/*_repo.py) after running the
migrations, so the data is what the app itself would have stored. The same --seed (and
--today) gives the same data. It refuses a folder that already holds a paradigm.db, and
anywhere under ~/paradigm-notes: it only ever makes a new, throwaway data set.

It also writes perf-manifest.json in DIR: the ids tools/perf_run.py drives (the biggest
project, a busy area and person, the longest notes, a common word to search for).
"""
import argparse
import datetime
import json
import os
import pathlib
import random
import struct
import sys
import time
import zlib

REPO = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO))

from paradigm.db.connection import DB_FILE_NAME, Database  # noqa: E402
from paradigm.db.folders_repo import FolderRepository  # noqa: E402
from paradigm.db.follow_ups_repo import FollowUpRepository  # noqa: E402
from paradigm.db.images_repo import ImageRepository, image_url  # noqa: E402
from paradigm.db.meetings_repo import MeetingRepository  # noqa: E402
from paradigm.db.migrate import migrate  # noqa: E402
from paradigm.db.notes_repo import NoteRepository  # noqa: E402
from paradigm.db.oncall_repo import OnCallRepository  # noqa: E402
from paradigm.db.people_repo import PeopleRepository  # noqa: E402
from paradigm.db.records_repo import RecordRepository  # noqa: E402
from paradigm.db.tasks_repo import TaskRepository  # noqa: E402
from paradigm.db.time_repo import TimeRepository  # noqa: E402
from paradigm.db.topics_repo import TopicRepository  # noqa: E402
from paradigm.notes.mentions import Mention  # noqa: E402

MANIFEST = "perf-manifest.json"
# The set at scale 1.0, and the least any scale makes (so a tiny set still has every kind).
BASE = {"areas": 12, "projects": 80, "people": 300, "notes": 5000, "tasks": 20000, "images": 2000,
        "meetings": 2500, "folders": 24}
LEAST = {"areas": 2, "projects": 3, "people": 6, "notes": 20, "tasks": 60, "images": 6, "meetings": 12,
         "folders": 2}
# The word perf_run.py types in the palette: in many titles, as a common word would be.
COMMON_WORD = "review"
MEETING_DAYS = 730

FIRST = ["Ada", "Ben", "Chloe", "Dev", "Elena", "Farid", "Grace", "Hugo", "Iris", "Jonas", "Kira", "Liam", "Mira",
         "Nils", "Olga", "Priya", "Quinn", "Rosa", "Sami", "Tara", "Umar", "Vera", "Wes", "Xenia", "Yuki", "Zane",
         "Anouk", "Bram", "Cleo", "Dario", "Esme", "Felix", "Greta", "Hamid", "Ines", "Joel", "Lena", "Marco",
         "Nadia", "Otto"]
LAST = ["Park", "Ortiz", "Nakamura", "Patel", "Rossi", "Haddad", "Liu", "Brandt", "Okafor", "Lindqvist", "Moreau",
        "Varga", "Sato", "Keller", "Novak", "Duarte", "Ferro", "Halvorsen", "Ibarra", "Janssen", "Kowal", "Lucero",
        "Marsh", "Nygaard", "Oyelaran", "Pereira", "Quist", "Reyes", "Strand", "Tanaka"]
ORGS = ["Acme", "Acme", "Acme", "Northwind", "Contoso Labs", "Fabrikam", "Globex"]
JOBS = ["Engineer", "Senior engineer", "Product manager", "Designer", "Data analyst", "Engineering manager",
        "Account lead", "Solutions architect", "Director", "QA lead", "Support lead", "Finance partner"]
TOPICS = ["Billing", "Onboarding", "Search", "Reporting", "Warehouse", "Portal", "Payments", "Identity", "Mobile app",
          "Data platform", "Pricing", "Support desk", "Analytics", "Compliance", "Integrations", "Release train",
          "Inventory", "Logistics", "Forecasting", "Notifications"]
THINGS = ["review", "plan", "runbook", "notes", "design", "checklist", "retro", "proposal", "budget", "roadmap",
          "spec", "rollout", "metrics", "risks", "interview notes", "estimate", "migration", "handover"]
AREA_NAMES = ["Team", "Client delivery", "Hiring", "Platform health", "Security", "Finance", "Vendor management",
              "Customer success", "Architecture", "Operations", "Learning", "Community"]
VERBS = ["Draft", "Review", "Send", "Confirm", "Update", "Check", "Book", "Write", "Fix", "Plan", "Share", "Agree"]
WORDS = ("the a we they team plan release customer budget scope risk migration review deadline service report "
         "dashboard incident vendor contract meeting estimate feature backlog sprint quarter launch rollout "
         "metric survey design data warehouse portal invoice account partner cost timeline milestone test "
         "should will might needs agreed raised moved blocked waiting ready next because after before with "
         "for on in to from by and but so then also still again").split()
SERIES = [("Team stand-up", 1, "09:00", "09:15"), ("Weekly sync", 7, "10:00", "11:00"),
          ("Planning", 14, "13:00", "14:00"), ("Steering committee", 28, "15:00", "16:00"),
          ("Design review", 7, "14:00", "15:00"), ("Ops review", 7, "11:00", "11:30"),
          ("Customer call", 14, "16:00", "16:45"), ("1:1", 7, "12:00", "12:30")]


def plan(scale: float) -> dict:
    """How many of each kind a scale makes."""
    return {key: max(LEAST[key], round(base * scale)) for key, base in BASE.items()}


class StepClock:
    """A stored timestamp that only ever moves on by a millisecond: the same run, the same rows."""

    def __init__(self, today: datetime.date):
        self.base = datetime.datetime(today.year, today.month, today.day, 7, 0, tzinfo=datetime.timezone.utc)
        self.ticks = 0

    def __call__(self) -> str:
        self.ticks += 1
        moment = self.base + datetime.timedelta(milliseconds=self.ticks)
        return moment.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _same_place(one: pathlib.Path, other: pathlib.Path) -> bool:
    """Two resolved paths, compared as the file system would: macOS and Windows ignore case."""
    return os.path.normcase(str(one)).casefold() == os.path.normcase(str(other)).casefold()


def under_real_notes(folder: pathlib.Path) -> bool:
    """Whether folder is ~/paradigm-notes or inside it (followed through links, any case)."""
    target = folder.expanduser().resolve()
    real = (pathlib.Path.home() / "paradigm-notes").resolve()
    return any(_same_place(place, real) for place in (target, *target.parents))


def refuse(folder: pathlib.Path) -> None:
    """Exit unless folder is a new place for a throwaway data set."""
    target = folder.expanduser().resolve()
    if under_real_notes(target):
        raise SystemExit(f"refusing {target}: it is under ~/paradigm-notes, the real notes")
    if (target / DB_FILE_NAME).exists():
        raise SystemExit(f"refusing {target}: it already holds a {DB_FILE_NAME}")


# --- PNGs -----------------------------------------------------------------------------------

def png(width: int, height: int, rng: random.Random, noisy: float, serial: int = 0) -> bytes:
    """An RGB PNG: a gradient, with a band of noise (noisy: its share of the rows) so the
    files come out in many sizes, as screenshots do. serial goes in its last pixel, so no two
    are the same bytes (the repository keeps one copy of an image per note)."""
    shade = rng.randrange(256)
    reds = bytes(x * 255 // width for x in range(width))
    rows = []
    noise_rows = int(height * noisy)
    for y in range(height):
        if y < noise_rows:
            line = rng.randbytes(width * 3)
        else:
            line = bytearray(width * 3)
            line[0::3] = reds
            line[1::3] = bytes([(shade + y * 255 // height) % 256]) * width
            line[2::3] = bytes([shade]) * width
        rows.append(b"\x00" + bytes(line))
    rows[-1] = rows[-1][:-3] + (serial % (1 << 24)).to_bytes(3, "big")
    raw = b"".join(rows)

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b"")


IMAGE_SIZES = [(48, 48), (160, 120), (320, 240), (640, 400), (960, 540), (1280, 720)]
NOISE = [0.0, 0.0, 0.0, 0.02, 0.05, 0.15]


# --- Text -----------------------------------------------------------------------------------

class Text:
    """Note bodies with wiki links and @mentions, and the link and mention lists a save sends."""

    def __init__(self, rng: random.Random):
        self.rng = rng

    def sentence(self, words: int = 0) -> str:
        count = words or self.rng.randint(6, 16)
        text = " ".join(self.rng.choice(WORDS) for _ in range(count))
        return text[0].upper() + text[1:] + "."

    def body(self, lines: int, titles: list, names: list, link_rate: float = 0.08,
             mention_rate: float = 0.08) -> tuple:
        """(text, links, mentions): lines of headings, paragraphs and bullets."""
        out, links, mentions = [], [], []
        for index in range(lines):
            kind = self.rng.random()
            if index % 25 == 0:
                line = f"## {self.rng.choice(TOPICS)} {self.rng.choice(THINGS)}"
            elif kind < 0.45:
                line = "- " + self.sentence(self.rng.randint(4, 10))
            elif kind < 0.5:
                line = ""
            else:
                line = self.sentence()
            if line and not line.startswith("#"):
                if titles and self.rng.random() < link_rate:
                    target = self.rng.choice(titles)
                    line += f" See [[{target}]]."
                    links.append(target)
                if names and self.rng.random() < mention_rate:
                    name = self.rng.choice(names)
                    line += f" Ask @{name} about it."
                    mentions.append((index, name, line))
            out.append(line)
        text = "\n".join(out) + "\n"
        return text, list(dict.fromkeys(links)), [Mention("body", n, name, ctx) for n, name, ctx in mentions]


# --- The builder ----------------------------------------------------------------------------

class Builder:
    def __init__(self, db: Database, seed: int, today: datetime.date, counts: dict):
        self.rng = random.Random(seed)
        self.today = today
        self.counts = counts
        self.text = Text(self.rng)
        clock = StepClock(today)
        self.done_day = today.isoformat()
        self.notes = NoteRepository(db, clock=clock)
        self.people = PeopleRepository(db, clock=clock)
        self.meetings = MeetingRepository(db, clock=clock)
        self.records = RecordRepository(db, clock=clock)
        self.tasks = TaskRepository(db, clock=clock, today=lambda: self.done_day)
        self.images = ImageRepository(db, clock=clock)
        self.folders = FolderRepository(db, clock=clock)
        self.follow_ups = FollowUpRepository(db, clock=clock)
        self.topics = TopicRepository(db, clock=clock)
        self.time = TimeRepository(db)
        self.oncall = OnCallRepository(db)
        self.titles = set()
        self.person_ids, self.person_names, self.mention_names = [], [], []
        self.areas, self.projects, self.plain, self.meeting_ids = [], [], [], []
        self.task_ids, self.long_notes = [], []
        # Each plain note's links and mentions as made: a save adding images sends them again.
        self.indexes = {}
        self.made = {"images": 0, "records": 0, "sessions": 0, "subtasks": 0}

    def day(self, offset: int) -> str:
        return (self.today + datetime.timedelta(days=offset)).isoformat()

    def unique(self, title: str) -> str:
        """Titles unique across the set, so every wiki link reaches one note."""
        candidate, n = title, 2
        while candidate.lower() in self.titles:
            candidate, n = f"{title} {n}", n + 1
        self.titles.add(candidate.lower())
        return candidate

    def run(self) -> dict:
        steps = [self.make_people, self.make_hubs, self.link_people, self.make_folders, self.make_notes,
                 self.make_meetings, self.make_tasks, self.make_images, self.make_time, self.make_oncall,
                 self.make_topics, self.archive_some]
        for step in steps:
            step()
        return self.manifest()

    # People and hubs.

    def make_people(self) -> None:
        pairs = [(first, last) for last in LAST for first in FIRST]
        self.rng.shuffle(pairs)
        for first, last in pairs[:self.counts["people"]]:
            person_id, _ = self.people.create(first=first, last=last)
            org = self.rng.choice(ORGS)
            self.people.update(person_id, "org", org)
            self.people.update(person_id, "job", self.rng.choice(JOBS))
            domain = org.lower().replace(" ", "") + ".example"
            self.people.update(person_id, "email", f"{first.lower()}.{last.lower()}@{domain}")
            self.person_ids.append(person_id)
            self.person_names.append(f"{first} {last}")
            self.mention_names.append(first + last)
            self.titles.add(f"{first} {last}".lower())

    def make_hubs(self) -> None:
        for index in range(self.counts["areas"]):
            name = self.unique(AREA_NAMES[index % len(AREA_NAMES)])
            area = self.notes.create(None, name, f"Purpose: {self.text.sentence()}\n", links=[])
            self.notes.set_kind(area["id"], "area")
            self.notes.set_time_code(area["id"], f"AR-{100 + index}")
            self.areas.append(area["id"])
        for index in range(self.counts["projects"]):
            client = "Northwind" if index % 3 == 0 else "Acme"
            name = self.unique(f"{client} {self.rng.choice(TOPICS)} {self.rng.choice(['v2', 'rollout', 'migration', 'refresh', 'pilot'])}")
            outcome = self.text.body(self.rng.randint(3, 12), [], self.mention_names)
            project = self.notes.create(None, name, outcome[0], links=outcome[1], mentions=outcome[2])
            self.notes.set_kind(project["id"], "project")
            self.notes.set_area(project["id"], self.areas[index % len(self.areas)])
            if self.rng.random() < 0.6:
                self.notes.set_due(project["id"], self.day(self.rng.randint(-30, 180)))
            if self.rng.random() < 0.1:
                self.notes.set_status(project["id"], "on_hold")
            self.notes.set_time_code(project["id"], f"PRJ-{1000 + index}")
            self.projects.append(project["id"])

    def link_people(self) -> None:
        roles = ["Sponsor", "Lead", "Engineer", "Designer", "Stakeholder", "Reviewer"]
        busy = self.person_ids[0]
        for hub in self.projects + self.areas:
            chosen = set(self.rng.sample(self.person_ids, min(len(self.person_ids), self.rng.randint(3, 12))))
            chosen.add(busy)
            for person in sorted(chosen):
                self.people.link(hub, person, self.rng.choice(roles))

    # Notes.

    def make_folders(self) -> None:
        self.folder_ids = []
        for index in range(self.counts["folders"]):
            parent = self.folder_ids[self.rng.randrange(len(self.folder_ids))] if self.folder_ids and index % 3 == 2 else None
            folder = self.folders.create(parent, f"{self.rng.choice(TOPICS)} library {index + 1}")
            self.folder_ids.append(folder["id"])

    def note_place(self, index: int) -> tuple:
        """(parent id, 'resource' | 'inbox' | None) for the index-th plain note."""
        roll = self.rng.random()
        if roll < 0.12:
            return None, "resource"
        if roll < 0.16:
            return None, "inbox"
        if roll < 0.24:
            return self.projects[0], None
        if roll < 0.40 and self.plain:
            under = self.rng.choice(self.plain[-200:])
            if under["depth"] < 3 and under["parent"] is not None:
                return under["id"], None
        hubs = self.projects if self.rng.random() < 0.75 else self.areas
        return self.rng.choice(hubs), None

    def note_lines(self, index: int, total: int) -> int:
        very_long = max(2, total // 1500)
        if index < very_long:
            return 2000
        if self.rng.random() < 0.02:
            return self.rng.randint(200, 600)
        return self.rng.randint(4, 60)

    def make_notes(self) -> None:
        total = self.counts["notes"]
        depth = {}
        recent_titles = []
        for index in range(total):
            parent, place = self.note_place(index)
            title = self.unique(f"{self.rng.choice(TOPICS)} {self.rng.choice(THINGS)}")
            lines = self.note_lines(index, total)
            text, links, mentions = self.text.body(lines, recent_titles[-400:], self.mention_names)
            note = self.notes.create(parent, title, text, links=links, mentions=mentions)
            self.indexes[note["id"]] = (links, mentions)
            if place == "resource":
                self.notes.set_kind(note["id"], "resource")
                if self.rng.random() < 0.8:
                    self.notes.set_folder(note["id"], self.rng.choice(self.folder_ids))
            depth[note["id"]] = depth.get(parent, 0) + 1
            self.plain.append({"id": note["id"], "parent": parent, "depth": depth[note["id"]], "lines": lines})
            recent_titles.append(title)
            if lines >= 2000:
                self.long_notes.append(note["id"])

    # Meetings, decisions and questions.

    def series_list(self) -> list:
        """(hub, name, every n days, start, end, attendees) until about the meetings asked for."""
        wanted, made, out = self.counts["meetings"], 0, []
        hubs = [self.projects[0]] + self.projects[1:] + self.areas
        index = 0
        while made < wanted:
            name, every, start, end = SERIES[index % len(SERIES)]
            hub = hubs[index % len(hubs)]
            people = self.rng.sample(self.person_ids, min(len(self.person_ids), self.rng.randint(2, 8)))
            if self.person_ids[0] not in people and index % 2 == 0:
                people.append(self.person_ids[0])
            if name == "1:1":
                name = f"1:1 {self.person_names[index % len(self.person_names)].split()[0]}"
                people = [self.person_ids[index % len(self.person_ids)]]
            every = max(every, 7) if name.startswith("Team stand-up") else every
            span = min(MEETING_DAYS, every * (wanted - made))
            count = max(1, span // every)
            out.append((hub, name, every, start, end, people, count))
            made += count
            index += 1
        return out

    def make_meetings(self) -> None:
        for hub, name, every, start, end, people, count in self.series_list():
            first = -self.rng.randint(0, every - 1) if every > 1 else 0
            for n in range(count):
                offset = first - n * every + 7  # a few of each series still to come
                day = self.today + datetime.timedelta(days=offset)
                if day.weekday() >= 5:
                    day -= datetime.timedelta(days=day.weekday() - 4)
                self.make_meeting(hub, name, day.isoformat(), start, end, people)

    def make_meeting(self, hub: int, name: str, day: str, start: str, end: str, people: list) -> None:
        meeting_id, _ = self.meetings.create(hub, name, day, start, end)
        self.meetings.attend(meeting_id, people)
        names = [self.mention_names[self.person_ids.index(p)] for p in people]
        agenda = "\n".join(f"- {self.text.sentence(6)}" for _ in range(self.rng.randint(2, 6))) + "\n"
        self.meetings.save_agenda(meeting_id, agenda, 1, force=True)
        if day <= self.day(0):
            minutes, links, mentions = self.text.body(self.rng.randint(4, 30), [], names, mention_rate=0.2)
            self.notes.save(meeting_id, minutes, 1, force=True, links=links, mentions=mentions)
        else:
            self.notes.save(meeting_id, "", 1, force=True, links=[], mentions=[])
        if self.rng.random() < 0.03:
            self.meetings.set_cancelled(meeting_id, True)
        if self.rng.random() < 0.33 and day <= self.day(0):
            self.make_record(meeting_id, day, people)
        self.meeting_ids.append(meeting_id)

    def make_record(self, meeting_id: int, day: str, people: list) -> None:
        kind = "decision" if self.rng.random() < 0.55 else "question"
        title = f"{self.rng.choice(VERBS)} the {self.rng.choice(TOPICS).lower()} {self.rng.choice(THINGS)}"
        record_id, _ = self.records.create(meeting_id, kind, title, day)
        self.records.involve(record_id, people[:3])
        if kind == "question" and self.rng.random() < 0.6:
            answered = min(self.today, datetime.date.fromisoformat(day) + datetime.timedelta(days=self.rng.randint(0, 20)))
            self.records.answer(record_id, answered.isoformat(), self.text.sentence())
        self.made["records"] += 1

    # Tasks.

    def task_owner(self) -> int:
        roll = self.rng.random()
        if roll < 0.12:
            return self.projects[0]
        if roll < 0.65:
            return self.rng.choice(self.projects)
        if roll < 0.80:
            return self.rng.choice(self.areas)
        if roll < 0.95:
            return self.rng.choice(self.plain)["id"]
        return self.rng.choice(self.meeting_ids)

    def make_tasks(self) -> None:
        wanted = self.counts["tasks"]
        made = 0
        while made < wanted:
            owner = self.task_owner()
            top = self.make_task(owner, None)
            made += 1
            if self.rng.random() < 0.15:
                for _ in range(min(self.rng.randint(1, 4), wanted - made)):
                    sub = self.make_task(owner, top)
                    made += 1
                    self.made["subtasks"] += 1
                    if self.rng.random() < 0.2 and made < wanted:
                        self.make_task(owner, sub)
                        made += 1
                        self.made["subtasks"] += 1

    def make_task(self, owner: int, parent) -> int:
        title = f"{self.rng.choice(VERBS)} the {self.rng.choice(TOPICS).lower()} {self.rng.choice(THINGS)}"
        due = self.day(self.rng.randint(-60, 90)) if self.rng.random() < 0.55 else ""
        notes = self.text.body(self.rng.randint(1, 8), [], self.mention_names)[0] if self.rng.random() < 0.3 else ""
        task_id = self.tasks.create(owner, title, parent, due, notes)["id"]
        self.task_ids.append(task_id)
        if self.rng.random() < 0.3:
            self.tasks.update(task_id, {"estimate_min": self.rng.choice([15, 30, 60, 90, 120, 240])})
        roll = self.rng.random()
        if roll < 0.10:
            self.delegate(task_id)
        elif roll < 0.15:
            self.tasks.set_for(task_id, self.busy_or_any())
        late = bool(due) and due < self.day(0)
        if self.rng.random() < (0.7 if late else 0.25):
            self.done_day = due if late else self.day(-self.rng.randint(0, 120))
            self.tasks.set_done(task_id, True)
        return task_id

    def busy_or_any(self) -> int:
        return self.person_ids[0] if self.rng.random() < 0.3 else self.rng.choice(self.person_ids)

    def delegate(self, task_id: int) -> None:
        self.tasks.delegate(task_id, self.busy_or_any(), self.day(self.rng.randint(-10, 14)))
        if self.rng.random() < 0.3:
            self.follow_ups.log(task_id, "again", self.text.sentence(5), self.day(self.rng.randint(1, 10)),
                                self.day(-self.rng.randint(0, 5)))

    # Images.

    def make_images(self) -> None:
        """Each image goes on a note (three in four) or a task, and its link into that text: the
        sweep at start keeps only linked images."""
        wanted = self.counts["images"]
        on_notes = wanted * 3 // 4
        made = 0
        while made < on_notes:
            note = self.rng.choice(self.plain)
            batch = min(self.rng.randint(1, 3), on_notes - made)
            self.add_note_images(note["id"], batch)
            made += batch
        for _ in range(wanted - on_notes):
            self.add_task_image(self.rng.choice(self.task_ids))

    def next_png(self) -> bytes:
        width, height = self.rng.choice(IMAGE_SIZES)
        return png(width, height, self.rng, self.rng.choice(NOISE), self.made["images"])

    def add_note_images(self, note_id: int, count: int) -> None:
        lines = []
        for _ in range(count):
            stored = self.images.add(note_id, self.next_png())
            lines.append(f"![Screenshot]({image_url(stored['id'])})")
            self.made["images"] += 1
        note = self.notes.get(note_id)
        body = note["body"].rstrip("\n") + "\n\n" + "\n\n".join(lines) + "\n"
        # The image lines hold no link or mention: the note's own are sent as they were made.
        links, mentions = self.indexes[note_id]
        self.notes.save(note_id, body, note["version"], links=links, mentions=mentions)

    def add_task_image(self, task_id: int) -> None:
        task = self.tasks.get(task_id)
        if task.get("removed_at"):
            return
        stored = self.images.add_for_task(task_id, self.next_png())
        notes = (task["notes"] + "\n\n" if task["notes"] else "") + f"![Screenshot]({image_url(stored['id'])})"
        self.tasks.update(task_id, {"notes": notes})
        self.made["images"] += 1

    # The week: blocks of time, time off, the rota, topics.

    def make_time(self) -> None:
        self.time.settings()
        self.time.add_time_off("time_off", self.day(-70), self.day(-66), 0, "Summer break")
        self.time.add_time_off("sick", self.day(-90), "", 0, "")
        monday = self.today - datetime.timedelta(days=self.today.weekday())
        open_tasks = self.task_ids[: max(20, len(self.task_ids) // 50)]
        for week in range(-4, 1):
            for weekday in range(5):
                day = (monday + datetime.timedelta(days=7 * week + weekday)).isoformat()
                for start, end in (("09:30", "11:00"), ("11:15", "12:00"), ("13:00", "14:30"), ("15:00", "16:30")):
                    self.tasks.add_session(self.rng.choice(open_tasks), day, start, end)
                    self.made["sessions"] += 1

    def make_oncall(self) -> None:
        monday = self.today - datetime.timedelta(days=self.today.weekday())
        weeks = []
        for n in range(-12, 13):
            week = (monday + datetime.timedelta(days=7 * n)).isoformat()
            first, second = self.rng.sample(self.person_names, 2)
            weeks.append({"week": week, "roles": [{"role": "Primary", "name": first}, {"role": "Secondary", "name": second}]})
        self.oncall.replace(weeks)

    def make_topics(self) -> None:
        for person in self.person_ids[: max(3, len(self.person_ids) // 8)]:
            for _ in range(self.rng.randint(1, 3)):
                self.topics.create(person, self.text.sentence(5))

    def archive_some(self) -> None:
        for project in self.projects[-max(1, len(self.projects) // 12):]:
            if project != self.projects[0]:
                self.notes.set_archived(project, True)

    # What perf_run.py drives.

    def manifest(self) -> dict:
        busiest_area = self.areas[0]
        return {"project": self.projects[0], "area": busiest_area, "person": self.person_ids[0],
                "long_notes": self.long_notes, "word": COMMON_WORD, "today": self.today.isoformat()}


def build(folder: pathlib.Path, scale: float = 1.0, seed: int = 1, today: datetime.date = None) -> dict:
    """Makes the set in folder (refused as refuse() says). Returns its counts and the manifest."""
    folder = folder.expanduser().resolve()
    refuse(folder)
    today = today or datetime.date.today()
    counts = plan(scale)
    db = Database.in_folder(folder)
    try:
        # A throwaway set: no fsync per transaction, so tens of thousands of them take seconds.
        # The app's own connection keeps SQLite's default.
        with db.reading() as conn:
            conn.execute("PRAGMA synchronous = OFF")
        migrate(db)
        builder = Builder(db, seed, today, counts)
        manifest = builder.run()
        with db.reading() as conn:
            conn.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    finally:
        db.close()
    made = dict(counts, records=builder.made["records"], sessions=builder.made["sessions"],
                subtasks=builder.made["subtasks"], images=builder.made["images"])
    manifest["counts"] = made
    manifest["dir"] = str(folder)
    (folder / MANIFEST).write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("dir", type=pathlib.Path, help="a new data folder (no paradigm.db in it)")
    parser.add_argument("--scale", type=float, default=1.0, help="1.0 = 5,000 notes, 20,000 tasks (default)")
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--today", type=datetime.date.fromisoformat, default=None,
                        help="the day the set is built around (default: today)")
    args = parser.parse_args(argv)
    if args.scale <= 0:
        parser.error("--scale must be above 0")
    started = time.perf_counter()
    manifest = build(args.dir, args.scale, args.seed, args.today)
    seconds = time.perf_counter() - started
    print(json.dumps({"dir": manifest["dir"], "seconds": round(seconds, 1), **manifest["counts"]}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
