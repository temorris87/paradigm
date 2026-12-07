import plistlib
import subprocess
import tempfile
import unittest
from pathlib import Path

from paradigm.browser.candidates import BRAVE, CHROME, CHROMIUM, EDGE
from paradigm.browser.default_browser import (OTHER, default_family, family_of, linux_desktop_entry,
                                              mac_http_handler)


class FamilyOfTest(unittest.TestCase):
    def test_windows_prog_ids(self) -> None:
        self.assertEqual(family_of("ChromeHTML"), CHROME)
        self.assertEqual(family_of("MSEdgeHTM"), EDGE)
        self.assertEqual(family_of("BraveHTML"), BRAVE)
        self.assertEqual(family_of("ChromiumHTM.ABC123"), CHROMIUM)
        self.assertEqual(family_of("FirefoxURL-308046B0AF4A39CB"), OTHER)

    def test_mac_bundle_ids(self) -> None:
        self.assertEqual(family_of("com.google.chrome"), CHROME)
        self.assertEqual(family_of("com.microsoft.edgemac"), EDGE)
        self.assertEqual(family_of("com.brave.Browser"), BRAVE)
        self.assertEqual(family_of("org.chromium.Chromium"), CHROMIUM)
        self.assertEqual(family_of("com.apple.safari"), OTHER)

    def test_linux_desktop_names(self) -> None:
        self.assertEqual(family_of("google-chrome.desktop"), CHROME)
        self.assertEqual(family_of("microsoft-edge.desktop"), EDGE)
        self.assertEqual(family_of("brave-browser.desktop"), BRAVE)
        self.assertEqual(family_of("chromium-browser.desktop"), CHROMIUM)
        self.assertEqual(family_of("firefox.desktop"), OTHER)

    def test_empty_is_unknown(self) -> None:
        self.assertIsNone(family_of(None))
        self.assertIsNone(family_of("  "))


class DefaultFamilyTest(unittest.TestCase):
    def test_reader_result(self) -> None:
        self.assertEqual(default_family("win32", reader=lambda: "MSEdgeHTM"), EDGE)

    def test_missing_registry_key_gives_none(self) -> None:
        def missing():
            raise FileNotFoundError("no UserChoice")
        self.assertIsNone(default_family("win32", reader=missing))

    def test_any_error_gives_none(self) -> None:
        def broken():
            raise ValueError("garbled")
        self.assertIsNone(default_family("darwin", reader=broken))


class MacPlistTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "launchservices.plist"

    def write(self, data) -> None:
        with open(self.path, "wb") as handle:
            plistlib.dump(data, handle, fmt=plistlib.FMT_BINARY)

    def test_http_handler(self) -> None:
        self.write({"LSHandlers": [
            {"LSHandlerContentType": "public.html", "LSHandlerRoleAll": "com.apple.safari"},
            {"LSHandlerURLScheme": "http", "LSHandlerRoleAll": "com.google.chrome"},
        ]})
        self.assertEqual(mac_http_handler(self.path), "com.google.chrome")

    def test_no_http_entry_is_none(self) -> None:
        self.write({"LSHandlers": []})
        self.assertIsNone(mac_http_handler(self.path))

    def test_bad_plist_gives_none_family(self) -> None:
        self.path.write_bytes(b"not a plist")
        self.assertIsNone(default_family("darwin", reader=lambda: mac_http_handler(self.path)))

    def test_missing_plist_gives_none_family(self) -> None:
        self.assertIsNone(default_family("darwin", reader=lambda: mac_http_handler(self.path)))


class LinuxXdgTest(unittest.TestCase):
    def test_reads_the_desktop_name(self) -> None:
        calls = []

        def run(args, **options):
            calls.append((args, options["timeout"]))
            return subprocess.CompletedProcess(args, 0, stdout="brave-browser.desktop\n", stderr="")

        self.assertEqual(linux_desktop_entry(run), "brave-browser.desktop")
        self.assertEqual(calls, [(["xdg-settings", "get", "default-web-browser"], 5)])

    def test_failure_is_none(self) -> None:
        def run(args, **options):
            return subprocess.CompletedProcess(args, 1, stdout="", stderr="oops")
        self.assertIsNone(linux_desktop_entry(run))

    def test_no_xdg_settings_gives_none_family(self) -> None:
        def run(args, **options):
            raise FileNotFoundError("xdg-settings")
        self.assertIsNone(default_family("linux", reader=lambda: linux_desktop_entry(run)))

    def test_timeout_gives_none_family(self) -> None:
        def run(args, **options):
            raise subprocess.TimeoutExpired(args, 5)
        self.assertIsNone(default_family("linux", reader=lambda: linux_desktop_entry(run)))


if __name__ == "__main__":
    unittest.main()
