// A dashboard card's rows scroll inside it (spec 077), and a redraw builds the card anew, which
// would drop that scroll and leave the cursor out of view. These keep each rows box's scroll
// across a redraw, by a key, and bring a row into view in its own box without touching the page
// (a redraw leaves the page's scroll be: spec 047).

/** The scrollTop of each box under root that matches selector, by keyOf(box). */
export function saveRowScrolls(root, selector, keyOf) {
  const saved = new Map();
  for (const box of root.querySelectorAll(selector)) {
    if (box.scrollTop) saved.set(keyOf(box), box.scrollTop);
  }
  return saved;
}

/** Puts back what saveRowScrolls kept, on the boxes drawn since with the same keys. */
export function restoreRowScrolls(root, selector, keyOf, saved) {
  if (!saved.size) return;
  for (const box of root.querySelectorAll(selector)) {
    const top = saved.get(keyOf(box));
    if (top) box.scrollTop = top;
  }
}

const scrolls = (node) => {
  const overflow = getComputedStyle(node).overflowY;
  return (overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight;
};

/** Scrolls each box under root that scrolls, innermost first, so node shows in it: a card's
 *  rows, then its lane when even the cards' floors don't fit in it (dashboard.css); never the
 *  page, which root holds. The box's first row scrolls it back to the top. */
export function revealInBox(node, root) {
  if (!node) return;
  for (let box = node.parentElement; box && box !== root; box = box.parentElement) {
    if (!scrolls(box)) continue;
    // The box's first row shows from the top, so what sits over it (a group's subheading) shows
    // too, and leaving the card upwards leaves it unscrolled.
    if (box.querySelector("[role=option]") === node) {
      box.scrollTop = 0;
      continue;
    }
    const at = node.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    if (at.top < frame.top) box.scrollTop -= frame.top - at.top;
    else if (at.bottom > frame.bottom) box.scrollTop += Math.min(at.bottom - frame.bottom, at.top - frame.top);
  }
}
