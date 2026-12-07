"""The Chromium browsers installed on this computer: the ones that can open an app window
(--app=URL). Firefox and Safari no longer can.

Pure: the platform, environment, `which` and `exists` are injected, so tests build any computer."""
from dataclasses import dataclass
from pathlib import PurePosixPath, PureWindowsPath
from typing import Callable, Dict, List, Mapping, Optional, Sequence, Tuple

__all__ = ["CHROME", "EDGE", "BRAVE", "CHROMIUM", "ORDER", "NAMES", "Browser", "installed"]

CHROME = "chrome"
EDGE = "edge"
BRAVE = "brave"
CHROMIUM = "chromium"
# The order to pick in when the default browser can't open an app window.
ORDER = (CHROME, EDGE, BRAVE, CHROMIUM)
NAMES = {CHROME: "Google Chrome", EDGE: "Microsoft Edge", BRAVE: "Brave", CHROMIUM: "Chromium"}

Which = Callable[[str], Optional[str]]
Exists = Callable[[str], bool]


@dataclass(frozen=True)
class Browser:
    family: str
    name: str
    path: str


_WINDOWS_ROOTS = ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA")
_WINDOWS_FILES = {
    CHROME: r"Google\Chrome\Application\chrome.exe",
    EDGE: r"Microsoft\Edge\Application\msedge.exe",
    BRAVE: r"BraveSoftware\Brave-Browser\Application\brave.exe",
    CHROMIUM: r"Chromium\Application\chrome.exe",
}
_MAC_APPS = {
    CHROME: "Google Chrome.app/Contents/MacOS/Google Chrome",
    EDGE: "Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    BRAVE: "Brave Browser.app/Contents/MacOS/Brave Browser",
    CHROMIUM: "Chromium.app/Contents/MacOS/Chromium",
}
_LINUX_COMMANDS = {
    CHROME: ("google-chrome", "google-chrome-stable"),
    EDGE: ("microsoft-edge", "microsoft-edge-stable"),
    BRAVE: ("brave-browser",),
    CHROMIUM: ("chromium", "chromium-browser"),
}


def installed(platform: str, environ: Mapping[str, str], which: Which, exists: Exists,
              home: str = "") -> List[Browser]:
    """Each Chromium family found, once, in ORDER: (family, display name, program path)."""
    found = []
    for family in ORDER:
        path = _first_found(family, platform, environ, which, exists, home)
        if path:
            found.append(Browser(family, NAMES[family], path))
    return found


def _first_found(family: str, platform: str, environ: Mapping[str, str], which: Which,
                 exists: Exists, home: str) -> Optional[str]:
    if platform == "win32":
        return _first_existing(_windows_paths(family, environ), exists)
    if platform == "darwin":
        return _first_existing(_mac_paths(family, home), exists)
    for command in _LINUX_COMMANDS[family]:
        path = which(command)
        if path:
            return path
    return None


def _first_existing(paths: Sequence[str], exists: Exists) -> Optional[str]:
    for path in paths:
        if exists(path):
            return path
    return None


def _windows_paths(family: str, environ: Mapping[str, str]) -> List[str]:
    folders = _windows_folders(environ)
    return [str(PureWindowsPath(folder, _WINDOWS_FILES[family])) for folder in folders]


def _windows_folders(environ: Mapping[str, str]) -> List[str]:
    # Windows' environment ignores case; an injected dict may not, so match it ourselves.
    lowered: Dict[str, str] = {key.lower(): value for key, value in environ.items()}
    folders = []
    for name in _WINDOWS_ROOTS:
        value = lowered.get(name.lower(), "").strip()
        if value and value not in folders:
            folders.append(value)
    return folders


def _mac_paths(family: str, home: str) -> List[str]:
    roots: Tuple[str, ...] = ("/Applications",)
    if home:
        roots += (str(PurePosixPath(home, "Applications")),)
    return [str(PurePosixPath(root, _MAC_APPS[family])) for root in roots]
