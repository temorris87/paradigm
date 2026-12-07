import subprocess
import unittest

from paradigm.browser.candidates import EDGE, Browser
from paradigm.browser.opener import detach_options, find_browser, open_app_window, open_in_tab

URL = "http://paradigm.localhost:8765/"
EDGE_EXE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
EDGE_BROWSER = Browser(EDGE, "Microsoft Edge", EDGE_EXE)
WINDOWS_ENV = {"ProgramFiles(x86)": r"C:\Program Files (x86)"}


class Recorder:
    def __init__(self, error=None, result=True):
        self.calls = []
        self.error = error
        self.result = result

    def __call__(self, *args, **options):
        self.calls.append((args, options))
        if self.error:
            raise self.error
        return self.result


class OpenAppWindowTest(unittest.TestCase):
    def test_windows_edge_only_command_and_flags(self) -> None:
        popen, tab = Recorder(), Recorder()
        find = lambda: find_browser("win32", WINDOWS_ENV, lambda name: None,
                                    lambda path: path == EDGE_EXE, read_default=lambda: None)
        with self.assertLogs("paradigm", level="INFO") as logs:
            opened = open_app_window(URL, platform="win32", find=find, popen=popen, open_tab=tab)
        self.assertTrue(opened)
        self.assertEqual(tab.calls, [])
        (args, options), = popen.calls
        self.assertEqual(args, ([EDGE_EXE, "--app=" + URL],))
        self.assertEqual(options["creationflags"], 0x00000008 | 0x08000000)
        for stream in ("stdin", "stdout", "stderr"):
            self.assertEqual(options[stream], subprocess.DEVNULL)
        self.assertNotIn("start_new_session", options)
        self.assertIn("Opened in an app window (Microsoft Edge)", [r.getMessage() for r in logs.records])

    def test_posix_starts_a_new_session(self) -> None:
        popen = Recorder()
        with self.assertLogs("paradigm", level="INFO"):
            open_app_window(URL, platform="darwin", find=lambda: EDGE_BROWSER, popen=popen, open_tab=Recorder())
        self.assertTrue(popen.calls[0][1]["start_new_session"])
        self.assertNotIn("creationflags", popen.calls[0][1])

    def test_no_chromium_browser_opens_a_tab(self) -> None:
        popen, tab = Recorder(), Recorder()
        find = lambda: find_browser("linux", {}, {"firefox": "/usr/bin/firefox"}.get,
                                    lambda path: False, read_default=lambda: "firefox.desktop")
        with self.assertLogs("paradigm", level="INFO") as logs:
            opened = open_app_window(URL, platform="linux", find=find, popen=popen, open_tab=tab)
        self.assertFalse(opened)
        self.assertEqual(popen.calls, [])
        self.assertEqual(tab.calls, [((URL,), {})])
        self.assertIn("Opened in a browser tab", [r.getMessage() for r in logs.records])

    def test_popen_error_falls_back_to_a_tab_and_says_why(self) -> None:
        popen, tab = Recorder(error=FileNotFoundError(2, "No such file")), Recorder()
        with self.assertLogs("paradigm", level="INFO") as logs:
            opened = open_app_window(URL, platform="win32", find=lambda: EDGE_BROWSER, popen=popen, open_tab=tab)
        self.assertFalse(opened)
        self.assertEqual(tab.calls, [((URL,), {})])
        messages = [r.getMessage() for r in logs.records]
        self.assertTrue(any(m.startswith("Could not start Microsoft Edge") and "No such file" in m
                            for m in messages), messages)
        self.assertIn("Opened in a browser tab", messages)

    def test_find_browser_reads_the_default_only_when_one_is_installed(self) -> None:
        reads = []
        found = find_browser("linux", {}, lambda name: None, lambda path: False,
                             read_default=lambda: reads.append(1))
        self.assertIsNone(found)
        self.assertEqual(reads, [])


class OpenInTabTest(unittest.TestCase):
    def test_logs_the_tab(self) -> None:
        with self.assertLogs("paradigm", level="INFO") as logs:
            self.assertTrue(open_in_tab(URL, Recorder()))
        self.assertEqual([r.getMessage() for r in logs.records], ["Opened in a browser tab"])

    def test_no_browser_at_all(self) -> None:
        with self.assertLogs("paradigm", level="INFO") as logs:
            self.assertFalse(open_in_tab(URL, Recorder(result=False)))
        self.assertIn(URL, logs.records[0].getMessage())


class DetachOptionsTest(unittest.TestCase):
    def test_per_platform(self) -> None:
        self.assertEqual(detach_options("win32"), {"creationflags": 0x08000008})
        self.assertEqual(detach_options("linux"), {"start_new_session": True})


if __name__ == "__main__":
    unittest.main()
