// Draws the engine's state: the lines on screen, the cursor, the selection, search matches
// and the status line, and the host's line marks (a glyph in the gutter, a chip at the line's
// right). Only the visible lines are built, so long notes stay fast.
// Long lines are cut into rows at word breaks (text-layout.js lineRows), the same rule the
// layout, clicks and gj / gk use, so what the engine thinks is on screen is what is on screen.
import { chip } from "../ui/chip.js";
import { codeBlockAt, fenceStateAt, tokenizeLine } from "./markdown-tokens.js";
import { compilePattern, lineMatches } from "./search.js";
import { lineRows } from "./text-layout.js";
import { bottomLine, rowsOf } from "./view.js";
import { visualRegion } from "./visual.js";

const MODE_LABELS = {
  insert: "-- INSERT --",
  replace: "-- REPLACE --",
  char: "-- VISUAL --",
  line: "-- VISUAL LINE --",
  block: "-- VISUAL BLOCK --",
};

const CURSOR_CLASSES = { insert: "pd-cursor-bar", replace: "pd-cursor-under" };

export class EditorView {
  constructor({ text, status }) {
    this.text = text;
    this.status = status;
    this.rowHeight = 16;
    this.patternCache = { key: null, regex: null };
    this.marks = new Map();
  }

  /** How many rows and columns of text fit. */
  measure() {
    const probe = document.createElement("div");
    probe.className = "pd-row pd-probe";
    const sample = document.createElement("span");
    sample.textContent = "M".repeat(10);
    probe.append(sample);
    this.text.append(probe);
    const charWidth = sample.getBoundingClientRect().width / 10 || 8;
    const rowHeight = probe.getBoundingClientRect().height || 16;
    probe.remove();
    this.charWidth = charWidth;
    this.rowHeight = rowHeight;
    // The gutter (while a line has a mark) is padding: not room for text.
    const style = getComputedStyle(this.text);
    const inner = this.text.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
    return {
      width: Math.max(1, Math.floor(inner / charWidth)),
      height: Math.max(1, Math.floor(this.text.clientHeight / rowHeight)),
    };
  }

  render(vim, { syntax = true, modified = false, note = "", marks = [] } = {}) {
    this.marks = new Map(marks.map((mark) => [mark.line, mark]));
    this.text.classList.toggle("pd-text--nowrap", !vim.options.wrap);
    // The gutter's room is taken only while some line has a mark.
    this.text.classList.toggle("pd-text--marked", marks.length > 0);
    this.text.replaceChildren(...this.lineNodes(vim, syntax));
    this.renderStatus(vim, modified, note);
  }

  lineNodes(vim, syntax) {
    const nodes = [];
    const selection = vim.mode === "visual" && vim.visual ? visualRegion(vim) : null;
    const regex = this.searchRegex(vim);
    let fence = syntax ? fenceStateAt(vim.buf.lines, vim.view.top) : null;
    let rows = 0;
    let line = vim.view.top;
    let block = null; // the code block on screen, found once for all its lines
    for (; line <= vim.buf.lastLine && rows < vim.view.height; line += 1) {
      const text = vim.buf.line(line);
      const decorations = [];
      if (syntax) {
        const inCode = fence === "code";
        const result = tokenizeLine(text, fence);
        fence = result.fence;
        decorations.push(...result.tokens);
        if (inCode && result.fence === "code") {
          if (!block || line >= block.end) block = codeBlockAt(vim.buf.lines, line);
          // A coloured block's plain code draws in body text (editor.css, md-code-lit).
          if (block?.tokens) decorations.push(whole(text, "md-code-lit"), ...block.tokens[line - block.start]);
        }
      }
      if (regex) {
        for (const match of lineMatches(regex, text)) {
          if (match.length > 0) decorations.push({ from: match.col, to: match.col + match.length, cls: "pd-match" });
        }
      }
      if (vim.incsearch && vim.incsearch.pos.line === line) {
        const { col } = vim.incsearch.pos;
        decorations.push({ from: col, to: col + Math.max(1, vim.incsearch.length), cls: "pd-match-current" });
      }
      const selected = selection && selectionOnLine(vim, selection, line);
      if (selected) decorations.push({ ...selected, cls: "pd-selection" });
      let extraCell = false;
      if (vim.cursor.line === line && vim.mode !== "cmdline") {
        const cls = CURSOR_CLASSES[vim.mode] ?? "pd-cursor";
        decorations.push({ from: vim.cursor.col, to: vim.cursor.col + 1, cls });
        extraCell = vim.cursor.col >= text.length;
      }
      if (selected && selected.to > text.length) extraCell = true;
      nodes.push(this.lineNode(vim, line, text, decorations, extraCell));
      rows += rowsOf(vim, line);
    }
    for (; rows < vim.view.height; rows += 1) {
      const filler = document.createElement("div");
      // Rows past the end stay so the layout holds, but blank (no Vim "~").
      filler.className = "pd-line pd-line--end";
      filler.textContent = "\u00a0";
      nodes.push(filler);
    }
    return nodes;
  }

  lineNode(vim, line, text, decorations, extraCell) {
    const node = document.createElement("div");
    node.className = "pd-line";
    node.dataset.line = String(line);
    const cells = text.length + (extraCell ? 1 : 0);
    const width = vim.view.width;
    const chunks = vim.options.wrap ? lineRows(vim, line)
      : [[vim.view.left, Math.min(cells, vim.view.left + width)]];
    chunks.forEach(([start, end], index) => {
      // The last row also draws the cell past the end (the cursor, a selected line break).
      const drawTo = index === chunks.length - 1 && vim.options.wrap ? Math.max(end, cells) : end;
      const row = document.createElement("div");
      row.className = "pd-row";
      row.dataset.line = String(line);
      row.dataset.start = String(start);
      row.dataset.end = String(end);
      row.append(...spans(text, decorations, start, drawTo));
      node.append(row);
    });
    const mark = this.marks.get(line);
    if (mark) {
      node.classList.add("pd-line--marked");
      const glyph = document.createElement("span");
      glyph.className = "pd-gutter";
      glyph.setAttribute("aria-hidden", "true");
      glyph.textContent = mark.glyph ?? "";
      const label = chip(mark.label, mark.tone, { title: mark.label });
      label.classList.add("pd-mark");
      node.append(glyph, label);
    }
    return node;
  }

  searchRegex(vim) {
    const { pattern, highlight } = vim.search;
    if (!pattern || !highlight || !vim.options.hlsearch) return null;
    const key = `${pattern}\u0000${vim.options.ignorecase}${vim.options.smartcase}`;
    if (this.patternCache.key !== key) {
      let regex = null;
      try {
        regex = compilePattern(pattern, vim.options);
      } catch {
        regex = null;
      }
      this.patternCache = { key, regex };
    }
    return this.patternCache.regex;
  }

  renderStatus(vim, modified = false, note = "") {
    const left = document.createElement("span");
    left.className = "pd-status__left";
    if (vim.mode === "cmdline") {
      left.textContent = vim.cmdline.type + vim.cmdline.text;
      const cursor = document.createElement("span");
      cursor.className = "pd-cmdline-cursor";
      cursor.textContent = " ";
      left.append(cursor);
    } else if (vim.message) {
      left.textContent = vim.message.text;
      left.classList.toggle("pd-status__error", vim.message.error);
    } else {
      const label = vim.insertReturn ? "-- (insert) --" : MODE_LABELS[vim.mode === "visual" ? vim.visual.mode : vim.mode];
      left.textContent = label ?? "";
      left.classList.add("pd-status__mode");
    }
    const right = document.createElement("span");
    right.className = "pd-status__right";
    const pending = document.createElement("span");
    pending.className = "pd-status__pending";
    pending.textContent = vim.pending.join("") || selectionSize(vim);
    const ruler = document.createElement("span");
    ruler.textContent = `${vim.cursor.line + 1}:${vim.cursor.col + 1}`;
    const where = document.createElement("span");
    where.textContent = scrollPosition(vim);
    right.append(pending);
    if (note) {
      const host = document.createElement("span");
      host.className = "pd-status__note";
      host.textContent = note;
      right.append(host);
    }
    right.append(ruler, where);
    if (modified) {
      const flag = document.createElement("span");
      flag.className = "pd-status__modified";
      flag.textContent = "[+]";
      right.append(flag);
    }
    if (vim.readOnly) {
      const flag = document.createElement("span");
      flag.textContent = "[read-only]";
      right.append(flag);
    }
    this.status.replaceChildren(left, right);
  }

  /** The text position under a mouse point, or null. */
  positionAt(clientX, clientY) {
    for (const row of this.text.querySelectorAll(".pd-row")) {
      const box = row.getBoundingClientRect();
      if (clientY < box.top || clientY >= box.bottom) continue;
      const start = Number(row.dataset.start);
      let col = start + Math.max(0, Math.floor((clientX - box.left) / (this.charWidth || 8)));
      // A wrapped row but the last: a click past its end lands on its last character, not on
      // the row below's. The last row's end is the engine's to clamp, as ever.
      if (row.nextElementSibling?.classList.contains("pd-row")) col = Math.min(col, Math.max(start, Number(row.dataset.end) - 1));
      return { line: Number(row.dataset.line), col };
    }
    return null;
  }

  /** Where the cursor is drawn: its cell, or null. */
  cursorBox() {
    return this.text.querySelector(".pd-cursor, .pd-cursor-bar, .pd-cursor-under")?.getBoundingClientRect() ?? null;
  }
}

// The columns the selection covers on one line; `to` past the end means the line break.
function selectionOnLine(vim, region, line) {
  const length = vim.buf.lineLength(line);
  if (region.kind === "line") {
    return line >= region.first && line <= region.last ? { from: 0, to: length + 1 } : null;
  }
  if (region.kind === "block") {
    if (line < region.top || line > region.bottom) return null;
    return { from: region.left, to: region.toEnd ? Math.max(length, region.left + 1) : region.right };
  }
  const { start, end } = region;
  if (line < start.line || line > end.line) return null;
  if (line === end.line && end.col === 0 && end.line > start.line) return null;
  const from = line === start.line ? start.col : 0;
  const to = line === end.line ? end.col : length + 1;
  return { from, to: Math.max(to, from + 1) };
}

// Spans for columns start..end, one per run of characters with the same decorations.
function whole(text, cls) {
  return { from: 0, to: text.length, cls };
}

function spans(text, decorations, start, end) {
  const cuts = new Set([start, end]);
  for (const { from, to } of decorations) {
    if (from > start && from < end) cuts.add(from);
    if (to > start && to < end) cuts.add(to);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const nodes = [];
  for (let index = 0; index + 1 < points.length; index += 1) {
    const from = points[index];
    const to = points[index + 1];
    const span = document.createElement("span");
    const classes = decorations.filter((d) => d.from <= from && d.to >= to && d.from < d.to).map((d) => d.cls);
    if (classes.length) span.className = classes.join(" ");
    // Past the end of the line is one blank cell (for the cursor or a selected line break).
    span.textContent = (text.slice(from, Math.min(to, text.length)) + " ".repeat(Math.max(0, to - Math.max(from, text.length)))).replace(/\t/g, "→");
    if (text.slice(from, to).includes("\t")) span.classList.add("pd-tab");
    nodes.push(span);
  }
  return nodes;
}

function selectionSize(vim) {
  if (vim.mode !== "visual" || !vim.visual) return "";
  const { anchor, mode } = vim.visual;
  const lines = Math.abs(vim.cursor.line - anchor.line) + 1;
  if (mode === "line") return String(lines);
  if (mode === "block") return `${lines}x${Math.abs(vim.cursor.col - anchor.col) + 1}`;
  return lines === 1 ? String(Math.abs(vim.cursor.col - anchor.col) + 1) : String(lines);
}

function scrollPosition(vim) {
  const top = vim.view.top;
  const bottom = bottomLine(vim);
  if (top === 0 && bottom >= vim.buf.lastLine) return "All";
  if (top === 0) return "Top";
  if (bottom >= vim.buf.lastLine) return "Bot";
  return `${Math.floor((top * 100) / Math.max(1, vim.buf.lineCount - (bottom - top + 1)))}%`;
}
