"""Time Paradigm on a big data set against written budgets, in headless Chrome (spec 096).

  python tools/perf_run.py [--data DIR] [--browser chrome] [--runs 5] [--json out.json]

With no --data it first makes a scale-1.0 set (tools/perf_data.py) in a temporary folder. It
starts its own Paradigm (a free port, --no-browser) and its own headless Chrome (tools/cdp.py),
never browser_drive's session, so a browser check can run beside it. Each step runs --runs
times; the table gives the median and the worst against BUDGETS, and the exit code is 1 when
any median misses its budget. Everything it starts is stopped, and its temporary folders are
deleted, however it ends.

Times are taken inside the page (performance.now, from the key or click that starts a step to
the frame after the page shows the result), so the tool's own round trips are not counted.
The start and the image sweep are timed from Python. Not run in CI: it is slow, and its numbers
belong to the machine it runs on.
"""
import argparse
import datetime
import json
import math
import pathlib
import platform
import shutil
import socket
import statistics
import subprocess
import sys
import tempfile
import time
import urllib.request

TOOLS = pathlib.Path(__file__).resolve().parent
REPO = TOOLS.parent
sys.path.insert(0, str(TOOLS))
sys.path.insert(0, str(REPO))

import cdp  # noqa: E402  (tools/ is not a package)
import perf_data  # noqa: E402

# Milliseconds. A step passes when its median is within its budget (the worst is reported).
BUDGETS = {
    "start": 3000,
    "first_load": 1500,
    "dashboard_project": 500,
    "dashboard_area": 500,
    "dashboard_person": 500,
    "week_plan": 700,
    "week_timesheet": 700,
    "week_oncall": 700,
    "palette": 150,
    "open_note": 400,
    "save": 200,
    "keystroke_live": 150,
    "sweep": 2000,
}
LABELS = {
    "start": "Server start to first 200",
    "first_load": "First load to Today drawn",
    "dashboard_project": "Dashboard: the biggest project",
    "dashboard_area": "Dashboard: an area",
    "dashboard_person": "Dashboard: a busy person",
    "week_plan": "Week: Plan (cached draw)",
    "week_timesheet": "Week: Timesheet",
    "week_oncall": "Week: On call",
    "palette": "Palette: a key to its results",
    "open_note": "Open a long note (note window)",
    "save": "Save :w (round trip)",
    "keystroke_live": "A keystroke to Live",
    "sweep": "Image sweep at start",
}

# How long the page is watched before a step counts as over the limit (">120,000" in the table).
WATCH_MS = 120000

# Put in every page before its own scripts: timing that waits on the page, not on this tool.
#   __perf.watch(cond)          performance.now() at the frame after cond() first holds
#   __perf.arm(type, key, cond) on the next `type` event (a keydown of key, or a click), starts
#                               watching cond; __perf.pending resolves to { t0, t1 }
#   __perf.saves, saveStarts    note saves answered so far, and when each was sent (fetch is
#                               wrapped to see them)
HELPER = r"""
(() => {
  if (window.__perf) return;
  // The page loads over 150 modules: room for the API calls in the resource timings too.
  performance.setResourceTimingBufferSize(5000);
  const frame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  const watch = (cond, { roots = () => [document], timeout = WATCH_MS } = {}) => new Promise((resolve, reject) => {
    const start = performance.now();
    let done = false;
    const finish = (error) => {
      if (done) return;
      done = true;
      observer.disconnect();
      clearInterval(timer);
      if (error) reject(new Error(error));
      else frame().then(() => resolve(performance.now()));
    };
    const check = () => {
      let ok = false;
      try { ok = Boolean(cond()); } catch (error) { ok = false; }
      if (ok) finish(null);
      else if (performance.now() - start > timeout) finish("TOO_SLOW");
    };
    const observer = new MutationObserver(check);
    for (const root of roots()) {
      observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true });
    }
    const timer = setInterval(check, 10);
    check();
  });
  const perf = {
    watch,
    frame,
    saves: 0,
    saveStarts: [],
    pending: null,
    arm(type, key, cond, options = {}) {
      perf.pending = new Promise((resolve, reject) => {
        const handler = (event) => {
          if (type === "keydown" && event.key !== key) return;
          window.removeEventListener(type, handler, true);
          const t0 = performance.now();
          watch(cond, options).then((t1) => resolve({ t0, t1, origin: performance.timeOrigin }), reject);
        };
        window.addEventListener(type, handler, true);
      });
      return true;
    },
  };
  const fetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    if (String(args[0]).includes("/api/note/save")) perf.saveStarts.push(performance.now());
    const answer = await fetch(...args);
    if (String(args[0]).includes("/api/note/save")) perf.saves += 1;
    return answer;
  };
  window.__perf = perf;
})();
""".replace("WATCH_MS", str(WATCH_MS))

# What "drawn" means for each page: its view shown, and rows in it drawn since the step began
# (rows already there are marked old first, as a page kept hidden keeps its last rows).
VIEW = "document.querySelector('main')?.dataset.view"
ROWS = {
    "today": ".home .today__col--next [role=option]",
    "dashboard": ".hub .hub__rows > *",
    "plan": ".cal-week .cal-block",
    "timesheet": ".week-time .time-grid tbody tr",
    "oncall": ".week-oncall .oncall__grid td",
}


def fresh(rows: str) -> str:
    return f"document.querySelector({js(rows + ':not([data-perf-old])')})"


def drawn(page: str, title: str = "") -> str:
    """A JS condition: page ("today", "dashboard", "plan"...) is on screen with new rows."""
    shown = {
        "today": f"{VIEW} === 'home'",
        "dashboard": f"!{VIEW} && (document.querySelector('.dash-head')?.textContent ?? '').includes({js(title)})",
        "plan": f"{VIEW} === 'week' && !document.querySelector('.week-plan').hidden",
        "timesheet": f"{VIEW} === 'week' && !document.querySelector('.week-time').hidden",
        "oncall": f"{VIEW} === 'week' && !document.querySelector('.week-oncall').hidden",
    }[page]
    return f"({shown}) && {fresh(ROWS[page])}"


def mark_old(page: cdp.Page, rows: str) -> None:
    page.run("document.querySelectorAll(arguments[0]).forEach((row) => { row.dataset.perfOld = '1'; });", rows)


# The steps in the order they run; --only picks some (the browser ones load the app first).
GROUPS = ("sweep", "start", "first_load", "dashboards", "week", "palette", "note_window")


class StepError(Exception):
    pass


class TooSlow(StepError):
    """The page did not get there within WATCH_MS: the step's sample is over the limit."""


# Which steps each group times, so a group that fails marks its own steps.
GROUP_STEPS = {"sweep": ["sweep"], "start": ["start"], "first_load": ["first_load"],
               "dashboards": ["dashboard_project", "dashboard_area", "dashboard_person"],
               "week": ["week_plan", "week_timesheet", "week_oncall"], "palette": ["palette"],
               "note_window": ["open_note", "save", "keystroke_live"]}


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def js(value) -> str:
    return json.dumps(value)


# --- Paradigm ---------------------------------------------------------------------------------

class Server:
    """One Paradigm on data, on a free port, its output in log."""

    def __init__(self, data: pathlib.Path, log: pathlib.Path):
        self.port = free_port()
        self.log = open(log, "ab")
        # Resolved here: the server runs in the repo, where a relative folder would land.
        args = [sys.executable, str(REPO / "paradigm.py"), "--data", str(data.resolve()), "--port", str(self.port),
                "--no-browser"]
        self.started = time.perf_counter()
        self.proc = subprocess.Popen(args, cwd=str(REPO), stdout=self.log, stderr=subprocess.STDOUT,
                                     stdin=subprocess.DEVNULL)

    @property
    def base(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    def wait(self, seconds: float = 60) -> float:
        """Milliseconds from the start to the first 200 from /api/ping."""
        end = time.perf_counter() + seconds
        while time.perf_counter() < end:
            if self.proc.poll() is not None:
                raise StepError(f"Paradigm exited with {self.proc.returncode} (see {self.log.name})")
            try:
                with urllib.request.urlopen(self.base + "/api/ping", timeout=2) as resp:
                    if resp.status == 200:
                        return (time.perf_counter() - self.started) * 1000
            except OSError:
                time.sleep(0.005)
        raise StepError("Paradigm did not answer within a minute")

    def stop(self) -> None:
        if self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(10)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait(10)
        self.log.close()


# --- Chrome -----------------------------------------------------------------------------------

class Chrome:
    """A headless Chrome of our own, its profile in root."""

    def __init__(self, root: pathlib.Path):
        exe = cdp.find_chrome()
        if not exe:
            raise SystemExit("Google Chrome is not installed: perf_run.py drives Chrome only")
        self.port = free_port()
        self.log = open(root / "chrome.log", "ab")
        args = cdp.chrome_args(exe, self.port, str(root / "profile"), True)
        self.proc = subprocess.Popen(args, stdout=self.log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL)
        self.browser = None
        try:
            cdp.wait_ready(self.port)
            self.browser = cdp.Browser(self.port)
        except BaseException:
            # Not started (or Ctrl-C): no Chrome left running, no log left open.
            self.proc.kill()
            self.proc.wait(10)
            self.log.close()
            raise

    def page(self, target: str = None, new_window: bool = False) -> cdp.Page:
        if target is None:
            target = self.browser.call("Target.createTarget", {"url": "about:blank", "newWindow": new_window})["targetId"]
        page = self.browser.attach(target)
        page.call("Page.enable")
        page.call("Page.addScriptToEvaluateOnNewDocument", {"source": HELPER})
        return page

    def first_page(self) -> cdp.Page:
        return self.page(next(iter(cdp.pages(self.port))))

    def stop(self) -> None:
        try:
            self.browser.call("Browser.close", timeout=10)
        except (cdp.CdpError, OSError):
            pass
        try:
            self.browser.close()
        except OSError:
            pass
        try:
            self.proc.wait(10)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait(10)
        self.log.close()


def load(page: cdp.Page, url: str) -> None:
    """Navigates and waits until the new document has the helper (it may still be drawing)."""
    try:
        page.run("window.__perfLeaving = true;")
    except cdp.CdpError:
        pass
    page.call("Page.navigate", {"url": url})
    end = time.monotonic() + 30
    while time.monotonic() < end:
        try:
            if page.run("return !window.__perfLeaving && Boolean(window.__perf);"):
                return
        except cdp.CdpError:
            pass  # mid-navigation
        time.sleep(0.02)
    raise StepError(f"the page did not load: {url}")


def run_long(page: cdp.Page, script: str, *args, seconds: float = 180):
    """page.run with room for a slow page: cdp's own calls give up after a minute."""
    expression = f"(async function () {{ {script}\n}}).apply(null, {json.dumps(list(args))})"
    result = page.call("Runtime.evaluate", {"expression": expression, "returnByValue": True, "awaitPromise": True,
                                            "userGesture": True}, timeout=seconds)
    if "exceptionDetails" in result:
        details = result["exceptionDetails"]
        message = (details.get("exception") or {}).get("description") or details.get("text", "script failed")
        if "TOO_SLOW" in message:
            raise TooSlow(f"the page took over {WATCH_MS} ms")
        raise StepError(message)
    return result.get("result", {}).get("value")


def wait_for(page: cdp.Page, cond: str, timeout_ms: int = WATCH_MS) -> float:
    return run_long(page, f"return await window.__perf.watch(() => ({cond}), {{ timeout: {timeout_ms} }});")


def armed_times(page: cdp.Page, kind: str, key, cond: str, act, roots: str = "() => [document]") -> dict:
    """{t0, t1}: the page's clock at the event act() causes, and at the frame after cond holds."""
    page.run(f"return window.__perf.arm({js(kind)}, {js(key)}, () => ({cond}), {{ roots: {roots} }});")
    act()
    times = run_long(page, "return await window.__perf.pending;")
    if not times or times.get("t0") is None or times.get("t1") is None:
        raise StepError(f"the page never saw the {key or kind} this step starts with")
    return times


def armed(page: cdp.Page, kind: str, key, cond: str, act, roots: str = "() => [document]") -> float:
    """Milliseconds from the event act() causes to the frame after cond holds."""
    times = armed_times(page, kind, key, cond, act, roots)
    return times["t1"] - times["t0"]


def press(page: cdp.Page, *keys: str) -> None:
    page.keys([((), key) for key in keys])


def type_text(page: cdp.Page, text: str) -> None:
    press(page, *list(text))


# --- The steps --------------------------------------------------------------------------------

class Run:
    def __init__(self, data: pathlib.Path, root: pathlib.Path, runs: int):
        self.data = data
        self.root = root
        self.runs = runs
        self.manifest = json.loads((data / perf_data.MANIFEST).read_text(encoding="utf-8"))
        self.samples = {key: [] for key in BUDGETS}
        self.errors = {}  # group -> why it stopped
        self.server = None
        self.chrome = None

    def measure(self, key: str, take) -> None:
        """One sample of key: take()'s milliseconds, or infinity when the page passed WATCH_MS."""
        try:
            self.samples[key].append(take())
        except TooSlow:
            self.samples[key].append(math.inf)

    def all(self, only=GROUPS) -> dict:
        """Runs the groups asked for. A group that fails is noted in errors and the rest go on."""
        for group in ("sweep", "start"):
            if group in only:
                self.group(group)
        browser_groups = [group for group in GROUPS[2:] if group in only]
        if not browser_groups:
            return self.samples
        try:
            self.server = Server(self.data, self.root / "server.log")
            self.server.wait()
            self.chrome = Chrome(self.root)
            self.main = self.chrome.first_page()
            self.titles = self.read_titles()
            if "first_load" not in only:
                load(self.main, self.server.base + "/")
        except (StepError, cdp.CdpError, OSError, ValueError, KeyError) as error:
            for group in browser_groups:
                self.errors[group] = f"could not start Paradigm and Chrome: {error}"
            return self.samples
        for group in browser_groups:
            self.group(group)
        return self.samples

    def group(self, group: str) -> None:
        try:
            getattr(self, "time_" + group)()
        except Exception as error:  # noqa: BLE001  any failure: the table still prints
            self.errors[group] = f"{type(error).__name__}: {error}"

    def stop(self) -> None:
        if self.chrome:
            self.chrome.stop()
        if self.server:
            self.server.stop()

    def read_titles(self) -> dict:
        with urllib.request.urlopen(self.server.base + "/api/notes", timeout=60) as resp:
            tree = json.loads(resp.read().decode("utf-8"))
        notes = tree if isinstance(tree, list) else tree.get("notes", [])
        return {note["id"]: note["title"] for note in notes}

    def time_sweep(self) -> None:
        """The start's image sweep, as app.sweep_images runs it, on the same database."""
        from paradigm.app import sweep_images
        from paradigm.db.connection import Database
        from paradigm.db.images_repo import ImageRepository
        from paradigm.db.notes_repo import NoteRepository
        from paradigm.db.tasks_repo import TaskRepository
        for _ in range(self.runs):
            db = Database.in_folder(self.data)
            try:
                started = time.perf_counter()
                sweep_images(ImageRepository(db), NoteRepository(db), TaskRepository(db))
                self.samples["sweep"].append((time.perf_counter() - started) * 1000)
            finally:
                db.close()

    def time_start(self) -> None:
        for n in range(self.runs):
            server = Server(self.data, self.root / f"start-{n}.log")
            try:
                self.samples["start"].append(server.wait())
            finally:
                server.stop()

    def time_first_load(self) -> None:
        source = f"window.__perfLoad = window.__perf.watch(() => ({drawn('today')}));"
        script = self.main.call("Page.addScriptToEvaluateOnNewDocument", {"source": source})["identifier"]
        try:
            for _ in range(self.runs):
                load(self.main, self.server.base + "/")
                self.measure("first_load", lambda: run_long(self.main, "return await window.__perfLoad;"))
        finally:
            self.main.call("Page.removeScriptToEvaluateOnNewDocument", {"identifier": script})

    def to_today(self) -> None:
        """Today shown (not timed): where each main-window step starts, as Tyson's day does."""
        on_today = f"{VIEW} === 'home' && document.querySelector({js(ROWS['today'])})"
        if not self.main.run(f"return Boolean({on_today});"):
            press(self.main, "Escape")
            # The top bar's Today icon: g t is the tray's own key on the Week's Plan.
            self.main.click('.topbar--main [data-icon="today"]')
            wait_for(self.main, on_today)
        run_long(self.main, "await window.__perf.frame();")

    def time_dashboards(self) -> None:
        # Taken in turn, so each opens a dashboard other than the one drawn last.
        dashboards = [("dashboard_project", self.manifest["project"]), ("dashboard_area", self.manifest["area"]),
                      ("dashboard_person", self.manifest["person"])]
        for _ in range(self.runs):
            for key, note_id in dashboards:
                title = self.titles[note_id]
                self.to_today()
                self.palette_with(title)
                mark_old(self.main, ROWS["dashboard"])
                self.measure(key, lambda title=title: armed(self.main, "keydown", "Enter", drawn("dashboard", title),
                                                            lambda: press(self.main, "Enter")))

    def palette_with(self, text: str) -> None:
        """The palette open with text in it (put in at once: this part is not timed)."""
        self.main.click(".topbar__palette")
        wait_for(self.main, "document.querySelector('.palette__box')")
        self.main.run("const box = document.querySelector('.palette__box'); box.value = arguments[0];"
                      "box.dispatchEvent(new Event('input')); await window.__perf.frame();", text)

    def time_week(self) -> None:
        for _ in range(self.runs):
            self.to_today()
            for view in ("plan", "timesheet", "oncall"):
                mark_old(self.main, ROWS[view])
            self.measure("week_plan", lambda: armed(self.main, "keydown", "w", drawn("plan"),
                                                    lambda: press(self.main, "g", "w")))
            for view in ("timesheet", "oncall"):
                selector = f".week-bar__views [data-view={view}]"
                self.measure(f"week_{view}", lambda v=view, s=selector: armed(self.main, "click", None, drawn(v),
                                                                              lambda: self.main.click(s)))
            # The Week opens on the tab it was left on: Plan, for the next run.
            self.main.click(".week-bar__views [data-view=plan]")

    def time_palette(self) -> None:
        """Each key of a common word, typed into the palette: the slowest key of each run."""
        word = self.manifest["word"]
        for _ in range(self.runs):
            self.to_today()
            self.main.click(".topbar__palette")
            wait_for(self.main, "document.querySelector('.palette__box')")
            self.measure("palette", lambda: self.type_into_palette(word))
            press(self.main, "Escape")

    def type_into_palette(self, word: str) -> float:
        """The slowest key: from its keydown to the frame after the list is drawn anew for it."""
        rows = ".palette__list > *"
        worst = 0.0
        for end in range(1, len(word) + 1):
            mark_old(self.main, rows)
            cond = f"document.querySelector('.palette__box')?.value === {js(word[:end])} && {fresh(rows)}"
            char = word[end - 1]
            worst = max(worst, armed(self.main, "keydown", char, cond, lambda c=char: press(self.main, c)))
        return worst

    # The note window.

    def time_note_window(self) -> None:
        long_notes = self.manifest["long_notes"]
        if not long_notes:
            raise StepError("the data set has no long note to open")
        self.note = self.chrome.page(new_window=True)
        load(self.note, f"{self.server.base}/note.html?note={self.manifest['project']}")
        wait_for(self.note, "document.querySelector('pd-editor.app__editor')?.value !== undefined")
        bodies = {note_id: self.note_body(note_id) for note_id in long_notes[:2]}
        for n in range(self.runs):
            note_id = long_notes[n % len(bodies)] if len(bodies) > 1 else long_notes[0]
            if n == 0 or len(bodies) > 1:
                self.measure("open_note", lambda n=note_id: self.open_in_note_window(n, bodies[n]))
        self.time_save()
        self.time_keystroke_live()

    def note_body(self, note_id: int) -> str:
        with urllib.request.urlopen(f"{self.server.base}/api/note?id={note_id}", timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8"))["body"]

    def open_in_note_window(self, note_id: int, body: str) -> float:
        """As the main window opens a note in the note window that is open: on the channel."""
        cond = ("(document.querySelector('pd-editor.app__editor')?.value ?? '').length === "
                f"{len(body)} && document.querySelector('pd-editor.app__editor').value.startsWith({js(body[:200])})")
        self.note.run(f"window.__perfOpen = window.__perf.watch(() => ({cond})); return true;")
        t0 = self.main.run("const t = performance.timeOrigin + performance.now();"
                           "new BroadcastChannel('paradigm').postMessage({ type: 'open', to: 'note', id: arguments[0], at: null });"
                           "return t;", note_id)
        t1 = run_long(self.note, "return performance.timeOrigin + await window.__perfOpen;")
        return t1 - t0

    def time_save(self) -> None:
        for _ in range(self.runs):
            self.measure("save", self.save_once)

    def save_once(self, tries: int = 5) -> float:
        """An edit, then :w at once. The note also saves itself 1 s after the last edit
        (AUTOSAVE_MS): a sample is kept only when :w's save was the one save since the edit."""
        saved = "/(^|\\s)Saved$/.test((document.querySelector('.topbar__save')?.textContent ?? '').trim())"
        for _ in range(tries):
            self.note.run("document.querySelector('pd-editor.app__editor').focus();")
            first = self.note.run("return window.__perf.saveStarts.length;")
            press(self.note, "G", "A")
            type_text(self.note, " x")
            press(self.note, "Escape")
            edited = time.monotonic()
            press(self.note, ":", "w")
            if time.monotonic() - edited > 0.8 or self.note.run("return window.__perf.saveStarts.length;") != first:
                press(self.note, "Escape")  # the autosave may come first: drop :w and try again
                self.settle_saves()
                continue
            cond = f"window.__perf.saveStarts.length > {first} && window.__perf.saves >= window.__perf.saveStarts.length && {saved}"
            times = armed_times(self.note, "keydown", "Enter", cond, lambda: press(self.note, "Enter"))
            starts = self.note.run(f"return window.__perf.saveStarts.slice({first});")
            if len(starts) == 1 and starts[0] >= times["t0"]:
                return times["t1"] - times["t0"]
            self.settle_saves()
        raise StepError(f"the note's autosave raced :w in all {tries} tries")

    def settle_saves(self) -> None:
        """Waits out a pending autosave, so the next try starts with the note saved."""
        time.sleep(1.5)
        wait_for(self.note, "window.__perf.saves >= window.__perf.saveStarts.length")

    def time_keystroke_live(self) -> None:
        press(self.main, "Escape")
        self.main.run("document.activeElement?.blur?.();")
        press(self.main, "g", "n")
        wait_for(self.main, "document.querySelector('main')?.dataset.view === 'live'")
        marker = "Zqv"
        self.note.run("document.querySelector('pd-editor.app__editor').focus();")
        press(self.note, "G", "o")
        type_text(self.note, marker)
        live_has = "(document.querySelector('.live-block--cursor')?.textContent ?? '').includes({text})"
        wait_for(self.main, live_has.format(text=js(marker)))
        typed = marker
        for _ in range(self.runs):
            typed += "k"
            self.measure("keystroke_live", lambda text=typed: self.key_to_live(live_has.format(text=js(text))))
        press(self.note, "Escape")

    def key_to_live(self, cond: str) -> float:
        """A k typed in the note window, on its clock, to the frame Live shows it, on the main one."""
        self.main.run(f"window.__perfLive = window.__perf.watch(() => ({cond})); return true;")
        self.note.run("window.__perfKey = null; window.addEventListener('keydown', () => {"
                      " window.__perfKey = performance.timeOrigin + performance.now(); }, { capture: true, once: true });")
        press(self.note, "k")
        t1 = run_long(self.main, "return performance.timeOrigin + await window.__perfLive;")
        t0 = self.note.run("return window.__perfKey;")
        if t0 is None or t1 is None:
            raise StepError("the note window never saw the key")
        return t1 - t0


# --- Report -----------------------------------------------------------------------------------

def summary(samples: dict, errors: dict = None) -> list:
    """A row per step. result: pass, miss, error (its group failed before every run) or not run."""
    failed = {step for group in (errors or {}) for step in GROUP_STEPS[group]}
    rows = []
    for key, budget in BUDGETS.items():
        values = samples.get(key) or []
        median = statistics.median(values) if values else None
        worst = max(values) if values else None
        result = "not run" if median is None else "pass" if median <= budget else "miss"
        if key in failed:
            result = "error"
        rows.append({"step": key, "label": LABELS[key], "median_ms": shown(median), "worst_ms": shown(worst),
                     "budget_ms": budget, "result": result, "pass": result == "pass",
                     "samples_ms": [shown(value) for value in values]})
    return rows


def shown(value):
    """A time for the report: rounded, ">120000" past the watch's limit, None when not taken."""
    if value is None:
        return None
    return f">{WATCH_MS}" if math.isinf(value) else round(value, 1)


def table(rows: list) -> str:
    def ms(value):
        if value is None:
            return "-"
        return f">{WATCH_MS:,}" if isinstance(value, str) else f"{value:,.0f}"
    width = max(len(row["label"]) for row in rows)
    lines = [f"{'Step':<{width}}  {'Median':>8}  {'Worst':>8}  {'Budget':>8}  Result",
             f"{'-' * width}  {'-' * 8}  {'-' * 8}  {'-' * 8}  ------"]
    for row in rows:
        lines.append(f"{row['label']:<{width}}  {ms(row['median_ms']):>8}  {ms(row['worst_ms']):>8}  "
                     f"{ms(row['budget_ms']):>8}  {row['result']}")
    return "\n".join(lines)


def remove(folder: pathlib.Path) -> None:
    # Chrome and the server let go of their files a moment after they stop (Windows).
    for _ in range(10):
        shutil.rmtree(folder, ignore_errors=True)
        if not folder.exists():
            return
        time.sleep(0.5)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", type=pathlib.Path, help="a folder perf_data.py made (default: a new scale-1.0 set)")
    parser.add_argument("--browser", choices=("chrome",), default="chrome")
    parser.add_argument("--runs", type=int, default=5)
    parser.add_argument("--json", type=pathlib.Path, help="also write the results here")
    parser.add_argument("--only", help="a comma list of: " + ", ".join(GROUPS))
    args = parser.parse_args(argv)
    if args.runs < 1:
        parser.error("--runs must be 1 or more")
    only = tuple(args.only.split(",")) if args.only else GROUPS
    if set(only) - set(GROUPS):
        parser.error("--only takes: " + ", ".join(GROUPS))
    root = pathlib.Path(tempfile.mkdtemp(prefix="paradigm-perf-"))
    run = None
    try:
        data = args.data.expanduser().resolve() if args.data else root / "data"
        if args.data is not None and perf_data.under_real_notes(data):
            raise SystemExit(f"refusing {data}: it is under ~/paradigm-notes, the real notes")
        if args.data is None:
            print("making a scale-1.0 data set (about half a minute)...", file=sys.stderr)
            perf_data.build(data)
        elif not (data / perf_data.MANIFEST).is_file():
            raise SystemExit(f"{data} has no {perf_data.MANIFEST}: make it with tools/perf_data.py")
        run = Run(data, root, args.runs)
        run.all(only)
        rows = summary(run.samples, run.errors)
        print(table(rows))
        if args.json:
            report = {"when": datetime.datetime.now().isoformat(timespec="seconds"), "runs": args.runs,
                      "machine": f"{platform.system()} {platform.release()} {platform.machine()}",
                      "python": platform.python_version(), "counts": run.manifest.get("counts"), "steps": rows,
                      "errors": run.errors}
            args.json.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        for group, why in run.errors.items():
            print(f"E: {group} stopped: {why}", file=sys.stderr)
        if run.errors:
            return 2
        return 0 if all(row["result"] in ("pass", "not run") for row in rows) else 1
    finally:
        if run is not None:
            run.stop()
        remove(root)


if __name__ == "__main__":
    sys.exit(main())
