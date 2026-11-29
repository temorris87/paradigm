"""No key caps inside labels (docs/features/071-labels.md).

A button, tab or link reads as its label alone ("Gantt", not "Gantt g p"); keys stay
discoverable through tooltips, prose hints and the places built to show keys. This check scans
`static/js` for the ways a key cap is drawn (`keyCap(`, `element("kbd"`, a bare `"kbd"`) and
allows them only in those hint surfaces. The capture sheet draws its tabs and its foot strip in
one file, so there only the foot strip (the `sheetHints()` block) may draw caps. Each problem
names the file and line. The scanner takes a `static` folder so it can be tested on a generated
tree as well as run on the real one.
"""
import re
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
STATIC = REPO / "static"

# The places for keys: the hint bar, the `?` list, the palette, triage, the `\` menu, the
# follow overlay and the folder browser's hints.
HINT_SURFACES = {Path("js") / name for name in (
    "ui/key-hints.js",
    "ui/keys-dialog.js",
    "palette/palette.js",
    "triage/triage.js",
    "notes/leader-menu-view.js",
    "ui/follow-overlay.js",
    "files/folder-browser.js",
)}
CAPTURE_SHEET = Path("js") / "notes" / "capture-sheet.js"
FOOT_STRIP_START = "sheetHints("
FOOT_STRIP_END = "}));"

KEY_CAP = re.compile(r"\bkeyCap\(|[\"'`]kbd[\"'`]")
COMMENT_LINE = re.compile(r"^\s*(?://|/?\*)")


def where(static: Path, path: Path, line: int) -> str:
    return f"{path.relative_to(static.parent).as_posix()}:{line}"


def app_js(static: Path):
    return sorted(p for p in (static / "js").rglob("*.js") if "vendor" not in p.relative_to(static).parts)


def foot_strip_lines(lines: list) -> set:
    """The line numbers of the capture sheet's foot strip: from `sheetHints(` to its `}));`."""
    allowed, inside = set(), False
    for number, text in enumerate(lines, start=1):
        if FOOT_STRIP_START in text:
            inside = True
        if inside:
            allowed.add(number)
            if FOOT_STRIP_END in text:
                inside = False
    return allowed


def key_caps_in_labels(static: Path) -> list:
    problems = []
    for path in app_js(static):
        relative = path.relative_to(static)
        if relative in HINT_SURFACES:
            continue
        lines = path.read_text(encoding="utf-8").split("\n")
        allowed = foot_strip_lines(lines) if relative == CAPTURE_SHEET else set()
        for number, text in enumerate(lines, start=1):
            # A comment may name keyCap(); only code draws one.
            if number in allowed or COMMENT_LINE.match(text) or not KEY_CAP.search(text):
                continue
            problems.append(f"{where(static, path, number)}: a key cap inside a label; "
                            "keep keys in tooltips and the hint surfaces")
    return problems


def report(problems: list) -> str:
    return "\n" + "\n".join(problems)


class RealTreeTest(unittest.TestCase):
    """The check on the app's own static folder."""

    def test_no_key_caps_inside_labels(self) -> None:
        problems = key_caps_in_labels(STATIC)
        self.assertEqual(problems, [], report(problems))


class SampleTree:
    """A generated static folder with key caps only where they are allowed."""

    def __init__(self, root: Path) -> None:
        self.static = root / "static"
        self.write("js/ui/key-hints.js",
                   "export function keyCap(text) {\n  const node = document.createElement(\"kbd\");\n"
                   "  return node;\n}\n")
        self.write("js/palette/palette.js", "foot.append(element(\"kbd\", \"key\", key));\n")
        self.write("js/notes/capture-sheet.js",
                   "import { keyCap } from \"../ui/key-hints.js\";\n"
                   "tab.append(element(\"span\", \"\", label));\n"
                   "caps.replaceChildren(...sheetHints().map(({ cap, words }) => {\n"
                   "  hint.append(keyCap(cap), \" \", words);\n"
                   "  return hint;\n"
                   "}));\n")
        self.write("js/hubs/dash-head.js",
                   "// Once drew keyCap(key) after the text; the tooltip keeps the key.\n"
                   "node.title = `${text} (${key})`;\n")
        self.write("js/vendor/lib.js", "x(\"kbd\");\n")

    def write(self, name: str, text: str) -> Path:
        path = self.static / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")
        return path

    def append(self, name: str, text: str) -> None:
        path = self.static / name
        path.write_text(path.read_text(encoding="utf-8") + text, encoding="utf-8", newline="\n")


class ChecksTest(unittest.TestCase):
    """The check itself, on a generated tree: clean passes, each kind of slip is caught."""

    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.tree = SampleTree(Path(folder.name))
        self.static = self.tree.static

    def test_clean_tree_passes(self) -> None:
        problems = key_caps_in_labels(self.static)
        self.assertEqual(problems, [], report(problems))

    def test_key_cap_put_back_into_a_button_names_the_line(self) -> None:
        self.tree.append("js/hubs/dash-head.js", "node.append(\" \", keyCap(key));\n")
        self.assertEqual(key_caps_in_labels(self.static), [
            "static/js/hubs/dash-head.js:3: a key cap inside a label; "
            "keep keys in tooltips and the hint surfaces"])

    def test_kbd_element_is_caught(self) -> None:
        self.tree.write("js/hubs/hub-panel.js", "\nnode.append(element(\"kbd\", \"hub__tool-key\", k));\n")
        self.assertEqual([p.split(": ")[0] for p in key_caps_in_labels(self.static)],
                         ["static/js/hubs/hub-panel.js:2"])

    def test_bare_kbd_in_any_quotes_is_caught(self) -> None:
        self.tree.write("js/ui/dialog.js", "a('kbd');\nb(`kbd`);\nc(\"kbd\");\n")
        self.assertEqual([p.split(": ")[0] for p in key_caps_in_labels(self.static)],
                         ["static/js/ui/dialog.js:1", "static/js/ui/dialog.js:2", "static/js/ui/dialog.js:3"])

    def test_capture_sheet_tab_cap_is_caught_but_foot_strip_is_not(self) -> None:
        self.tree.write("js/notes/capture-sheet.js",
                        "tab.append(element(\"span\", \"\", label), \" \", keyCap(k));\n"
                        "caps.replaceChildren(...sheetHints().map(({ cap, words }) => {\n"
                        "  hint.append(keyCap(cap), \" \", words);\n"
                        "}));\n"
                        "save.append(keyCap(\"Enter\"));\n")
        self.assertEqual([p.split(": ")[0] for p in key_caps_in_labels(self.static)],
                         ["static/js/notes/capture-sheet.js:1", "static/js/notes/capture-sheet.js:5"])

    def test_hint_surfaces_and_comments_are_allowed(self) -> None:
        self.tree.append("js/palette/palette.js", "node.append(keyCap(item.hint));\n")
        self.tree.append("js/hubs/dash-head.js", "  /* keyCap( was here */\n")
        self.assertEqual(key_caps_in_labels(self.static), [])

    def test_a_word_ending_in_keycap_is_not_a_call(self) -> None:
        self.tree.append("js/hubs/dash-head.js", "const n = noKeyCap(x) + \"kbds\";\n")
        self.assertEqual(key_caps_in_labels(self.static), [])


if __name__ == "__main__":
    unittest.main()
