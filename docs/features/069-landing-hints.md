# 069 List pages: no help lines, no `/` hint

Status: built (2026-11-28)
Backlog items (built as one feature, Tyson, 2026-11-28):
- "Inbox: remove the line at the foot of the page that starts "Newest first. F: File all…". (Figma first)"
- "Remove the `/` hint on the project page's search bar. (Figma first)"
- "Remove the help text at the foot of the project page ("Most at risk first, …"), and the same kind of text on the Area, Resources and Archive pages. (Figma first)"

Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma (Round 6 row, Figma wins): Projects landing `75:3343`.

## What it does
- **The help line at the foot of each landing page goes.** These are the `footnote`s in
  `pages/landing-page.js` `pageSpecs()`:
  - Projects: "Most at risk first, then by name", and the archived version "Archived projects, by
    name: :restore…";
  - Areas: "Most at risk first, then by name. Open tasks count…";
  - Resources: "Folders first, then the resources in no folder, by name";
  - Inbox: "Newest first. F: File all…, one note at a time";
  - Archive: "By name. :restore on its page brings one back…".
- **Removing the support.** `ListPage`'s footnote support is removed too, once nothing else uses
  it (check People and History first; leave it if they use it).
- **The name filter's `/` cap goes** on these landing pages: `cap: "/"` leaves the spec. `/`
  still jumps to the filter (`page-keys.js`), and the key-hint bar and `?` still list it. The
  People page's filter, which has its own spec in `people-page.js`, keeps its cap: the item names
  the project page.
- **Empty states** ("No projects yet…") are not footnotes, so they stay.

## Data
None.

## API contract
No route changes.

## Files
- **Frontend lane:** `static/js/pages/landing-page.js`, `static/js/pages/list-page.js`, and
  `static/css/list-page.css` (`.list-page__foot` if unused).
- **Tests:** `tests/js/test_landing.js` gets a test that no landing page draws `.list-page__foot`
  and that the Projects filter has no `.key` inside it. `test_people.js:292` stays green.

## Acceptance checks
1. Projects, Areas, Resources, Inbox and Archive show no help line under their list (also with
   the Archived projects filter on).
2. The Projects filter box reads "Filter by name", with no `/` cap; pressing `/` still moves
   into it.
3. The Inbox's `F` (File all…) still works and is still listed in the key-hint bar.
4. People's filter still shows its `/` cap.

## Not in this feature
- Other hint text (the key-hint bar, menus) and the labels feature (title case and key caps in
  buttons), which comes after this batch.

## As built
- Built as planned, frontend only: the five `footnote`s left `pageSpecs()` and `cap: "/"` left
  the landing pages' search spec (`static/js/pages/landing-page.js`; comments in
  `landing-model.js` no longer mention a footnote).
- `ListPage`'s footnote support (`list-page.js`) and `.list-page__foot` (`list-page.css`) stay:
  the People page still draws its footnote ("Showing people with…"), and its filter keeps its
  `/` cap.
- `tests/js/test_landing.js` checks that no landing page draws `.list-page__foot` and that the
  Projects filter has no `.key`.
