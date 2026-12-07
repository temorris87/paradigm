"""Launch settings: defaults plus command-line overrides."""
import argparse
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional

DEFAULT_HOST = "127.0.0.1"
# The name the browser is sent to. Chrome, Edge and Firefox resolve *.localhost to loopback
# themselves, so it needs no hosts file; the server still binds DEFAULT_HOST only.
BROWSER_HOST = "paradigm.localhost"
# A fixed port gives the app a stable address: the browser keeps local storage per
# address, and a second launch finds the first one there.
DEFAULT_PORT = 8765
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"


def default_data_dir() -> Path:
    return Path.home() / "paradigm-notes"


@dataclass(frozen=True)
class Config:
    data_dir: Path
    static_dir: Path = STATIC_DIR
    host: str = DEFAULT_HOST
    port: int = DEFAULT_PORT
    open_browser: bool = True
    # Open in a Chromium app window (no tabs, no address bar) when one is installed; --tab
    # turns it off and opens a tab in the default browser.
    app_window: bool = True
    # After the last tab closes, wait this long for a reload to reconnect before stopping.
    grace_seconds: float = 10.0
    # With no tab connected for this long, stop even without a beacon: Safari sends none
    # when a tab closes, nor does a browser that quits or crashes.
    idle_seconds: float = 60.0
    # How often an open event stream is sent a keep-alive comment.
    keepalive_seconds: float = 15.0
    # Most event streams open at once (one per tab).
    max_streams: int = 50
    # A trashed note can be restored for this many days; then it is deleted for good.
    trash_days: int = 7

    @property
    def emails_dir(self) -> Path:
        """Where the .msg files attached to tasks are saved, a folder per task."""
        return self.data_dir / "emails"

    @property
    def url(self) -> str:
        """The bind address, which the launcher probes."""
        return "http://{}:{}/".format(self.host, self.port)

    @property
    def browser_url(self) -> str:
        """The address the launcher opens in the browser."""
        return "http://{}:{}/".format(BROWSER_HOST, self.port)


def parse_args(argv: Optional[List[str]] = None) -> Config:
    parser = argparse.ArgumentParser(
        prog="paradigm", description="Start Paradigm and open it in the browser."
    )
    parser.add_argument("--port", type=int, default=DEFAULT_PORT,
                        help="port to serve on (default %(default)s)")
    parser.add_argument("--data", type=Path, default=None,
                        help="data folder (default ~/paradigm-notes)")
    parser.add_argument("--no-browser", action="store_true",
                        help="start the server without opening a browser")
    parser.add_argument("--tab", action="store_true",
                        help="open a tab in the default browser, not an app window")
    args = parser.parse_args(argv)
    data_dir = args.data.expanduser() if args.data else default_data_dir()
    return Config(data_dir=data_dir, port=args.port, open_browser=not args.no_browser,
                  app_window=not args.tab)
