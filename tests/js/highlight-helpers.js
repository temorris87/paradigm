// Shared by the code-highlighting tests: a block's tokens as readable text, one string per
// line ("kind:text | kind:text"), and the state the block leaves open.
import { highlightLines } from "../../static/js/markdown/highlight/index.js";

export function lineKinds(lang, source, state = null) {
  const lines = source.split("\n");
  const result = highlightLines(lang, lines, state);
  return result.tokens.map((tokens, index) => tokens.map(({ from, to, kind }) => `${kind}:${lines[index].slice(from, to)}`).join(" | "));
}

export function kinds(lang, source) {
  return lineKinds(lang, source).join(" / ");
}

/** Whether `text` on the one-line source is coloured as `kind`. */
export function hasToken(lang, source, kind, text) {
  return kinds(lang, source).split(/ \| | \/ /).includes(`${kind}:${text}`);
}
