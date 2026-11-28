// Java: primitive types count as types; a text block (""") may run over lines.
import { clike, words } from "./clike.js";

const KEYWORDS = `abstract assert break case catch class const continue default do else enum exports
  extends false final finally for goto if implements import instanceof interface module native
  new null package permits private protected public record requires return sealed static
  strictfp super switch synchronized this throw throws transient true try var void volatile
  while yield`;

const TYPES = "boolean byte char double float int long short";

export const java = clike({
  keywords: words(KEYWORDS),
  types: words(TYPES),
  capitalTypes: true,
  loneCapitalTypes: true,
  lineComment: ["//"],
  blockComment: ["/*", "*/"],
  strings: [{ open: '"""', multiline: true }, { open: '"' }, { open: "'" }],
  annotations: true,
});
