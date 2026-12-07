import unittest

from paradigm.browser.candidates import BRAVE, CHROME, CHROMIUM, EDGE, installed
from paradigm.browser.choose import choose

WINDOWS_ENV = {
    "ProgramFiles": r"C:\Program Files",
    "ProgramFiles(x86)": r"C:\Program Files (x86)",
    "LOCALAPPDATA": r"C:\Users\sample\AppData\Local",
}
EDGE_PATH = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def no_which(_name):
    return None


def only(*paths):
    return lambda path: path in paths


class WindowsCandidatesTest(unittest.TestCase):
    def test_edge_only(self) -> None:
        found = installed("win32", WINDOWS_ENV, no_which, only(EDGE_PATH))
        self.assertEqual([(b.family, b.name, b.path) for b in found],
                         [(EDGE, "Microsoft Edge", EDGE_PATH)])

    def test_every_root_is_searched(self) -> None:
        local_chrome = r"C:\Users\sample\AppData\Local\Google\Chrome\Application\chrome.exe"
        brave = r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"
        chromium = r"C:\Users\sample\AppData\Local\Chromium\Application\chrome.exe"
        found = installed("win32", WINDOWS_ENV, no_which, only(local_chrome, brave, chromium, EDGE_PATH))
        self.assertEqual([b.family for b in found], [CHROME, EDGE, BRAVE, CHROMIUM])
        self.assertEqual(found[0].path, local_chrome)

    def test_environment_names_ignore_case(self) -> None:
        env = {"PROGRAMFILES(X86)": r"C:\Program Files (x86)"}
        self.assertEqual([b.path for b in installed("win32", env, no_which, only(EDGE_PATH))], [EDGE_PATH])

    def test_missing_roots_find_nothing(self) -> None:
        self.assertEqual(installed("win32", {}, no_which, lambda path: True), [])


class MacCandidatesTest(unittest.TestCase):
    def test_applications_and_home_applications(self) -> None:
        chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
        brave = "/Users/sample/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
        found = installed("darwin", {}, no_which, only(chrome, brave), home="/Users/sample")
        self.assertEqual([(b.family, b.path) for b in found], [(CHROME, chrome), (BRAVE, brave)])

    def test_safari_only(self) -> None:
        self.assertEqual(installed("darwin", {}, no_which, only("/Applications/Safari.app"),
                                   home="/Users/sample"), [])


class LinuxCandidatesTest(unittest.TestCase):
    def test_which_names(self) -> None:
        paths = {"google-chrome-stable": "/usr/bin/google-chrome-stable",
                 "chromium-browser": "/usr/bin/chromium-browser"}
        found = installed("linux", {}, paths.get, lambda path: False)
        self.assertEqual([(b.family, b.path) for b in found],
                         [(CHROME, "/usr/bin/google-chrome-stable"), (CHROMIUM, "/usr/bin/chromium-browser")])

    def test_firefox_only(self) -> None:
        paths = {"firefox": "/usr/bin/firefox"}
        self.assertEqual(installed("linux", {}, paths.get, lambda path: False), [])


class ChooseTest(unittest.TestCase):
    def setUp(self) -> None:
        self.both = installed("win32", WINDOWS_ENV, no_which, lambda path: True)

    def test_default_chrome_with_edge_installed(self) -> None:
        self.assertEqual(choose(self.both, CHROME).family, CHROME)

    def test_default_edge_is_kept(self) -> None:
        self.assertEqual(choose(self.both, EDGE).family, EDGE)

    def test_default_firefox_picks_edge(self) -> None:
        edge_only = installed("win32", WINDOWS_ENV, no_which, only(EDGE_PATH))
        self.assertEqual(choose(edge_only, "other").family, EDGE)

    def test_unknown_default_follows_the_order(self) -> None:
        self.assertEqual(choose(self.both, None).family, CHROME)

    def test_default_not_installed_follows_the_order(self) -> None:
        edge_only = installed("win32", WINDOWS_ENV, no_which, only(EDGE_PATH))
        self.assertEqual(choose(edge_only, CHROME).family, EDGE)

    def test_nothing_installed(self) -> None:
        self.assertIsNone(choose([], CHROME))


if __name__ == "__main__":
    unittest.main()
