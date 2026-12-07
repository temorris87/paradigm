// :now and \ n: a dated heading for a work log, "## 2026-12-08 Tue 14:30", below the cursor's
// line. Pure: commands.js hands the result to the editor's insertLines (one undo step).
//
//   timestampHeading(now)              -> "## 2026-12-08 Tue 14:30" (local time)
//   timestampLines(lines, row, now)    -> { at, insert, cursor }
//     at      the line to put them below (0-based; -1 above the first line)
//     insert  the lines to put in
//     cursor  the line insert mode starts on, 0-based in insert (insert.length: the line
//             just after them)
//
// On a line with text: a blank line, the heading, an empty line. On a blank line the heading
// takes its place: it goes in above it, and that blank line is the empty one after it, so an
// empty buffer gets just the heading and the empty line.
import { localDay } from "../meetings/meeting-days.js";

// English on purpose, whatever the browser's language (the {{date}} format is fixed too).
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function timestampHeading(now) {
  const pad = (n) => String(n).padStart(2, "0");
  return `## ${localDay(now)} ${WEEKDAYS[now.getDay()]} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function timestampLines(lines, row, now) {
  const heading = timestampHeading(now);
  const last = Math.max(0, lines.length - 1);
  const at = Math.min(Math.max(0, row), last);
  if (!String(lines[at] ?? "").trim()) return { at: at - 1, insert: [heading], cursor: 1 };
  return { at, insert: ["", heading, ""], cursor: 2 };
}
