"""Opens Paradigm in a Chromium app window (no tab strip, no address bar), or in a tab of the
default browser when no such browser is installed or it won't start.

The browser keeps its normal profile (no --user-data-dir), so sign-ins, extensions and
Paradigm's browser-held settings carry over. Paradigm never waits on it: a browser already
running takes the window and the new process quits."""
import logging
import os
import shutil
import subprocess
import sys
import webbrowser
from pathlib import Path
from typing import Any, Callable, Dict, List, Mapping, Optional

from paradigm.browser.candidates import Browser, installed
from paradigm.browser.choose import choose
from paradigm.browser.default_browser import default_family

__all__ = ["open_app_window", "open_in_tab", "app_command", "detach_options", "find_browser"]

log = logging.getLogger("paradigm")

# The values of subprocess's Windows-only constants, so the options build on any platform.
_DETACHED_PROCESS = 0x00000008
_CREATE_NO_WINDOW = 0x08000000

OpenTab = Callable[[str], object]


def open_app_window(url: str, platform: str = sys.platform, find: Optional[Callable[[], Optional[Browser]]] = None,
                    popen: Callable[..., Any] = subprocess.Popen, open_tab: OpenTab = webbrowser.open,
                    fallback: bool = True) -> bool:
    """True when an app window was asked for; False when it fell back to a tab, or, with
    fallback False (a second window, such as the notepad), when nothing was opened."""
    browser = (find or (lambda: find_browser(platform)))()
    if browser is None:
        log.info("No Chrome, Edge, Brave or Chromium found for an app window")
        if fallback:
            open_in_tab(url, open_tab)
        return False
    try:
        popen(app_command(browser, url), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
              stderr=subprocess.DEVNULL, **detach_options(platform))
    except OSError as error:
        # The browser was moved or deleted since it was found, or may not be run.
        log.warning("Could not start %s (%s): %s", browser.name, browser.path, error)
        if fallback:
            open_in_tab(url, open_tab)
        return False
    log.info("Opened in an app window (%s)", browser.name)
    return True


def open_in_tab(url: str, open_tab: OpenTab = webbrowser.open) -> bool:
    if open_tab(url):
        log.info("Opened in a browser tab")
        return True
    log.warning("No browser could be opened: go to %s", url)
    return False


def find_browser(platform: str = sys.platform, environ: Optional[Mapping[str, str]] = None,
                 which: Callable[[str], Optional[str]] = shutil.which,
                 exists: Callable[[str], bool] = os.path.isfile,
                 read_default: Optional[Callable[[], Optional[str]]] = None) -> Optional[Browser]:
    found = installed(platform, os.environ if environ is None else environ, which, exists,
                      home=str(Path.home()))
    if not found:
        return None
    family = read_default() if read_default else default_family(platform)
    return choose(found, family)


def app_command(browser: Browser, url: str) -> List[str]:
    return [browser.path, "--app=" + url]


def detach_options(platform: str) -> Dict[str, Any]:
    """No console flash under pythonw, and closing Paradigm's console leaves the browser open."""
    if platform == "win32":
        return {"creationflags": _DETACHED_PROCESS | _CREATE_NO_WINDOW}
    return {"start_new_session": True}
