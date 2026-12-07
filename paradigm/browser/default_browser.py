"""Which browser the operating system opens web links in, as a family key: chrome, edge,
brave, chromium, other, or None when it can't be told. Standard library only; any error
gives None, so the launcher falls back to the order in choose.py."""
import logging
import plistlib
import subprocess
import sys
from pathlib import Path
from typing import Callable, Optional

from paradigm.browser.candidates import BRAVE, CHROME, CHROMIUM, EDGE

__all__ = ["OTHER", "family_of", "default_family", "windows_prog_id", "mac_http_handler",
           "linux_desktop_entry", "XDG_TIMEOUT_SECONDS"]

log = logging.getLogger(__name__)

OTHER = "other"
XDG_TIMEOUT_SECONDS = 5
_USER_CHOICE = r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice"
_MAC_PLIST = "Library/Preferences/com.apple.LaunchServices/com.apple.launchservices.secure.plist"

# Windows ProgIds (MSEdgeHTM, ChromeHTML, BraveHTML, ChromiumHTM.XYZ...), macOS bundle ids and
# Linux .desktop names, lower-cased, by prefix. Chromium before Chrome: "chrome" is its prefix.
_PREFIXES = (
    ("msedge", EDGE), ("com.microsoft.edge", EDGE), ("microsoft-edge", EDGE),
    ("brave", BRAVE), ("com.brave.browser", BRAVE),
    ("chromium", CHROMIUM), ("org.chromium.chromium", CHROMIUM),
    ("chrome", CHROME), ("com.google.chrome", CHROME), ("google-chrome", CHROME),
)

Reader = Callable[[], Optional[str]]


def family_of(identifier: Optional[str]) -> Optional[str]:
    """A ProgId, bundle id or .desktop name made a family key; None for an empty one."""
    if not identifier or not identifier.strip():
        return None
    lowered = identifier.strip().lower()
    for prefix, family in _PREFIXES:
        if lowered.startswith(prefix):
            return family
    return OTHER


def default_family(platform: str = sys.platform, reader: Optional[Reader] = None) -> Optional[str]:
    """The default browser's family. reader is injected by tests; else this platform's own."""
    if reader is None:
        reader = _reader_for(platform)
    try:
        return family_of(reader())
    except Exception as error:  # a missing key, a bad plist, no xdg-settings: all mean "don't know"
        log.debug("could not read the default browser: %r", error)
        return None


def _reader_for(platform: str) -> Reader:
    if platform == "win32":
        return windows_prog_id
    if platform == "darwin":
        return lambda: mac_http_handler(Path.home() / _MAC_PLIST)
    return linux_desktop_entry


def windows_prog_id() -> Optional[str]:
    import winreg  # Windows only, so imported here
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, _USER_CHOICE) as key:
        value, _kind = winreg.QueryValueEx(key, "ProgId")
    return str(value)


def mac_http_handler(plist_path: Path) -> Optional[str]:
    """The bundle id LaunchServices opens http links with; None when none is set (Safari)."""
    with open(plist_path, "rb") as handle:
        data = plistlib.load(handle)
    handlers = data.get("LSHandlers", []) if isinstance(data, dict) else []
    for handler in handlers:
        if isinstance(handler, dict) and str(handler.get("LSHandlerURLScheme", "")).lower() == "http":
            role = handler.get("LSHandlerRoleAll")
            return role if isinstance(role, str) else None
    return None


def linux_desktop_entry(run: Callable[..., subprocess.CompletedProcess] = subprocess.run) -> Optional[str]:
    done = run(["xdg-settings", "get", "default-web-browser"], stdin=subprocess.DEVNULL,
               capture_output=True, text=True, timeout=XDG_TIMEOUT_SECONDS, check=False)
    if done.returncode != 0:
        return None
    return (done.stdout or "").strip() or None
