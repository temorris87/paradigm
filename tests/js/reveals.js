// Counts Element.scrollIntoView calls while body runs: a page's draw must not scroll to its
// cursor, a move by a key must (spec 047).
export function countingReveals(body) {
  const original = Element.prototype.scrollIntoView;
  let count = 0;
  Element.prototype.scrollIntoView = function scrollIntoView() { count += 1; };
  try {
    body(() => count);
  } finally {
    Element.prototype.scrollIntoView = original;
  }
}
