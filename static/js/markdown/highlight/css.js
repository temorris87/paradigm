// CSS: selectors and declarations. Outside a block, or where a "{" comes before the next ";"
// or "}", the text is a selector: element names are tags, ".class", "#id" and ":pseudo" are
// types. Inside a block a name before ":" is a property (attr). At-rules and !important are
// keywords; lengths and hex colours are numbers. The state carries the brace depth and an
// open comment.
const NAME = /-{0,2}[A-Za-z_][\w-]*/y;
const NUMBER = /(?:\d+\.?\d*|\.\d+)(?:%|[A-Za-z]+)?/y;
const HEX = /#[\da-fA-F]{3,8}\b/y;

function matchAt(regex, text, at) {
  regex.lastIndex = at;
  const match = regex.exec(text);
  return match ? match[0] : null;
}

// Whether the text at `at` is a selector: no open block, or a "{" ahead before ";" or "}".
function inSelector(text, at, depth) {
  const ahead = /[{;}]/.exec(text.slice(at));
  if (ahead) return ahead[0] === "{";
  return depth === 0;
}

function tokenizeLine(text, state) {
  const tokens = [];
  const push = (from, to, kind) => {
    if (to > from) tokens.push({ from, to, kind });
  };
  let depth = state?.depth ?? 0;
  let at = 0;
  let parens = 0; // inside "(...)" of a selector or at-rule, which reads like a declaration
  if (state?.comment) {
    const close = text.indexOf("*/");
    if (close < 0) return { tokens: [{ from: 0, to: text.length, kind: "comment" }], state };
    push(0, close + 2, "comment");
    at = close + 2;
  }
  while (at < text.length) {
    const char = text[at];
    if (text.startsWith("/*", at)) {
      const close = text.indexOf("*/", at + 2);
      if (close < 0) {
        push(at, text.length, "comment");
        return { tokens, state: { depth, comment: true } };
      }
      push(at, close + 2, "comment");
      at = close + 2;
    } else if (char === '"' || char === "'") {
      const end = closeOf(text, at + 1, char);
      push(at, end, "string");
      at = end;
    } else if (char === "{" || char === "}") {
      depth = char === "{" ? depth + 1 : Math.max(0, depth - 1);
      at += 1;
    } else if (char === "@") {
      const name = matchAt(NAME, text, at + 1);
      push(at, at + 1 + (name?.length ?? 0), "keyword");
      at += 1 + (name?.length ?? 0);
    } else if (char === "!" && /^!\s*important/i.test(text.slice(at))) {
      const length = /^!\s*important/i.exec(text.slice(at))[0].length;
      push(at, at + length, "keyword");
      at += length;
    } else if (char === "(" || char === ")") {
      parens = Math.max(0, parens + (char === "(" ? 1 : -1));
      at += 1;
    } else if (!parens && inSelector(text, at, depth)) {
      at = selectorPart(text, at, push);
    } else {
      at = declarationPart(text, at, push);
    }
  }
  return { tokens, state: depth ? { depth, comment: false } : null };
}

function selectorPart(text, at, push) {
  const char = text[at];
  if (char === "." || char === "#" || char === ":") {
    const colons = char === ":" && text[at + 1] === ":" ? 2 : 1;
    const name = matchAt(NAME, text, at + colons);
    push(at, at + colons + (name?.length ?? 0), "type");
    return at + colons + (name?.length ?? 0);
  }
  const name = matchAt(NAME, text, at);
  if (name) {
    push(at, at + name.length, "tag");
    return at + name.length;
  }
  return at + 1;
}

function declarationPart(text, at, push) {
  const char = text[at];
  const hex = char === "#" ? matchAt(HEX, text, at) : null;
  if (hex) {
    push(at, at + hex.length, "number");
    return at + hex.length;
  }
  if (/[\d.]/.test(char) && !/[\w-]/.test(text[at - 1] ?? "")) {
    const number = matchAt(NUMBER, text, at);
    if (number) {
      push(at, at + number.length, "number");
      return at + number.length;
    }
  }
  const name = matchAt(NAME, text, at);
  if (name) {
    // A property: the name before ":" at the start of a declaration.
    const before = text.slice(0, at).trimEnd();
    const starts = before === "" || /[{;(]$/.test(before);
    if (starts && /^\s*:/.test(text.slice(at + name.length))) push(at, at + name.length, "attr");
    return at + name.length;
  }
  return at + 1;
}

function closeOf(text, at, quote) {
  for (let index = at; index < text.length; index += 1) {
    if (text[index] === "\\") index += 1;
    else if (text[index] === quote) return index + 1;
  }
  return text.length;
}

export const css = { tokenizeLine };
