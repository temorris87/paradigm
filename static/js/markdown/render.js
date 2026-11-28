// Block tree -> HTML. Footnote definitions render nothing where they stand; their text goes
// in the footnote section at the end (renderFootnotes).
import { escapeHtml } from "./escape.js";
import { hasLanguage, highlightLines } from "./highlight/index.js";
import { plainText, renderInlines, renderMathPlaceholder } from "./render-inline.js";

/** options: { idPrefix, breaks, resolveWikiLink } */
export function renderBlock(block, options, tight = false) {
  switch (block.type) {
    case "paragraph":
      return renderParagraph(block, options, tight);
    case "heading": {
      const tag = `h${block.level}`;
      return `<${tag} id="${escapeHtml(options.idPrefix + block.id)}">${renderInlines(block.inlines, options)}</${tag}>`;
    }
    case "hr":
      return "<hr>";
    case "code":
      return renderCode(block);
    case "math":
      return renderMathPlaceholder(block.tex, true, "div");
    case "quote":
      return `<blockquote>\n${renderChildren(block, options)}</blockquote>`;
    case "callout":
      return renderCallout(block, options);
    case "list":
      return renderList(block, options);
    case "table":
      return renderTable(block, options);
    case "footnote":
      return "";
    default:
      return "";
  }
}

function renderChildren(block, options, tight = false) {
  return block.children.map((child) => wrapLine(renderBlock(child, options, tight))).join("");
}

function wrapLine(html) {
  return html ? `${html}\n` : "";
}

function renderParagraph(block, options, tight, suffix = "") {
  const box = block.taskBox ? `${taskBoxHtml(block.taskBox, block.startLine, options)}${block.inlines.length ? " " : ""}` : "";
  const inner = box + renderInlines(block.inlines, options) + suffix;
  return tight ? inner : `<p>${inner}</p>`;
}

/** A task's box: shown only, or (options.taskLines, the editor's live preview) one a click
 * ticks, carrying the line of its "- [ ]" in the source. */
function taskBoxHtml(task, line, options) {
  const checked = task.checked ? " checked" : "";
  if (options.taskLines && Number.isInteger(line)) return `<input type="checkbox" class="md-taskbox" data-line="${line}" tabindex="-1"${checked}>`;
  return `<input type="checkbox" disabled${checked}>`;
}

function renderCode(block) {
  const language = block.fenced ? block.info.split(/\s+/)[0] : "";
  const text = block.lines.map((line) => `${line}\n`).join("");
  // A diagram is a placeholder holding its source; static/js/diagrams/ draws it.
  if (language.toLowerCase() === "mermaid") return `<div class="md-mermaid">${escapeHtml(text)}</div>`;
  const cls = language ? ` class="language-${escapeHtml(language)}"` : "";
  if (!hasLanguage(language)) return `<pre><code${cls}>${escapeHtml(text)}</code></pre>`;
  // The label is drawn by CSS from data-lang, so copying the code never takes it along.
  const lang = escapeHtml(language.toLowerCase());
  return `<pre data-lang="${lang}"><code${cls}>${highlightedCode(language, block.lines)}</code></pre>`;
}

// The block's lines, escaped, with each token in a <span class="tok-KIND">.
function highlightedCode(language, lines) {
  const { tokens } = highlightLines(language, lines);
  return lines.map((line, index) => `${tokenSpans(line, tokens[index])}\n`).join("");
}

function tokenSpans(line, tokens) {
  let html = "";
  let at = 0;
  for (const { from, to, kind } of tokens) {
    if (from < at) continue;
    html += escapeHtml(line.slice(at, from));
    html += `<span class="tok-${kind}">${escapeHtml(line.slice(from, to))}</span>`;
    at = to;
  }
  return html + escapeHtml(line.slice(at));
}

function renderCallout(block, options) {
  const type = escapeHtml(block.calloutType);
  const title = renderInlines(block.titleInlines, options);
  // A title-only callout has no content box.
  const content = block.children.length
    ? `\n<div class="md-callout-content">\n${renderChildren(block, options)}</div>`
    : "";
  if (block.fold) {
    const open = block.fold === "+" ? " open" : "";
    return (
      `<details class="md-callout md-callout-${type}" data-callout="${type}"${open}>\n` +
      `<summary class="md-callout-title">${title}</summary>${content}\n</details>`
    );
  }
  return (
    `<div class="md-callout md-callout-${type}" data-callout="${type}">\n` +
    `<div class="md-callout-title">${title}</div>${content}\n</div>`
  );
}

function renderList(list, options) {
  const tag = list.ordered ? "ol" : "ul";
  const start = list.ordered && list.start !== 1 ? ` start="${list.start}"` : "";
  const items = list.children.map((item) => renderItem(item, options, list.tight)).join("\n");
  return `<${tag}${start}>\n${items}\n</${tag}>`;
}

/** One item of a list on its own, as a one-item list that keeps its number (live preview). */
export function renderListItem(list, index, options) {
  const tag = list.ordered ? "ol" : "ul";
  const number = list.ordered ? list.start + index : 1;
  const start = number !== 1 ? ` start="${number}"` : "";
  return `<${tag}${start}>\n${renderItem(list.children[index], options, list.tight)}\n</${tag}>`;
}

/**
 * One item without its sub-lists, at its depth (live preview: each bullet is its own unit).
 * `path` is [{ list, index }] from the top-level list down to the item; the lists above it
 * become marker-less wrappers (md-nest), so its indent and marker style match the whole list.
 * options.keepSubLists keeps its sub-lists (an item with more blocks after them stays whole).
 */
export function renderNestedItem(path, options) {
  const { list, index } = path[path.length - 1];
  const item = list.children[index];
  const shallow = options.keepSubLists ? item : { ...item, children: item.children.filter((child) => child.type !== "list") };
  const own = renderListItem({ ...list, children: list.children.map((child, at) => (at === index ? shallow : child)) }, index, options);
  return path.slice(0, -1).reduceRight((inner, { list: outer }) => {
    const tag = outer.ordered ? "ol" : "ul";
    return `<${tag} class="md-nest">\n<li class="md-nest-li">\n${inner}\n</li>\n</${tag}>`;
  }, own);
}

function renderItem(item, options, tight) {
  const cls = item.task ? ` class="md-task${item.task.checked ? " md-task-done" : ""}"` : "";
  let inner = item.children
    .map((child, index) => {
      const html = renderBlock(child, options, tight);
      // In a tight item, a paragraph flows straight into the <li>; other blocks get lines.
      return tight && child.type === "paragraph" && index === 0 ? html : `\n${html}`;
    })
    .join("");
  if (item.task && !item.children.some((child) => child.taskBox)) {
    inner = `${taskBoxHtml(item.task, item.startLine, options)}${inner}`;
  }
  const last = item.children[item.children.length - 1];
  const closeOnNewLine = last && !(tight && last.type === "paragraph");
  return `<li${cls}>${inner}${closeOnNewLine ? "\n" : ""}</li>`;
}

const ALIGN_CLASS = { left: "md-align-left", center: "md-align-center", right: "md-align-right" };

function renderTable(table, options) {
  const cell = (tag, inlines, column) => {
    const align = table.align[column];
    const cls = align ? ` class="${ALIGN_CLASS[align]}"` : "";
    return `<${tag}${cls}>${renderInlines(inlines, options)}</${tag}>`;
  };
  const row = (tag, cells) => `<tr>${cells.map((inlines, column) => cell(tag, inlines, column)).join("")}</tr>`;
  const head = `<thead>\n${row("th", table.headInlines)}\n</thead>`;
  const body = table.rowInlines.length
    ? `\n<tbody>\n${table.rowInlines.map((cells) => row("td", cells)).join("\n")}\n</tbody>`
    : "";
  return `<table>\n${head}${body}\n</table>`;
}

/** The footnote section for the notes that were referred to, in order; "" if none. */
export function renderFootnotes(footnotes, options) {
  if (!footnotes.order.length) return "";
  const p = escapeHtml(options.idPrefix);
  const items = footnotes.order.map((note) => {
    const backs = [];
    for (let i = 1; i <= note.refCount; i += 1) {
      const id = `${p}fnref-${note.number}${i > 1 ? `-${i}` : ""}`;
      backs.push(
        `<a href="#${id}" class="md-footnote-back" aria-label="Back to reference ${note.number}">↩${i > 1 ? `<sup>${i}</sup>` : ""}</a>`,
      );
    }
    const back = ` ${backs.join(" ")}`;
    const children = note.children;
    const last = children[children.length - 1];
    let body = children
      .map((child) => (child === last && child.type === "paragraph" ? renderParagraph(child, options, false, back) : renderBlock(child, options)))
      .map(wrapLine)
      .join("");
    if (!last || last.type !== "paragraph") body += `${back.trim()}\n`;
    return `<li id="${p}fn-${note.number}">\n${body}</li>`;
  });
  return `<section class="md-footnotes">\n<hr>\n<ol>\n${items.join("\n")}\n</ol>\n</section>`;
}

export { plainText };
