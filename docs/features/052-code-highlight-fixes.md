# 052 Code highlighting fixes

Status: built (2026-11-28)
Backlog item: "Code highlighting fixes (from batch 2026-11-28b): a method name after `.` is coloured as a keyword (`accMap.get(id)`, `Database.update(a)`, JS `Array.from`), and a lower-case variable named like an Apex built-in type (`id`, `date`) is coloured as a type."
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none

## What it does
These rules hold both in rendered code blocks and in the editor. Both use `static/js/markdown/highlight/`.

- **A name after a dot is a member.** An identifier right after a `.` (spaces and line breaks skipped) is never a keyword or a built-in type. It gets the plain/method token, as other method names do. Examples:
  - `accMap.get(id)`: `get` is plain.
  - `Database.update(a)`: `update` is plain, and `Database` keeps its type colour.
  - `Array.from(x)`: `from` is plain.
  - `this.list`: `list` is plain.
- **Apex built-in types need a capital.** Apex is case-insensitive, so `classify` lower-cases words. A word counts as a built-in type only if it starts with a capital letter as written:
  - `Id`, `Date`, `String`, `List<…>` are types.
  - `id`, `date`, `list` used as variable names are plain.
  - Keywords stay case-insensitive (`SELECT`/`select`, `public`/`PUBLIC`).
- **SOQL is unchanged.** Keywords inside `[...]` queries stay as they are (`update` in DML statements such as `update accs;` stays a keyword, since no dot comes before it).
- The fix lives in `clike.js` `scan()`/`classify()`. It looks at the previous non-space character, and a language-config flag allows the capital rule for Apex only.

## Data
None.

## API contract
None.

## Files
- Frontend lane: `static/js/markdown/highlight/clike.js`, `apex.js` (flag), `js.js` if needed, plus tests in `tests/js/` covering each example above and a keyword still coloured after a non-dot (`return list;`, `update accs;`).
- `integrate: false`.

## Acceptance checks
1. A note with an `apex` block containing `Map<Id, Account> accMap = new Map<Id, Account>(); Account a = accMap.get(id); Database.update(a); Date date = Date.today();`: in the rendered view, `get`, `update` (after `.`), `today`, and the variables `id` and `date` are not keyword- or type-coloured. `Map`, `Id`, `Account` and `Date` are types.
2. The same text in the editor (note window) is coloured the same way.
3. A `js` block with `Array.from(xs)`: `from` is plain, and `Array` is still coloured as before.
4. `update accs;` in Apex is still a keyword.

## Not in this feature
Other languages' rules beyond the dot rule.

## As built
- `clike.js` `scan()` skips whitespace and tracks a member dot: the next identifier after it
  is left untokenised. A dot at a line's end carries `{ mode: "member" }` into the next line's
  state (blank lines keep it). `isMemberDot` rejects `..`/`...` (spread, range) and a dot after a
  space mid-line (Python's `from . import`), but accepts a dot leading its line (`  .get()`).
- The capital rule is a config flag named `capitalBuiltins` (set in `apex.js`). Apex's `Set<`
  hook follows it too: lower-case `set<` is no longer a type.
- Not in the plan: SOQL and SOSL configs (`soql.js`) set `keywordsAfterDot`, so query keywords
  after a dot (`b.Order`) keep their colour, as the spec's "SOQL is unchanged" asked. `js.js`
  needed no change.
- Tests: `tests/js/test_highlight_members.js` (every example, the multi-line dot, the
  acceptance line as text, rendered and in the editor); `test_highlight_apex.js`'s case test
  updated for the capital rule.
