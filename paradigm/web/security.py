"""Which requests the server answers, and the security headers on every response.

The server listens on 127.0.0.1 only, but any web page open in the browser can still send
requests to it, so two checks run before routing:

- Host must name this server (127.0.0.1:PORT, localhost:PORT or paradigm.localhost:PORT).
  This stops DNS rebinding, where a hostile site points its own domain at 127.0.0.1 to read
  our responses. Browsers resolve *.localhost to loopback themselves, but only the one name
  is ours: any other *.localhost is refused like any other domain.
- /api/ requests must not come from another site: a foreign Origin header, or a
  Sec-Fetch-Site of cross-site / same-site, is refused. This stops forged requests (CSRF).
  Requests with neither header (Python's urllib, curl) are local programs and allowed.
  Static files skip this check: they are the public code of the app.
- /api/ requests must be ones the app's own scripts make (fetch, EventSource, sendBeacon all
  send Sec-Fetch-Dest: empty). Our own pages are same-origin, so a note's Markdown image or a
  link the user follows would otherwise pass the checks above: an <img> pointed at an API path
  could make the server touch a path or hold a stream open. /api/image alone is also drawn as
  an image and opened in a tab by the image viewer. A missing header is a local program.
"""
from typing import Mapping, Optional, Tuple

# paradigm.localhost is the address the launcher opens (Config.browser_url).
LOCAL_HOSTS = ("127.0.0.1", "localhost", "paradigm.localhost")
API_PREFIX = "/api/"
FOREIGN_FETCH_SITES = ("cross-site", "same-site")
SCRIPT_FETCH_DEST = "empty"
# Exact paths, like headers_for: any other spelling only takes "empty", which fails safe.
EXTRA_FETCH_DESTS = {"/api/image": ("image", "document")}

Headers = Tuple[Tuple[str, str], ...]

SECURITY_HEADERS: Headers = (
    # Only our own files; no framing by other sites (the editor will take keystrokes).
    ("Content-Security-Policy",
     "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; "
     "form-action 'self'; frame-ancestors 'none'"),
    ("X-Frame-Options", "DENY"),
    ("X-Content-Type-Options", "nosniff"),
    # Not "no-referrer": under it browsers send "Origin: null" on POSTs, and the Origin
    # check above would then refuse our own closing beacon.
    ("Referrer-Policy", "same-origin"),
    ("Cross-Origin-Resource-Policy", "same-origin"),
)


# Mermaid writes a <style> element and style="" attributes while it lays a diagram out, which
# the app's CSP blocks. It draws in this hidden frame page instead, which alone allows inline
# styles. Scripts stay 'self' only, outside URLs stay barred, and only our own pages may frame it.
DIAGRAM_FRAME_PATH = "/diagram-frame.html"
DIAGRAM_FRAME_HEADERS: Headers = (
    ("Content-Security-Policy",
     "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
     "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"),
    ("X-Frame-Options", "SAMEORIGIN"),
) + tuple(header for header in SECURITY_HEADERS
          if header[0] not in ("Content-Security-Policy", "X-Frame-Options"))


# The image viewer's `o` opens /api/image?id=N in a tab, where the browser draws its own image
# page and styles it inline. That page holds no script of ours, so it gets nothing but the image
# itself and inline styles: stricter than the app's policy everywhere else (default-src 'none').
# Stored images are raster only (images/formats.py), never SVG, so no image can carry a script.
IMAGE_PATH = "/api/image"
IMAGE_HEADERS: Headers = (
    ("Content-Security-Policy",
     "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; "
     "form-action 'none'; frame-ancestors 'none'"),
) + tuple(header for header in SECURITY_HEADERS if header[0] != "Content-Security-Policy")

_HEADERS_BY_PATH = {DIAGRAM_FRAME_PATH: DIAGRAM_FRAME_HEADERS, IMAGE_PATH: IMAGE_HEADERS}


def headers_for(path: str) -> Headers:
    """The security headers for a URL path (no query string): two paths have their own."""
    # An exact match: any other spelling of the path gets the strict headers, which fails safe.
    return _HEADERS_BY_PATH.get(path, SECURITY_HEADERS)


def allowed_hosts(port: int):
    return {"{}:{}".format(host, port) for host in LOCAL_HOSTS}


def allowed_origins(port: int):
    return {"http://{}:{}".format(host, port) for host in LOCAL_HOSTS}


def refusal_reason(path: str, headers: Mapping[str, str], port: int) -> Optional[str]:
    """Why a request must be refused, or None when it may be answered."""
    host = (headers.get("Host") or "").strip().lower()
    if host not in allowed_hosts(port):
        return "unexpected Host {!r}".format(host)
    if not path.startswith(API_PREFIX):
        return None
    fetch_site = (headers.get("Sec-Fetch-Site") or "").strip().lower()
    if fetch_site in FOREIGN_FETCH_SITES:
        return "Sec-Fetch-Site {!r}".format(fetch_site)
    origin = headers.get("Origin")
    if origin is not None and not _own_origin(origin, fetch_site, port):
        return "foreign Origin {!r}".format(origin)
    if not _right_kind(path, headers.get("Sec-Fetch-Dest")):
        return "wrong request kind"
    return None


def _right_kind(path: str, fetch_dest: Optional[str]) -> bool:
    if fetch_dest is None:
        return True
    dest = fetch_dest.strip().lower()
    return dest == SCRIPT_FETCH_DEST or dest in EXTRA_FETCH_DESTS.get(path, ())


def _own_origin(origin: str, fetch_site: str, port: int) -> bool:
    origin = origin.strip().lower()
    if origin in allowed_origins(port):
        return True
    # Browsers may send "null" for our own page in some cases (a strict referrer policy).
    # Pages cannot set Sec-Fetch-Site, and a hostile "null" (a sandboxed frame) arrives
    # as cross-site, so "null" is ours only when the browser says same-origin.
    return origin == "null" and fetch_site == "same-origin"
