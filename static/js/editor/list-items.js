// Markdown list items as raw lines, for insert mode's Enter, Tab and Shift-Tab (pure).
// An item is "<indent><marker> <text>", the marker "-", "*", "+", "1." or "1)", with an
// optional task box "[ ]" after it. A child sits at its parent's text column: 2 spaces under
// "- ", 3 under "1. ", as CommonMark needs for the Live page to nest it.

const ITEM = /^( *)([*+-]|\d{1,9}[.)])( +)(\[[ xX]\] )?/;

/** The list item a line starts, or null: { indent, marker, ordered, number, delimiter, box,
 * prefixEnd (where its text starts), text }. A marker needs a space after it. */
export function listItem(line) {
  const match = ITEM.exec(line);
  if (!match) return null;
  const [whole, indent, marker, , box] = match;
  const ordered = /\d/.test(marker);
  return {
    indent: indent.length,
    marker,
    ordered,
    number: ordered ? Number(marker.slice(0, -1)) : null,
    delimiter: ordered ? marker.slice(-1) : null,
    box: box ? "[ ] " : "",
    prefixEnd: whole.length,
    text: line.slice(whole.length),
  };
}

/** Where a child of this item starts: its marker's text column. */
export function childIndent(item) {
  return item.indent + item.marker.length + 1;
}

/** The marker the next item after this one takes: the next number, the same bullet. */
export function nextMarker(item) {
  return item.ordered ? `${item.number + 1}${item.delimiter}` : item.marker;
}

/** The prefix of a new item following `item` at its depth (a done box starts empty). */
export function continuePrefix(item) {
  return `${" ".repeat(item.indent)}${nextMarker(item)} ${item.box}`;
}

/**
 * The nearest item above `index` at exactly `indent` within the same list, or null. The
 * search stops at a blank line followed by an unindented line, or at text that is not part
 * of a list item, as Markdown would end the list there.
 */
export function itemAbove(lines, index, indent) {
  for (let line = index - 1; line >= 0; line -= 1) {
    const text = lines[line];
    if (!text.trim()) continue;
    const item = listItem(text);
    if (!item) {
      if (/^ /.test(text)) continue; // a lazy or indented line inside an item
      return null;
    }
    if (item.indent === indent) return item;
    if (item.indent < indent) return null;
  }
  return null;
}

/** The item a line at this indent is a child of (the nearest item above with less indent). */
export function parentAbove(lines, index, indent) {
  for (let line = index - 1; line >= 0; line -= 1) {
    const text = lines[line];
    if (!text.trim()) continue;
    const item = listItem(text);
    if (!item) {
      if (/^ /.test(text)) continue;
      return null;
    }
    if (item.indent < indent) return item;
  }
  return null;
}

/**
 * The line at `index` (an item) moved one level deeper (Tab) or shallower (Shift-Tab):
 * { line, shift } with shift the change in its length before the text, or null when it can
 * go no further. A numbered item takes the number after its new sibling above, or 1.
 */
export function shiftItem(lines, index, direction, width) {
  const item = listItem(lines[index]);
  if (!item) return null;
  const indent = direction > 0 ? deeperIndent(lines, index, item, width) : shallowerIndent(lines, index, item, width);
  if (indent === null || indent === item.indent) return null;
  const marker = item.ordered ? renumbered(lines, index, indent, item) : item.marker;
  const rest = lines[index].slice(item.indent + item.marker.length);
  const line = `${" ".repeat(indent)}${marker}${rest}`;
  return { line, shift: line.length - lines[index].length };
}

// Under the sibling above (its text column); with none, one shiftwidth in.
function deeperIndent(lines, index, item, width) {
  const sibling = itemAbove(lines, index, item.indent);
  return sibling ? childIndent(sibling) : item.indent + width;
}

// Back to the parent's own column; with no parent above, one shiftwidth out.
function shallowerIndent(lines, index, item, width) {
  if (item.indent === 0) return null;
  const parent = parentAbove(lines, index, item.indent);
  return parent ? parent.indent : Math.max(0, item.indent - width);
}

function renumbered(lines, index, indent, item) {
  const sibling = itemAbove(lines, index, indent);
  const number = sibling?.ordered ? sibling.number + 1 : 1;
  return `${number}${item.delimiter}`;
}
