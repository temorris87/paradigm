# 044 Code highlighting

Status: built (2026-11-28)
Backlog item: "Code highlighting for code blocks. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none

Figma (Paradigm UI, page Redesign, row "Round 4"):
- editor `59:1335` (Note window · Apex highlighted as typed · \ menu);
- rendered `59:2329` (Rendered · Apex block with language label · dashboard card).

## What it does
Fenced code blocks are coloured by language in two places:
- **Rendered notes:** dashboards, Live, the task page's notes and `:export`.
- **The note window's editor**, as you type (Tyson, 2026-11-28: "Editor too").

**Our own tokenizer** (default, approved by Tyson, 2026-11-28). It is pure JS under `static/js/markdown/highlight/`, with nothing vendored.
- **One module per language family:** apex (Apex, with SOQL inside `[...]`), soql/sosl, markup (HTML, Aura and Visualforce markup), js, css, java and python.
- **One entry point:** `highlightLines(lang, lines, state?)` returns, for each line, a list of `{from, to, kind}` tokens, plus the state carried to the next line (open block comment, open multi-line string or template literal, open tag).
- **One table** maps fence names to modules, case-insensitively:

| Fence names | Language |
|---|---|
| `apex` | Apex |
| `soql` | SOQL |
| `sosl` | SOSL |
| `visualforce`, `vf` | Visualforce markup |
| `aura`, `html`, `xml` | Markup |
| `lwc`, `js`, `javascript` | JavaScript |
| `css` | CSS |
| `java` | Java |
| `python`, `py` | Python |

- **Token kinds:**
  - `keyword` (bold)
  - `type` (class and type names, and Apex's built-in types such as `List`, `Map`, `Id`, `Integer`)
  - `string`, `number`, `comment`, `annotation` (`@isTest`, `@AuraEnabled`, `@api`, Python decorators)
  - `tag` and `attr` (markup)
  - `expr` (Visualforce `{!...}`, Aura `{!v.x}`, LWC `{prop}` inside markup)
  - `operator` (used sparingly; default text colour is fine)
- **Case:** keywords are case-insensitive for Apex, SOQL and SOSL, and case-sensitive for the others.
- **SOQL inside Apex:** an Apex `[SELECT ...]` or `[FIND ...]` is tokenised as SOQL or SOSL inside the brackets. SOQL bind variables (`:name`) are plain.
- **Plain blocks:** an unknown language or a fence with no info string stays plain, as now. A `mermaid` fence is untouched in both the renderer and the editor.

**Rendered view.** `renderCode` in `markdown/render.js` wraps tokens in `<span class="tok-KIND">`. Text is escaped as now, and there are no `style=` attributes (CSP).
- The `<pre>` gets a small, dim language label in its top-right corner showing the fence's info word as written, lower-cased (Tyson, 2026-11-28: yes).
- The label is a `data-lang` attribute drawn by CSS `::before`/`::after` `content: attr(data-lang)`, or a span. It must never be copied with the code: `user-select: none`.

**Editor.** `editor/markdown-tokens.js` keeps `md-code-block` on lines inside a fence. For a fence whose language has a module, it adds the token ranges, carrying state across the block's lines. `editor/render.js` draws them as spans with the same `tok-*` classes, styled in `editor.css` (shadow root).
- **Fast as you type:** tokenising is per block, cached by the block's text, so typing in one line re-tokenises only its block.
- The editor's existing marks (search matches, selection, cursor, line marks) still draw over tokens.

**Colours.** New role tokens `--code-keyword`, `--code-type`, `--code-string`, `--code-number`, `--code-comment`, `--code-annotation`, `--code-tag`, `--code-attr`, `--code-expr`, `--code-label`.
- They go in `_template.css` with comments, `nord-light.css` and `nord-dark.css`.
- **Light theme, from the Figma frame:**

| Token | Colour |
|---|---|
| keyword | #5E81AC, bold |
| type | #2F7184 |
| string | #5F7F3C |
| number | #A3603A |
| comment | #7B8394 |
| annotation | #8F5E8A |

  Adjust them so each reaches 4.5:1 on the code-block background (`test_theme_contrast.py` gets the new tokens).
- The export inlines the theme, so `:export` gets the colours too.

## Data
None.

## API contract
None (front end only).

## Files
- Frontend lane:
  - new `static/js/markdown/highlight/` (`index.js`, the table and `highlightLines`; one file per language family)
  - `static/js/markdown/render.js` (`renderCode`)
  - `static/js/editor/markdown-tokens.js`, `static/js/editor/render.js`
  - `static/css/markdown.css`, `static/css/editor.css`, `static/css/themes/*.css` (including `_template.css`), `static/css/export.css` if needed
  - tests: `tests/js/test_highlight_*.js` (each language: keywords, strings, comments, multi-line state; SOQL in Apex; case rules) and a render test (spans, escaping, label, mermaid untouched), imported in `tests/js/index.html`
  - `tests/python/test_theme_contrast.py` is a Python test; the frontend lane may add the new tokens to its list
- No backend lane, `integrate: false`.

## Acceptance checks
1. A note with an `apex` block containing the Figma frame's lines shows, on its dashboard and on Live:
   - `public`/`class`/`static` as keywords;
   - `OrderSyncTest`/`List`/`Integer` as types;
   - `'Open'` as a string, `200` as a number, `// ...` as a comment and `@isTest` as an annotation;
   - `SELECT`/`FROM`/`WHERE` inside `[...]` as keywords;
   - a dim "apex" label in the block's corner.
2. The same block in the note window's editor shows the same colours as it is typed. The fence lines keep their look.
3. A `/* ... */` comment spanning three lines is a comment on all three, in both views.
4. One short block each of `soql`, `sosl`, `vf`, `html`, `js`, `css`, `java` and `py` shows keywords, strings and comments coloured. `APEX` and `Apex` fence names work too.
5. A block with no language, and one with `text`, stay plain with no label. A `mermaid` block still draws its diagram, and the editor's mermaid help still works.
6. A string containing `<script>alert(1)</script>` shows as text, both rendered and in the editor.
7. Copying a rendered block's text does not include the label.
8. `:export` of the note shows the coloured block.
9. Both themes pass `test_theme_contrast.py` with the new tokens. Typing in a 200-line code block stays smooth: no visible lag.

10. Inside a highlighted block (a language with a module), code that is not a token draws in the body text colour (`--text-body` or the editor's text colour), not `--text-code`. So types, keywords and strings stand apart from plain code (Tyson, 2026-11-28, after the browser check found `--code-type` #2e6f82 and `--text-code` #2a6c7f indistinguishable). Blocks with no highlighter, and inline `code`, keep `--text-code`. This holds in the rendered views and in the editor.

## Not in this feature
Other languages; a copy button; line numbers; highlighting inline `code`.

## As built
- **Modules:** `static/js/markdown/highlight/` holds `index.js` (the table, `hasLanguage`, `highlightLines`), `clike.js` (one scanner that Apex, SOQL/SOSL, js, java and python configure), `apex.js`, `soql.js` (SOQL and SOSL), `markup.js`, `js.js`, `css.js`, `java.js`, `python.js`. An Apex `[` that ends its line carries a bracket state, so a query starting on the next line is still SOQL.
- **Label:** only a block whose language has a module gets `data-lang` and the label, so `text` and unknown fences have none. It is a `::before` row of its own above the code (sticky to the left, so it stays in the corner while a wide block scrolls sideways), so it covers no text; `user-select: none`.
- **Plain code colour (check 10):** rendered, `.md-doc pre[data-lang] code` is `--text`; in the editor, every line of a coloured block gets an `md-code-lit` span (`--text`) under its `tok-*` spans. `tok-operator` has no rule, so it is plain text.
- **Editor:** `markdown-tokens.js` exports `codeBlockAt(lines, index)`, which finds the block and returns its tokens from a cache of the last 32 blocks, keyed by language and text; `editor/render.js` looks the block up once for all its lines on screen. The fence pattern now takes the whole run of backticks or tildes, so ```` ````apex ```` names apex.
- **Not in the plan:** `completion.js`'s trigger sources (the `@` people list) stay quiet inside any fenced block, so `@isTest`, `@api` and decorators don't open it. Context sources (Mermaid as you type) still work.
- **Colours:** Nord Light uses the Figma colours darkened to reach 4.5:1 on `--surface-sunken` (keyword #4a6990, type #2e6f82, string #536f35, number #965835, comment #606777, annotation #865881; tag, attr, expr and label chosen to match). Nord Dark uses Nord's own syntax colours, lightened where needed. `test_theme_contrast.py` checks all ten `--code-*` tokens on `--surface-sunken` in both themes.
- `export.css` was not changed: the export inlines `markdown.css` and the theme, so it gets the colours and the label.
