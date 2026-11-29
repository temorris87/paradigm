# 064 Top bar: always visible, icons in three groups

Status: built (2026-11-28)
Backlog items (built as one feature, Tyson, 2026-11-28):
- "The top bar with the icons stays visible at all times instead of scrolling away with the page."
- "In the top bar, the PARA icons go in their own group, and the Today / Week icons in theirs. (Figma first)"

Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma (Round 6 row, Figma wins): Top bar `73:2084`.

## What it does

### Pinned
- The main window's top bar (`.topbar--main`) stays at the top of the window while the page
  scrolls under it: `position: sticky; top: 0`, with an opaque background (`--surface-page`) and
  its bottom rule.
- **Layering:** its z-index is above page content and below dialogs, menus, the palette, the
  follow-hints layer and the connection banner (which stays on top).
- **Where rows land:** anything scrolled into view lands below the bar, not under it. That means
  rows chosen with `j`/`k`, `scrollIntoView`, and the scroll restored on Back. Set
  `scroll-padding-top` on the main window's scroller (`[data-role="main"] .app__note`) to the
  bar's height. Where code scrolls by numbers (`notes/app.js`), subtract the bar's height.
- **Margins:** the bar's negative margins still let it span the full width, and it sticks flush
  at 0.
- **Live:** when Live hides the bar, nothing changes.
- **The note window:** its top bar is not touched.

### Three groups
The icons read, with a divider between each group:
- **Today · Week** (days),
- **Inbox · Projects · Areas · Resources · Archive** (PARA),
- **People · Templates · Trash · Settings** (tools).

The magnifier stays first, before a divider, as now. In `index.html`, the "Pages" group splits
into two `role="group"` elements: `aria-label="Days"` and `aria-label="PARA"`. The tools group is
unchanged. `TOP_ICONS`' `part` values become `days`, `para` and `tools`. Badges, tooltips, the
lit icon and the keys don't change.

## Data
None.

## API contract
No route changes.

## Files
- **Frontend lane:** `static/index.html`, `static/css/topbar.css`, `static/css/base.css`
  (scroll-padding), `static/js/layout/top-icons.js`, `static/js/notes/app.js` (only if it
  scrolls by numbers), and comments in these files.
- **Tests:** `tests/js/test_top_icons.js` (the parts: "Today,Week" / "Inbox,Projects,Areas,
  Resources,Archive" / "People,Templates,Trash,Settings"), and a test that `index.html` has the
  three groups in that order.

## Acceptance checks
1. On a long project page (more rows than fit), scrolling to the bottom leaves the top bar fully
   visible at the top, and the content scrolls under it.
2. `j`/`k` down a long list keeps the chosen row below the bar, never hidden under it.
3. Back to a scrolled page restores the scroll, and the row isn't hidden.
4. Dialogs, the palette and the menus still draw above the bar.
5. The icons read Today Week | Inbox Projects Areas Resources Archive | People Templates Trash
   Settings, with a divider between the groups. The badges on Today and Inbox still show.
6. The Week page (it scrolls inside itself) looks as before.
7. The note window's bar is unchanged.

## Not in this feature
- Changing the icons themselves, the badges or the keys.

## As built
- As planned: the bar is `position: sticky`, opaque (`--surface-page`), `z-index: 10` (over
  the page's own layers, 5 at most; under the menus at 30, the follow hints at 90 and the
  connection banner at 100; dialogs and the palette are in the top layer). `index.html` has the
  Days, PARA and tools groups with a divider before each; `TOP_ICONS`' parts are `days`, `para`
  and `tools`. `notes/app.js` did not need a change: nothing there scrolls by numbers.
- **Top offset:** `top: calc(-1 * var(--sp-4))`, not `top: 0`. Sticky offsets count from the
  scroller's padding edge, and `.app__note` has `--sp-4` of top padding, so `top: 0` pinned
  the bar 16 px down, with rows scrolling through the band above it and the first block's top
  border hidden (browser check, fix round 1).
- **Bar height:** `--topbar-main-height` (base.css, on `[data-role="main"] .app__note`: 2rem
  plus the bar's padding and its 1 px rule, 57 px) is the scroller's `scroll-padding-top`.
- **Focus in the bar never scrolls the page** (fix round 2): with the scroll padding, focusing
  the crumb or an icon made the browser scroll the bar's control out of the padded band (Esc
  out of the note menu jumped the page to the top). `.topbar--main, .topbar--main *` get
  `scroll-margin-top: calc(-1 * var(--topbar-main-height))` and `scroll-margin-bottom` of the
  same height, so they count as already in view. Rows keep the scroller's padding.
- **Follow labels** (fix round 2, `static/js/ui/follow-overlay.js`, not in the plan's files):
  `belowPinned()` starts a target's visible box at the bar's bottom when the bar is really over
  it (`elementFromPoint`), so a row part way under the bar gets its label below the bar and one
  wholly under it gets none; the bar's own controls, and a menu drawn over the bar, keep theirs.
  Test in `tests/js/test_follow_hints.js`.
- **Live** (fix round 3): "when Live hides the bar, nothing changes" was built as "Live keeps
  the bar as it was": `.app__note[data-view="live"] .topbar--main` is `position: static` with no
  z-index or background, so the dim Live line scrolls away with the note, and
  `--topbar-main-height` is `0px` on Live (no padded band, no focus offsets). Checked by a CSS
  test; the long-note scroll on Live was not re-checked in a browser.
