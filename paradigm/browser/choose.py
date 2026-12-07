"""Which installed browser gets the app window. Pure."""
from typing import Optional, Sequence

from paradigm.browser.candidates import ORDER, Browser

__all__ = ["choose"]


def choose(installed: Sequence[Browser], default_family: Optional[str]) -> Optional[Browser]:
    """The default browser if it can open an app window, else the first installed in ORDER;
    None when no Chromium browser is installed."""
    by_family = {browser.family: browser for browser in installed}
    if default_family in by_family:
        return by_family[default_family]
    for family in ORDER:
        if family in by_family:
            return by_family[family]
    return None
