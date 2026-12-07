## Web security (paradigm/web/security.py, applied in handler.py to every request)
- Any page open in the browser can send requests to 127.0.0.1, so before routing:
  - Every request must have Host `127.0.0.1:PORT`, `localhost:PORT` or
    `paradigm.localhost:PORT`. This stops DNS rebinding. Any other `*.localhost` name is
    refused like any other domain: browsers resolve them all to loopback, but only ours is ours.
  - `/api/` requests must not come from another site: a `Sec-Fetch-Site` of cross-site or
    same-site, or a foreign `Origin`, gets 403. This stops CSRF.
  - `/api/` requests must be ones our scripts make: a `Sec-Fetch-Dest` other than `empty`
    (fetch, EventSource, sendBeacon) gets 403 `wrong request kind`; `/api/image`, the exact
    path, also takes `image` and `document`. A missing header passes (local programs). Our
    pages are same-origin, so without this a note's `<img>` could browse a path or hold a
    stream. The renderer also draws images only from `http(s)://` or `/api/image?id=N`
    (`static/js/markdown/urls.js`).
- **The address.** The launcher opens `http://paradigm.localhost:PORT/` (`Config.browser_url`);
  the server still binds and probes `127.0.0.1` only (`Config.url`). Browser storage (key
  hints, recent notes, window placement) is kept per address, so each address starts with its
  own defaults and nothing is copied between them. Both windows share one address, because the
  main window opens the note window relative to itself, so BroadcastChannel keeps working.
- **Every endpoint that reads or changes data must live under `/api/`.** That is what puts it
  behind the Origin check. Use POST (never GET) for anything that changes data.
- Every response carries a CSP (`default-src 'self'`, `frame-ancestors 'none'`), `nosniff`,
  `X-Frame-Options: DENY` and `Referrer-Policy: same-origin`. Never use `no-referrer`: under it
  browsers send `Origin: null` on POSTs and our own requests get refused.
- The CSP forbids inline scripts, inline `style=""` attributes, `eval` and outside URLs. Keep JS
  in modules and styles in `static/css/`.
- Two exceptions, picked by `headers_for(path)` on the exact path (the query string never
  changes it): `/diagram-frame.html`, the hidden frame Mermaid draws in, also allows inline
  styles (`style-src 'self' 'unsafe-inline'`) and may be framed by our own pages only
  (`frame-ancestors 'self'`, `X-Frame-Options: SAMEORIGIN`). Scripts stay `'self'` only.
  `/api/image` gets a stricter policy (`default-src 'none'; img-src 'self'; style-src
  'unsafe-inline'`): the image viewer's `o` opens it in a tab, where the browser's own image
  page styles itself inline (stored images are raster only, never SVG). A missing
  `/favicon.ico`, which that page asks for, is an empty 204. Every other response keeps the
  strict headers; don't add another exception for one library.
- Request bodies are capped at `MAX_BODY_BYTES` (8 MB), checked from Content-Length before the
  body is read. A route may set its own cap (`Router.add(..., max_body=N)`); only the .msg
  upload (`/api/task/email/upload`, 30 MB) does.
- Event streams are capped at `Config.max_streams` (50); past that, 503.
- Every security change is checked in a real browser too. Unit tests cannot see what headers a
  browser actually sends (that is how the `Origin: null` problem was caught).
