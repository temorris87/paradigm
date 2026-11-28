// Code highlighting for fenced blocks: pure, lines in, token ranges out. The renderer
// (markdown/render.js) and the editor (editor/markdown-tokens.js) both use it.
//
//   highlightLines("apex", ["public class A {}"]) ->
//     { tokens: [[{ from: 0, to: 6, kind: "keyword" }, ...]], state: null }
//
// `to` is exclusive. `state` is what the last line leaves open (a block comment, a multi-line
// string, a tag, an Apex query); pass it back to carry on. Kinds: keyword, type, string,
// number, comment, annotation, tag, attr, expr, operator.
import { apex } from "./apex.js";
import { css } from "./css.js";
import { java } from "./java.js";
import { js } from "./js.js";
import { markup } from "./markup.js";
import { python } from "./python.js";
import { soql, sosl } from "./soql.js";

// Fence names, lower-cased, to their language's module.
const LANGUAGES = {
  apex,
  soql,
  sosl,
  visualforce: markup,
  vf: markup,
  aura: markup,
  html: markup,
  xml: markup,
  lwc: js,
  js,
  javascript: js,
  css,
  java,
  python,
  py: python,
};

/** Whether a fence's info word names a language we colour (any case). */
export function hasLanguage(lang) {
  return moduleFor(lang) !== null;
}

function moduleFor(lang) {
  const name = String(lang ?? "").toLowerCase();
  return Object.hasOwn(LANGUAGES, name) ? LANGUAGES[name] : null;
}

export function highlightLines(lang, lines, state = null) {
  const module = moduleFor(lang);
  if (!module) return { tokens: lines.map(() => []), state: null };
  const tokens = [];
  let carried = state;
  for (const line of lines) {
    const result = module.tokenizeLine(line, carried);
    tokens.push(result.tokens);
    carried = result.state;
  }
  return { tokens, state: carried };
}
