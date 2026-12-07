// A Text hit's line as the palette shows it (spec 103): trimmed to about WIDTH characters
// around the first mark, "… " before and " …" after where it was cut, split into plain and
// marked parts. Pure.
//
//   snippetParts(text, marks, width = WIDTH)
//     text   the whole line (the server sends at most 400 characters)
//     marks  [[start, end)]: offsets in text, in any order, may overlap. They count code
//            points (the server is Python), not UTF-16 units, so an emoji is one.
//   -> [{ text, marked }]: joined, they are the line shown

export const WIDTH = 90;
// How much of the line before the first mark stays, so the word is read in its sentence.
const LEAD = 30;

export function snippetParts(text, marks = [], width = WIDTH) {
  const line = Array.from(String(text ?? ""));
  const slice = (from, to) => line.slice(from, to).join("");
  const spans = mergedMarks(marks, line.length);
  const [start, end] = windowOf(line.length, spans[0]?.[0] ?? 0, width);
  const parts = [];
  const plain = (from, to) => {
    if (to > from) parts.push({ text: slice(from, to), marked: false });
  };
  let at = start;
  for (const [from, to] of spans) {
    const a = Math.max(from, start);
    const b = Math.min(to, end);
    if (b <= a) continue;
    plain(at, a);
    parts.push({ text: slice(a, b), marked: true });
    at = b;
  }
  plain(at, end);
  if (start > 0) parts.unshift({ text: "… ", marked: false });
  if (end < line.length) parts.push({ text: " …", marked: false });
  return joinPlain(parts);
}

// Sorted, clipped to the line, overlaps joined.
function mergedMarks(marks, length) {
  const spans = (Array.isArray(marks) ? marks : [])
    .map(([from, to]) => [Math.max(0, Number(from) || 0), Math.min(length, Number(to) || 0)])
    .filter(([from, to]) => to > from)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span[0] <= last[1]) last[1] = Math.max(last[1], span[1]);
    else merged.push([...span]);
  }
  return merged;
}

// [start, end) of the part shown: the whole line when it fits, else width characters with
// the first mark LEAD in (less near the line's start, more near its end).
function windowOf(length, first, width) {
  if (length <= width) return [0, length];
  const end = Math.min(length, Math.max(0, first - LEAD) + width);
  return [end - width, end];
}

function joinPlain(parts) {
  const joined = [];
  for (const part of parts) {
    const last = joined[joined.length - 1];
    if (last && !last.marked && !part.marked) last.text += part.text;
    else joined.push({ ...part });
  }
  return joined;
}
