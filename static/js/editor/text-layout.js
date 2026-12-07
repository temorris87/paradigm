// How a raw line is cut into screen rows: at word breaks, within view.width characters (108).
// The renderer, clicks, gj / gk and the scroll math all cut rows here, so what the engine
// thinks is on screen is what is on screen.
//
//   rowBreaks(text, width)     [[start, end), ...]: each row's columns (pure)
//   lineRows(vim, line)        the rows of a buffer line as drawn (an insert cursor after the
//                              last character takes a cell of its own)
//   textRows(vim, line)        how many rows that is (1 without wrap)
//   rowIndexOf(rows, col)      which row a column is drawn on

/**
 * A row ends after the last space that fits in `width` cells; a word longer than `width` is cut
 * at `width`. Spaces at a break stay at the end of the upper row (they may reach past `width`
 * and draw nothing), so no row but the first starts with a space. An empty line is one row.
 */
export function rowBreaks(text, width) {
  const room = Math.max(1, width);
  const length = text.length;
  if (length <= room) return [[0, length]];
  const rows = [];
  let start = 0;
  while (start < length) {
    if (length - start <= room) {
      rows.push([start, length]);
      break;
    }
    let end;
    if (text[start + room] === " ") end = start + room;
    else {
      const space = text.lastIndexOf(" ", start + room - 1);
      end = space >= start ? space + 1 : start + room;
    }
    while (end < length && text[end] === " ") end += 1;
    rows.push([start, end]);
    start = end;
  }
  return rows;
}

/** The rows of buffer line `line` as drawn. */
export function lineRows(vim, line) {
  const text = vim.buf.line(line);
  if (!vim.options.wrap) return [[0, text.length]];
  const rows = rowBreaks(text, vim.view.width);
  // An insert cursor after the last character needs a cell of its own: past a full last row,
  // a row of its own (the word before it stays where it is).
  const cell = vim.cursor.line === line && vim.cursor.col >= text.length && vim.isInsertLike();
  const [start, end] = rows[rows.length - 1];
  if (cell && end - start >= Math.max(1, vim.view.width)) rows.push([end, end + 1]);
  else if (cell) rows[rows.length - 1] = [start, end + 1];
  return rows;
}

/** Rows one raw line takes. */
export function textRows(vim, line) {
  if (!vim.options.wrap) return 1;
  let length = vim.buf.lineLength(line);
  if (vim.cursor.line === line && vim.cursor.col >= length && vim.isInsertLike()) length += 1;
  // Short lines are most lines: no need to look for spaces.
  if (length <= Math.max(1, vim.view.width)) return 1;
  return lineRows(vim, line).length;
}

/** The row column `col` is drawn on: a column at a break shows at the lower row's start; one
 * past the last row (the line's very end) on the last row. */
export function rowIndexOf(rows, col) {
  for (let index = 0; index < rows.length; index += 1) {
    if (col < rows[index][1]) return index;
  }
  return rows.length - 1;
}
