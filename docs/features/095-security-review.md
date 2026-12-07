# 095 Security review

Status: built (2026-12-06)
Decided with Tyson: 2026-12-06. Run outside the feature pipeline, side by side in the main tree
(Tyson, 2026-12-06): a report with no app code, so the build lanes have nothing to build.
Scope: the app only, not the dev tools (tools/, hooks, CI) (Tyson, 2026-12-06).

Backlog item (exact): "Security review: the security-reviewer threat-models the whole app (local
server, Host/Origin checks, CSP, uploads and images, linked folders and files, the .msg and .ics
imports, the vendored KaTeX and Mermaid) and writes a report in docs/security/. Each finding is
suggested as its own backlog item."
Lanes: none (report only). Migration: none.

**What it does.** The `security-reviewer` agent, in architecture mode, threat-models the whole
running app against what it is: a local server on 127.0.0.1 that a browser drives, where any
web page the browser opens is the attacker.
- Areas covered: Host/Origin/Sec-Fetch checks and DNS rebinding; CSP and the diagram-frame
  exception; the Markdown renderer (XSS: links, images, scheme allowlist, mentions, callouts);
  the KaTeX and Mermaid output (SVG insert); image upload (decoding, size, served MIME, nosniff);
  linked folders and files (path traversal, opening files with the OS, the native file dialog);
  the .msg and .ics parsers (malformed input, size, zip/recursion bombs); export (its own
  CSP); event streams and the beacon (DoS); the SQLite data folder (file permissions); the
  BroadcastChannel and postMessage between windows; the launcher and the windowless launch.
- A second, independent read-only pass (`reviewer-rules` in security focus) checks the code
  against `paradigm/web/CLAUDE.md`, without seeing the first pass's findings.
- Live probes against a throwaway instance (`browser_drive start`, sample data): send
  requests with a bad Host, a foreign Origin, `Sec-Fetch-Site: cross-site`, oversized bodies,
  and a crafted SVG or HTML note, and record the responses. Probes only: no attacks on anything
  else, and never against `~/paradigm-notes`.
- **Output:** `docs/security/app-review-2026-12-06.md`: scope and threat model, then each
  finding with severity (high / medium / low / info), where it is (file:line), how it can be
  exploited from a web page, and the suggested fix. Then a short "what's already sound" list.
  No app code changes.
- Each medium or higher finding is suggested to Tyson in chat as a backlog line. They are
  **not added** until he agrees.

**Acceptance checks**
1. The report exists, covers every area listed, and every finding names a file and a
   severity.
2. Each probe's request and response is recorded in the report.
3. Nothing in the report names the employer or a real person, and no `.db` is touched or
   committed.
4. The gate passes (only docs changed).
