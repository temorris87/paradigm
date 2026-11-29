// The scanner the C-like languages share (Apex, SOQL, SOSL, JavaScript, Java, Python): one
// line in, its tokens out, with the state a line hands the next (an open block comment or an
// open multi-line string). Each language is a config: its words, comments, quotes and extras.
//
//   scan(config, text, from, state, stop) -> { tokens, state, end, stopped }
//
// `stop` is a closing character (Apex's "]" round a query): met outside strings and comments
// at bracket depth 0, the scan ends there with `stopped` set and `end` at that character.
//
// A name after a member dot ("accMap.get", "Array.from") is a method or field: plain, never a
// keyword or a type. A dot ending its line carries { mode: "member" } to the next. Configs with
// `keywordsAfterDot` (the queries) keep their words as they are.
const IDENT = /[A-Za-z_$][\w$]*/y;
const NUMBER = /(?:0[xX][\da-fA-F_]+|(?:\d[\d_]*(?:\.\d[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?)[A-Za-z]?/y;
const DOTTED = /@[A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*)*/y;

/** A config's words as a set, lower-cased when the language ignores case. */
export function words(list, caseInsensitive = false) {
  return new Set(list.trim().split(/\s+/).map((word) => (caseInsensitive ? word.toLowerCase() : word)));
}

/** A language's line tokenizer from its config. */
export function clike(config) {
  return { tokenizeLine: (text, state) => {
    const result = scan(config, text, 0, state, null);
    return { tokens: result.tokens, state: result.state };
  } };
}

function matchAt(regex, text, at) {
  regex.lastIndex = at;
  const match = regex.exec(text);
  return match ? match[0] : null;
}

export function scan(config, text, from, state, stop) {
  const tokens = [];
  const push = (start, end, kind) => {
    if (end > start && kind) tokens.push({ from: start, to: end, kind });
  };
  let at = from;
  let member = state?.mode === "member" && !config.keywordsAfterDot;
  if (state?.mode === "comment") {
    const close = text.indexOf(config.blockComment[1], at);
    if (close < 0) return { tokens: [{ from: at, to: text.length, kind: "comment" }], state, end: text.length, stopped: false };
    at = close + config.blockComment[1].length;
    push(from, at, "comment");
  } else if (state?.mode === "string") {
    const end = closeOf(text, at, state.close);
    push(at, end < 0 ? text.length : end, "string");
    if (end < 0) return { tokens, state, end: text.length, stopped: false };
    at = end;
  }
  let depth = 0;
  while (at < text.length) {
    const char = text[at];
    if (stop && char === stop && depth === 0) return { tokens, state: null, end: at, stopped: true };
    if (/\s/.test(char)) {
      at += 1;
      continue;
    }
    const afterDot = member;
    member = false;
    const hooked = config.hook?.(text, at, tokens);
    if (hooked) {
      if (hooked.state) return { tokens, state: hooked.state, end: text.length, stopped: false };
      at = hooked.end;
      continue;
    }
    if (config.lineComment?.some((mark) => text.startsWith(mark, at))) {
      push(at, text.length, "comment");
      return { tokens, state: null, end: text.length, stopped: false };
    }
    if (config.blockComment && text.startsWith(config.blockComment[0], at)) {
      const close = text.indexOf(config.blockComment[1], at + config.blockComment[0].length);
      if (close < 0) {
        push(at, text.length, "comment");
        return { tokens, state: { mode: "comment" }, end: text.length, stopped: false };
      }
      push(at, close + config.blockComment[1].length, "comment");
      at = close + config.blockComment[1].length;
      continue;
    }
    const quote = config.strings.find((kind) => text.startsWith(kind.open, at));
    if (quote) {
      const result = readString(text, at, at + quote.open.length, quote);
      push(at, result.end, "string");
      if (result.state) return { tokens, state: result.state, end: text.length, stopped: false };
      at = result.end;
      continue;
    }
    if (char === "@" && config.annotations) {
      const name = matchAt(DOTTED, text, at);
      if (name && name.length > 1) {
        push(at, at + name.length, "annotation");
        at += name.length;
        continue;
      }
    }
    if (char === ":" && config.binds) {
      // A query's bind variable (":name") is plain, even when it reads like a keyword.
      const name = matchAt(IDENT, text, at + 1);
      at += 1 + (name ? name.length : 0);
      continue;
    }
    if (char === "{" && config.braceStrings) {
      const close = text.indexOf("}", at);
      const end = close < 0 ? text.length : close + 1;
      push(at, end, "string");
      at = end;
      continue;
    }
    const number = /[\d.]/.test(char) ? matchAt(NUMBER, text, at) : null;
    if (number && (char !== "." || number.length > 1)) {
      push(at, at + number.length, "number");
      at += number.length;
      continue;
    }
    const word = matchAt(IDENT, text, at);
    if (word) {
      const prefixed = config.stringPrefix?.test(word) && config.strings.find((kind) => text.startsWith(kind.open, at + word.length));
      if (prefixed) {
        const result = readString(text, at, at + word.length + prefixed.open.length, prefixed);
        push(at, result.end, "string");
        if (result.state) return { tokens, state: result.state, end: text.length, stopped: false };
        at = result.end;
        continue;
      }
      if (!afterDot) push(at, at + word.length, classify(config, word));
      at += word.length;
      continue;
    }
    if (char === "[") depth += 1;
    else if (char === "]") depth = Math.max(0, depth - 1);
    else if (char === "." && !config.keywordsAfterDot) member = isMemberDot(text, at);
    at += 1;
  }
  return { tokens, state: member ? { mode: "member" } : null, end: text.length, stopped: false };
}

// A dot that reaches a member: right after a value ("a.b", "f().b") or leading its line ("  .b"
// in a chain). Not a spread or range ("...this"), nor Python's "from . import".
function isMemberDot(text, at) {
  if (text[at - 1] === "." || text[at + 1] === ".") return false;
  return at === 0 || !/\s/.test(text[at - 1]) || text.slice(0, at).trim() === "";
}

function classify(config, word) {
  const key = config.caseInsensitive ? word.toLowerCase() : word;
  if (config.keywords.has(key)) return "keyword";
  // Apex ignores case, but a built-in type is written capitalised: "id" and "date" are variables.
  if (config.types?.has(key) && (!config.capitalBuiltins || /^[A-Z]/.test(word))) return "type";
  // A capitalised name is a class or type; an ALL_CAPS one is a constant and stays plain.
  // With loneCapitalTypes, a lone capital ("class A extends B", a generic's T) is a type too;
  // Python leaves it off, where "X" is as often data as a class.
  const lone = config.loneCapitalTypes && word.length === 1;
  if (config.capitalTypes && /^[A-Z]/.test(word) && (/[a-z]/.test(word) || lone)) return "type";
  return null;
}

// The string from `start`, its body from `body`: { end } when it closes on this line, and
// for a multi-line quote left open, the state the next line resumes in.
function readString(text, start, body, quote) {
  const close = quote.close ?? quote.open;
  const end = closeOf(text, body, close);
  if (end >= 0) return { end };
  return { end: text.length, state: quote.multiline ? { mode: "string", close } : null };
}

// Just past `close` from `at`, skipping backslash escapes; -1 if it does not close here.
function closeOf(text, at, close) {
  for (let index = at; index < text.length; index += 1) {
    if (text[index] === "\\") index += 1;
    else if (text.startsWith(close, index)) return index + close.length;
  }
  return -1;
}
