// JavaScript, as LWC writes it: decorators such as @api are annotations, a template literal
// may run over lines (its "${...}" stays part of the string). A regex literal ("/it's/") is a
// string, so a quote inside it opens nothing.
import { clike, words } from "./clike.js";

const KEYWORDS = `async await break case catch class const continue debugger default delete do else
  export extends false finally for from function get if import in instanceof let new null of
  return set static super switch this throw true try typeof undefined var void while with yield`;

export const JS_CONFIG = {
  keywords: words(KEYWORDS),
  capitalTypes: true,
  lineComment: ["//"],
  blockComment: ["/*", "*/"],
  strings: [{ open: "`", multiline: true }, { open: '"' }, { open: "'" }],
  annotations: true,
  hook: regexHook,
};

// A "/" starts a regex, not a division, where a value is expected: at the line's start, after
// an operator or opening bracket, or after a keyword such as return.
const BEFORE_REGEX = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\b(?:return|typeof|case|do|else|in|of|yield|await|void|delete|instanceof|new|throw))$/;
const FLAGS = /[a-z]*/y;

function regexHook(text, at, tokens) {
  if (text[at] !== "/" || text[at + 1] === "/" || text[at + 1] === "*") return null;
  if (!BEFORE_REGEX.test(text.slice(0, at).trimEnd())) return null;
  const close = regexClose(text, at + 1);
  if (close < 0) return null;
  FLAGS.lastIndex = close + 1;
  const end = close + 1 + FLAGS.exec(text)[0].length;
  tokens.push({ from: at, to: end, kind: "string" });
  return { end };
}

// The closing "/" from `at`, past escapes and "[...]" classes (where "/" is literal); -1 if none.
function regexClose(text, at) {
  let inClass = false;
  for (let index = at; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\") index += 1;
    else if (char === "[") inClass = true;
    else if (char === "]") inClass = false;
    else if (char === "/" && !inClass) return index;
  }
  return -1;
}

export const js = clike(JS_CONFIG);
