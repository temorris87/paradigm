// The tab's history as the app sees it: window.history, with the app's own position in it, so
// H and L (layout/main-keys.js) know when there is no earlier or later page. The browser gives
// no way to ask that, so every entry the app makes carries a step number in its state
// ({ ...state, step }): a push counts one on and drops the steps ahead, a replace keeps the step,
// Back and Forward read it again. The entry the tab loaded with no step (its first page) is
// marked step 0: nothing earlier is known to be the app's. One reached later with no step is a
// "#" link's (a footnote on Live: the browser made it one on from the entry before) when only
// the URL's hash changed; else it is an entry the build before steps made (a tab open across
// the upgrade): it is as far behind or ahead as the browser moved, when the browser says where
// the tab is (the Navigation API's entry index), else as an H or L on its way moved, else one
// behind (the browser's own Back, the usual way onto one).
//
//   const history = new PageHistory(window.history, sessionStorage,
//     { where: () => location.href, index: () => navigation?.currentEntry?.index });
//   history.state / pushState / replaceState / back()   as window.history's
//   history.popped()       on popstate (Back, Forward, a "#" link): reads the step of the entry
//   history.landed()       once the app has drawn that entry and the frame after it has run
//                          (its scroll re-applied): runs what waited for it
//   history.whenSettled(fn) fn now, or once every Back and Forward asked for has landed and
//                          been drawn: Escape, H and L act on the page shown, not one on its way
//   history.go(by)         history.go(by), or false past either end (nothing happens)
//   history.goBack()       go(-1): false with no earlier page
//   history.goForward()    go(1): false with no later page
//   history.step           the step of the entry shown
//   history.scrolls        where the page drawn next should scroll (layout/scroll-memory.js):
//                          each entry left keeps its scroll (in its state too, { scroll }), so
//                          Back returns there; a push or Forward opens at the top (spec 047)
//   history.arrival        how the entry shown was reached: "back", "on", "hash" or null
//   history.scrollToPlace(search, { landing, view })  after a draw: the scrollTop to set, or null;
//                          null while a popstate's entry is still drawing unless landing,
//                          and for a view that places its own (Live: OWN_SCROLL_VIEWS)
//   history.holdScroll() / releaseScroll()  read the scroll before a page is hidden, for the
//                          next push to keep (the dashboard under it would clamp it)
// With { scrollTop: () => main.scrollTop }; without it, no scroll is kept.
// A page Back or Forward just reached is not read for its scroll until it has settled (spec
// 053): till then the scroller may be clamped (its content still short or not drawn yet) or
// hold the page before's. Left before it lands, or by a key that waited for it (a quick second
// H or L), it keeps the scroll it was left at before (else the one it was to open at): it was
// only passed through. The browser's buttons ask nothing of us, so a second one cannot wait:
// a popstate within QUICK_MS of the landing before it, the scroller not moved since, counts as
// passing through the same way. Landed short of where it was placed (clamped),
// it keeps that one until something moves the scroller; landed there, the live scroll is read.
// Pure apart from the history and the storage it holds.
import { ScrollMemory, storedScroll } from "./scroll-memory.js";

// The furthest step the tab can go Forward to, kept in the tab's sessionStorage: it lasts
// through a reload, as the browser's later entries do.
const LAST_KEY = "paradigm.lastPageStep";
// The earliest step known to be the app's, kept the same way (below 0 only for entries from
// before the upgrade).
const FIRST_KEY = "paradigm.firstPageStep";
// How long a Back or Forward has to land before it counts as skipped (a browser can drop one).
const LAND_MS = 1000;
// How soon after a page lands a popstate leaving it counts as a quick second Back or Forward
// pressed on the browser's buttons (a double click's pace): the page was only passed through.
const QUICK_MS = 500;

/** The step an entry's state carries (0 when it has none). */
export function stepOf(state) {
  return Number.isInteger(state?.step) ? state.step : 0;
}

/** Two scrolls the same to within a pixel (the browser rounds a fractional scrollTop). */
function near(one, other) {
  return Number.isFinite(one) && Number.isFinite(other) && Math.abs(one - other) <= 1;
}

/** A URL without its "#" part (null when the page's URL isn't known). */
function withoutHash(href) {
  return typeof href === "string" ? href.split("#")[0] : null;
}

export class PageHistory {
  constructor(history, storage = null,
    { timers = globalThis, where = () => globalThis.location?.href, index = () => null, scrollTop = () => null,
      now = () => Date.now() } = {}) {
    this.history = history;
    this.now = now;
    this.scrollTop = scrollTop;
    this.scrolls = new ScrollMemory();
    this.storage = storage;
    this.timers = timers;
    this.where = where;
    this.index = index;
    this.landTimer = null;
    this.step = stepOf(history.state);
    // Back and Forward asked of the browser whose popstate has not come yet: it moves the tab a
    // moment later, so a quick second H is checked from where the first one lands.
    this.moves = [];
    this.drawing = false; // a popstate's entry the app has not finished drawing
    this.held = null; // a scroll read before the page was hidden (holdScroll)
    this.keep = null; // the scroll to keep for the entry shown while it has not settled
    this.placed = null; // the scroll its landing draw set (scrollToPlace)
    this.landedAt = null; // the scroll read when it landed: a move from it is the user's
    this.passed = null; // { top, at }: the scroll kept before it settled, and when it landed
    this.waiting = [];
    // An entry the app made (it has a step) is a reload or a return to the tab's pages: the
    // browser still has the steps ahead that were reached. A fresh load (no step) has none.
    const counted = Number.isInteger(history.state?.step);
    this.last = Math.max(this.step, counted ? this.readStep(LAST_KEY, 0) : 0);
    this.first = Math.min(this.step, counted ? this.readStep(FIRST_KEY, 0) : 0);
    this.saveLast();
    this.seen();
    // Mark the entry loaded as the app's, so a reload on it later counts as one.
    if (!Number.isInteger(history.state?.step)) history.replaceState({ ...(history.state ?? {}), step: 0 }, "");
  }

  get state() {
    return this.history.state;
  }

  get arrival() {
    return this.scrolls.arrival;
  }

  /** Where the tab will be once every Back and Forward asked for has landed. */
  get position() {
    return this.moves.reduce((sum, by) => sum + by, this.step);
  }

  pushState(state, title, url) {
    this.keepScroll();
    // A push opens at the top, placed at once: nothing to wait for.
    this.unsettle(null);
    this.step += 1;
    this.scrolls.arrive(this.step, state, "on");
    this.last = this.step;
    this.saveLast();
    this.history.pushState({ ...(state ?? {}), step: this.step }, title, url);
    this.seen();
  }

  replaceState(state, title, url) {
    this.history.replaceState({ ...(state ?? {}), step: this.step }, title, url);
    this.seen();
  }

  back() {
    this.go(-1);
  }

  forward() {
    this.go(1);
  }

  popped() {
    // The page left is still on screen: its scroll is the one Back to it returns to, unless it
    // had not settled yet (the browser's Back pressed twice quickly).
    const from = this.step;
    this.scrolls.leave(from, this.quickPass() ?? this.leavingScroll());
    this.drawing = true;
    if (!Number.isInteger(this.history.state?.step)) {
      const here = withoutHash(this.where());
      if (here !== null && this.base !== null && here !== this.base) return this.poppedOntoOld();
      // A "#" link: a new entry after this one, so the steps ahead are gone. Marked, so that
      // Back and Forward onto it later read its step.
      this.step += 1;
      this.last = this.step;
      this.moves = [];
      this.watchMoves();
      this.replaceState(this.history.state, "");
      this.saveLast();
      this.scrolls.arrive(this.step, this.history.state, "hash");
      // The browser scrolls to a footnote itself: the live scroll is the one to keep.
      this.unsettle(null);
      return;
    }
    this.step = stepOf(this.history.state);
    this.scrolls.arrive(this.step, this.history.state, this.step < from ? "back" : "on");
    this.unsettle(this.leftAt(this.step));
    this.seen();
    this.moves.shift();
    this.watchMoves();
    this.last = Math.max(this.last, this.step);
    // A move the browser did not make (Back pressed by hand in between) would leave the count
    // off for good: start again from the step the entry carries.
    this.first = Math.min(this.first, this.step);
    if (this.position < this.first || this.position > this.last) {
      this.moves = [];
      this.watchMoves();
    }
    this.saveLast();
  }

  /** Back or Forward reached an entry from before steps: as far as the tab moved, when that is
   * known, else one behind. Past first or last, it is the earliest or latest known. */
  poppedOntoOld() {
    const by = this.movedBy();
    this.step += by;
    this.scrolls.arrive(this.step, this.history.state, by < 0 ? "back" : "on");
    this.unsettle(this.leftAt(this.step));
    this.first = Math.min(this.first, this.step);
    this.last = Math.max(this.last, this.step);
    this.moves = [];
    this.watchMoves();
    this.replaceState(this.history.state, "");
    this.saveLast();
  }

  /** How far the popstate moved the tab: the browser's entry index if it gives one, else the
   * H or L on its way (the browser's own buttons ask nothing of us), else one Back. */
  movedBy() {
    const before = this.at;
    const now = this.readIndex();
    if (Number.isInteger(before) && Number.isInteger(now) && now !== before) return now - before;
    return Math.sign(this.moves[0] ?? -1) || -1;
  }

  /** Note where the tab is now: its URL (to tell a "#" link from another entry) and its index. */
  seen() {
    this.base = withoutHash(this.where());
    this.at = this.readIndex();
  }

  readIndex() {
    try {
      const index = this.index();
      return Number.isInteger(index) ? index : null;
    } catch {
      return null;
    }
  }

  landed() {
    this.drawing = false;
    this.landedAt = this.readScroll();
    // A key that waited for this page passes through it: the scroll kept stays the one it
    // was left at before. Else (or when the keys made no move) the page has settled.
    const passing = this.waiting.length > 0;
    this.passed = passing || this.keep === null ? null : { top: this.keep, at: this.now() };
    if (!passing) this.settle();
    while (this.settled && this.waiting.length) this.waiting.shift()();
    if (passing && this.settled) this.settle();
  }

  /** A page Back or Forward reached: until it settles, leaving it keeps `keep`. */
  unsettle(keep) {
    this.keep = keep;
    this.passed = null;
    this.placed = null;
    this.landedAt = null;
  }

  /** The page landed and stays: the live scroll is its own, unless it landed clamped short of
   * the one it was placed at (its content still coming), which it keeps till the scroller moves. */
  settle() {
    this.keep = this.placed !== null && !near(this.landedAt, this.placed) ? this.placed : null;
  }

  /** The scroll the entry at step was last left at, or null (spec 047's ScrollMemory). */
  leftAt(step) {
    return this.scrolls.left.get(step) ?? storedScroll(this.history.state) ?? this.scrolls.pending;
  }

  get settled() {
    return !this.moves.length && !this.drawing;
  }

  whenSettled(fn) {
    if (this.settled && !this.waiting.length) fn();
    else this.waiting.push(fn);
  }

  go(by) {
    const target = this.position + by;
    if (!by || target < this.first || target > this.last) return false;
    // Only while the entry shown is the one on screen: a move already on its way has left it.
    // A quick H or L just after the landing passes through the page as the browser's buttons do.
    if (!this.moves.length) this.keepScroll(this.quickPass());
    this.moves.push(by);
    this.watchMoves();
    this.history.go(by);
    return true;
  }

  /** A timer while a move is on its way: one that never lands must not hold the keys for good. */
  watchMoves() {
    if (this.landTimer !== null) this.timers.clearTimeout(this.landTimer);
    this.landTimer = this.moves.length ? this.timers.setTimeout(() => this.gaveUp(), LAND_MS) : null;
  }

  /** No popstate came: count from the entry shown. The keys that waited are dropped, not run: a
   * popstate merely late would move the tab after them, so where they would act is not known. */
  gaveUp() {
    this.landTimer = null;
    this.moves = [];
    this.waiting = [];
    this.step = stepOf(this.history.state);
    this.seen();
    this.last = Math.max(this.last, this.step);
    this.first = Math.min(this.first, this.step);
  }

  goBack() {
    return this.go(-1);
  }

  /** The entry shown is being left: its scroll goes in its state, for Back to it. */
  keepScroll(passed = null) {
    this.passed = null;
    const top = this.held ?? passed ?? this.leavingScroll();
    this.held = null;
    if (top === null) return;
    this.scrolls.leave(this.step, top);
    this.history.replaceState({ ...(this.history.state ?? {}), step: this.step, scroll: top }, "");
  }

  /** Read the scroll now, for the next push to keep: a page about to be hidden leaves the
   * scroller holding only the dashboard under it, and the browser cuts the scroll down to fit. */
  holdScroll() {
    this.held = this.readScroll();
  }

  releaseScroll() {
    this.held = null;
  }

  /** After a draw: the scrollTop to set for the page now shown, or null to leave it. While a
   * popstate's entry is still on its way (its first draws, the dashboard under a page), nothing
   * is placed: the draw it lands with (landing) places it, else the scroll would be clamped. */
  scrollToPlace(where, { landing = false, view = null } = {}) {
    if (this.drawing && !landing) return null;
    const top = this.scrolls.drawn(`${this.step}|${where}`, view);
    if (landing) this.placed = top;
    return top;
  }

  /** A popstate leaving a page that landed just now, its scroller not moved since: the browser's
   * button pressed twice quickly passed through it, so it keeps the scroll it had before (as a
   * second H or L that waited would). Else null. */
  quickPass() {
    const passed = this.passed;
    this.passed = null;
    if (passed === null || this.drawing) return null;
    if (this.now() - passed.at > QUICK_MS || !near(this.readScroll(), this.landedAt)) return null;
    return passed.top;
  }

  /** The scroll of the page being left: the live one, or, while a page Back or Forward reached
   * has not settled, the one kept for it (the scroller may be clamped, not yet placed, or still
   * hold the page before's). Once it landed, a move away from where it landed is the user's. */
  leavingScroll() {
    const live = this.readScroll();
    if (this.keep === null || live === null) return live;
    if (!this.drawing && this.landedAt !== null && !near(live, this.landedAt)) {
      this.keep = null;
      return live;
    }
    return this.keep;
  }

  readScroll() {
    const top = this.scrollTop();
    return Number.isFinite(top) ? top : null;
  }

  goForward() {
    return this.go(1);
  }

  readStep(key, otherwise) {
    try {
      const saved = this.storage?.getItem(key);
      const step = Number(saved);
      return saved !== null && saved !== undefined && Number.isInteger(step) ? step : otherwise;
    } catch {
      return otherwise;
    }
  }

  saveLast() {
    try {
      this.storage?.setItem(LAST_KEY, String(this.last));
      this.storage?.setItem(FIRST_KEY, String(this.first ?? 0));
    } catch {
      // No storage (a window that refuses it): after a reload L knows only the page loaded.
    }
  }
}
