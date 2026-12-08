"""The browser driver's choice of window after one closes, with fake sessions: no browser starts."""
import contextlib
import io
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))

import browser_drive  # noqa: E402
import webdriver  # noqa: E402


class PickTargetTest(unittest.TestCase):
    def test_current_still_open_stays(self) -> None:
        self.assertEqual(browser_drive.pick_target(["a", "b"], {"a": "", "b": ""}, "b"), ("b", False))

    def test_current_gone_gives_the_first_open(self) -> None:
        self.assertEqual(browser_drive.pick_target(["a", "b", "c"], {"a": "", "b": ""}, "c"), ("a", True))

    def test_saved_order_skips_closed_windows(self) -> None:
        self.assertEqual(browser_drive.pick_target(["a", "b", "c"], {"c2": "", "b": ""}, "c"), ("b", True))

    def test_a_window_not_in_the_saved_order(self) -> None:
        self.assertEqual(browser_drive.pick_target(["a"], {"z": ""}, "a"), ("z", True))

    def test_nothing_open_gives_none(self) -> None:
        handle, _ = browser_drive.pick_target(["a", "b"], {}, "a")
        self.assertIsNone(handle)


class FakeSession:
    def __init__(self, handles):
        self.handles = handles
        self.switched = None
        self.closed = False

    def windows(self):
        return [(h, f"http://127.0.0.1/{h}") for h in self.handles]

    def switch(self, handle):
        self.switched = handle

    def move_to_open_window(self):
        return False

    def close(self):
        self.closed = True


def drive(argv, session):
    """Runs one command against `session`; returns (exit code, stdout, stderr)."""
    out, err = io.StringIO(), io.StringIO()
    with mock.patch.object(browser_drive, "load_state", return_value={"browser": "chrome", "target": "a"}), \
            mock.patch.object(browser_drive, "connect", return_value=session), \
            contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        code = browser_drive.main(argv)
    return code, out.getvalue(), err.getvalue()


class WindowCommandTest(unittest.TestCase):
    def test_out_of_range_says_the_range(self) -> None:
        session = FakeSession(["a", "b"])
        code, _, err = drive(["window", "5"], session)
        self.assertEqual(code, 1)
        self.assertIn("E: no window 5 (0..1)", err)
        self.assertIsNone(session.switched)
        self.assertTrue(session.closed)

    def test_negative_is_out_of_range(self) -> None:
        code, _, err = drive(["window", "-1"], FakeSession(["a", "b"]))
        self.assertEqual(code, 1)
        self.assertIn("E: no window -1 (0..1)", err)

    def test_in_range_switches(self) -> None:
        session = FakeSession(["a", "b"])
        code, _, _ = drive(["window", "1"], session)
        self.assertEqual(code, 0)
        self.assertEqual(session.switched, "b")

    def test_no_window_open(self) -> None:
        code, _, err = drive(["window", "0"], FakeSession([]))
        self.assertEqual(code, 1)
        self.assertIn("E: no browser window is open; stop, then start again", err)

    def test_connect_with_no_window_open(self) -> None:
        err = io.StringIO()
        with mock.patch.object(browser_drive, "load_state", return_value={"browser": "chrome"}), \
                mock.patch.object(browser_drive, "connect", side_effect=browser_drive.NoWindowError()), \
                contextlib.redirect_stderr(err):
            self.assertEqual(browser_drive.main(["text"]), 1)
        self.assertIn("E: no browser window is open; stop, then start again", err.getvalue())


class FakeDriver:
    """A WebDriver session whose current window has closed."""

    def __init__(self, handles):
        self.handles = handles
        self.current = None
        self.ran = []

    def run(self, script, *args):
        if self.current is None:
            raise webdriver.WebDriverError("no such window: browsing context has been discarded")
        self.ran.append(script)
        return "http://127.0.0.1/" + self.current if "location.href" in script else "page text"

    def windows(self):
        return self.handles

    def switch(self, handle):
        self.current = handle


class WebDriverRetryTest(unittest.TestCase):
    def session(self, handles):
        driver = FakeDriver(handles)
        with mock.patch.object(webdriver, "Session", return_value=driver), \
                contextlib.redirect_stderr(io.StringIO()):
            session = browser_drive.WebDriverSession({"driver_port": 1, "session": "s"})
        return session, driver

    def test_connecting_moves_to_the_first_open_window(self) -> None:
        err = io.StringIO()
        driver = FakeDriver(["w1", "w2"])
        with mock.patch.object(webdriver, "Session", return_value=driver), contextlib.redirect_stderr(err):
            browser_drive.WebDriverSession({"driver_port": 1, "session": "s"})
        self.assertEqual(driver.current, "w1")
        self.assertIn("note: the window it was on closed; now on window 0 (http://127.0.0.1/w1)", err.getvalue())

    def test_a_command_that_loses_its_window_runs_once_more(self) -> None:
        session, driver = self.session(["w1"])
        driver.current = None  # the window closed after connecting
        err = io.StringIO()
        with mock.patch.object(browser_drive, "load_state", return_value={"browser": "firefox"}), \
                mock.patch.object(browser_drive, "connect", return_value=session), \
                contextlib.redirect_stdout(io.StringIO()) as out, contextlib.redirect_stderr(err):
            code = browser_drive.main(["text"])
        self.assertEqual(code, 0)
        self.assertEqual(out.getvalue().strip(), "page text")
        self.assertIn("now on window 0", err.getvalue())

    def test_no_window_open(self) -> None:
        driver = FakeDriver([])
        with mock.patch.object(webdriver, "Session", return_value=driver), \
                self.assertRaises(browser_drive.NoWindowError):
            browser_drive.WebDriverSession({"driver_port": 1, "session": "s"})

    def test_other_errors_are_not_retried(self) -> None:
        calls = []

        def fails(args, state, session):
            calls.append(1)
            raise webdriver.WebDriverError("no such element: .x")

        with self.assertRaises(webdriver.WebDriverError):
            browser_drive.run_once_more_if_lost(fails, None, {}, FakeSession(["a"]))
        self.assertEqual(len(calls), 1)


class ChromeMoveTest(unittest.TestCase):
    def test_attaches_to_the_first_open_window_and_saves_it(self) -> None:
        state = {"debug_port": 1, "target": "gone", "windows": ["main", "gone"]}
        browser = mock.Mock()
        err = io.StringIO()
        with mock.patch.object(browser_drive.cdp, "Browser", return_value=browser), \
                mock.patch.object(browser_drive.cdp, "pages", return_value={"main": "http://127.0.0.1/"}), \
                mock.patch.object(browser_drive, "save") as save, contextlib.redirect_stderr(err):
            browser_drive.ChromeSession(state)
        browser.attach.assert_called_once_with("main")
        self.assertEqual(state["target"], "main")
        self.assertEqual(state["windows"], ["main"])
        save.assert_called()
        self.assertIn("note: the window it was on closed; now on window 0 (http://127.0.0.1/)", err.getvalue())

    def test_no_window_open(self) -> None:
        browser = mock.Mock()
        with mock.patch.object(browser_drive.cdp, "Browser", return_value=browser), \
                mock.patch.object(browser_drive.cdp, "pages", return_value={}), \
                self.assertRaises(browser_drive.NoWindowError):
            browser_drive.ChromeSession({"debug_port": 1, "target": "gone", "windows": ["gone"]})
        browser.close.assert_called_once()


if __name__ == "__main__":
    unittest.main()
