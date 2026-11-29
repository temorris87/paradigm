// Where the main window's scroller (main.app__note) stands when a page is drawn (spec 047): a
// page gone to opens at its top, Back returns to where that page was left, and a redraw of the
// page shown keeps its scroll. layout/page-history.js tells it each step left and arrived at;
// the main window asks it after every draw.
//
//   const scrolls = new ScrollMemory();
//   scrolls.leave(step, scrollTop)    the entry at step is left with the scroller there
//   scrolls.arrive(step, state, how)  "back" (H, the browser's Back), "on" (a push, Forward)
//                                     or "hash" (a "#" link: the browser scrolls to it)
//   scrolls.left                      each step's scroll when last left (a Map)
//   scrolls.pending                   the scrollTop the next page drawn is to set (null: leave
//                                     it), as arrive() worked it out
//   scrolls.arrival                   how the entry shown was last reached: "back", "on",
//                                     "hash", or null (the page loaded); a page with a scroller
//                                     of its own (a list page) reads it to place that one
//   scrolls.drawn(pageKey, view)      after a draw: the scrollTop to set, or null to leave it;
//                                     only a page key new since the last draw sets one, and
//                                     never one of OWN_SCROLL_VIEWS
// Pure.

// Views that place the scroller themselves, so opening them (a push, Back or Forward) neither
// resets it to the top nor restores a stored value. Live scrolls main.app__note to the caret on
// its first draw; the top would put the caret off screen (Tyson, 2026-11-28).
export const OWN_SCROLL_VIEWS = new Set(["live"]);

export class ScrollMemory {
  constructor() {
    // Each step's scroll when last left. A step left again (or a new entry pushed at its number)
    // writes over it, so the value read on Back is always the entry's latest.
    this.left = new Map();
    this.pending = 0;
    this.drawnKey = undefined;
    this.arrival = null;
  }

  leave(step, top) {
    if (Number.isFinite(top)) this.left.set(step, Math.max(0, top));
  }

  arrive(step, state, how) {
    this.arrival = how;
    if (how === "hash") this.pending = null;
    else if (how === "back") this.pending = this.left.get(step) ?? storedScroll(state) ?? 0;
    else this.pending = 0;
  }

  drawn(pageKey, view = null) {
    if (pageKey === this.drawnKey) return null;
    this.drawnKey = pageKey;
    const target = this.pending;
    // A page change with no step of its own (a URL replaced in place) opens at the top.
    this.pending = 0;
    return OWN_SCROLL_VIEWS.has(view) ? null : target;
  }
}

/** The scroll an entry's state carries (page-history.js writes it when the entry is left). */
export function storedScroll(state) {
  const top = state?.scroll;
  return Number.isFinite(top) ? Math.max(0, top) : null;
}
