// Markup: HTML, XML, Aura and Visualforce, and LWC templates. Tag names (with their brackets)
// are tags, attribute names attrs, quoted values strings. An expression, Visualforce's or
// Aura's "{!...}" or LWC's "{prop}", is expr wherever it stands: in text, quoted or bare as a
// value. "<!-- -->" is a comment; <script> and <style> hold JavaScript and CSS.
//
// The state a line hands the next: { mode: "comment" }, { mode: "tag", quote? } (a tag still
// open, or a quoted value inside it), or { mode: "embed", lang, inner } (inside a script or
// style, with that language's own state).
import { css } from "./css.js";
import { js } from "./js.js";

const TAG_NAME = /[A-Za-z][\w:.-]*/y;
const ATTR_NAME = /[^\s"'<>/=]+/y;
const EXPR = /\{[!#]?[^{}]*\}/y;
const EMBEDS = { script: js, style: css };

function matchAt(regex, text, at) {
  regex.lastIndex = at;
  const match = regex.exec(text);
  return match ? match[0] : null;
}

function tokenizeLine(text, state) {
  const tokens = [];
  const push = (from, to, kind) => {
    if (to > from) tokens.push({ from, to, kind });
  };
  let at = 0;
  let mode = state;
  while (at < text.length || mode?.mode === "embed") {
    if (mode?.mode === "comment") {
      const close = text.indexOf("-->", at);
      const end = close < 0 ? text.length : close + 3;
      // The "<!--" that opened it on this line becomes one span with the rest.
      const last = tokens[tokens.length - 1];
      if (last?.kind === "comment" && last.to === at) last.to = end;
      else push(at, end, "comment");
      at = end;
      if (close < 0) return { tokens, state: mode };
      mode = null;
    } else if (mode?.mode === "tag") {
      const result = insideTag(text, at, mode, push);
      at = result.end;
      mode = result.state;
      if (at >= text.length) break;
    } else if (mode?.mode === "embed") {
      const result = embedded(text, at, mode, tokens);
      at = result.end;
      mode = result.state;
      if (mode) return { tokens, state: mode };
    } else {
      const result = inText(text, at, push);
      at = result.end;
      mode = result.state;
    }
  }
  return { tokens, state: mode };
}

// Text between tags: expressions, and the start of a tag or comment.
function inText(text, at, push) {
  if (text.startsWith("<!--", at)) {
    push(at, at + 4, "comment");
    return { end: at + 4, state: { mode: "comment" } };
  }
  if (text[at] === "<" && /[A-Za-z/!?]/.test(text[at + 1] ?? "")) {
    const slash = text[at + 1] === "/" || text[at + 1] === "!" || text[at + 1] === "?" ? 2 : 1;
    const name = matchAt(TAG_NAME, text, at + slash) ?? "";
    push(at, at + slash + name.length, "tag");
    return { end: at + slash + name.length, state: { mode: "tag", name: name.toLowerCase(), closing: slash === 2 } };
  }
  if (text[at] === "{") {
    const expr = matchAt(EXPR, text, at);
    if (expr) {
      push(at, at + expr.length, "expr");
      return { end: at + expr.length, state: null };
    }
  }
  return { end: at + 1, state: null };
}

// Inside "<name ...>": attributes and their values, up to ">" or "/>".
function insideTag(text, from, tag, push) {
  let at = from;
  if (tag.quote) {
    const end = quotedValue(text, at, tag.quote, push);
    if (end < 0) return { end: text.length, state: tag };
    at = end;
  }
  const open = { ...tag, quote: undefined };
  while (at < text.length) {
    const char = text[at];
    if (char === ">" || (char === "/" && text[at + 1] === ">") || (char === "?" && text[at + 1] === ">")) {
      const length = char === ">" ? 1 : 2;
      push(at, at + length, "tag");
      const embed = !tag.closing && char === ">" && EMBEDS[tag.name];
      return { end: at + length, state: embed ? { mode: "embed", lang: tag.name, inner: null } : null };
    }
    if (char === '"' || char === "'") {
      const end = quotedValue(text, at + 1, char, push, at);
      if (end < 0) return { end: text.length, state: { ...open, quote: char } };
      at = end;
    } else if (char === "{") {
      const expr = matchAt(EXPR, text, at);
      const end = at + (expr ? expr.length : 1);
      if (expr) push(at, end, "expr");
      at = end;
    } else if (/\s|=/.test(char)) {
      at += 1;
    } else {
      const name = matchAt(ATTR_NAME, text, at) ?? char;
      // A bare value after "=" is a string; a name on its own is an attribute.
      const value = /=\s*$/.test(text.slice(from, at));
      push(at, at + name.length, value ? "string" : "attr");
      at += name.length;
    }
  }
  return { end: at, state: open };
}

// A quoted value's body from `at` (its quote at `start`, if on this line): strings with any
// expressions in them cut out. Just past the closing quote, or -1 if it stays open.
function quotedValue(text, at, quote, push, start = at) {
  let piece = start;
  for (let index = at; index < text.length; index += 1) {
    if (text[index] === quote) {
      push(piece, index + 1, "string");
      return index + 1;
    }
    const expr = text[index] === "{" ? matchAt(EXPR, text, index) : null;
    if (expr) {
      push(piece, index, "string");
      push(index, index + expr.length, "expr");
      index += expr.length - 1;
      piece = index + 1;
    }
  }
  push(piece, text.length, "string");
  return -1;
}

// A script's or style's body, in its own language, up to its closing tag.
function embedded(text, at, mode, tokens) {
  const closer = new RegExp(`</${mode.lang}\\b`, "i").exec(text.slice(at));
  const end = closer ? at + closer.index : text.length;
  const result = EMBEDS[mode.lang].tokenizeLine(text.slice(at, end), mode.inner);
  for (const token of result.tokens) tokens.push({ from: token.from + at, to: token.to + at, kind: token.kind });
  if (!closer) return { end, state: { ...mode, inner: result.state } };
  return { end, state: null };
}

export const markup = { tokenizeLine };
