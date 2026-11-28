// Python: "#" comments, triple-quoted strings over lines, prefixed strings (r"", f"", b"") and
// decorators (annotations). Built-in types and capitalised class names are types.
import { clike, words } from "./clike.js";

const KEYWORDS = `False None True and as assert async await break class continue def del elif else
  except finally for from global if import in is lambda match case nonlocal not or pass raise
  return try while with yield`;

const TYPES = "bool bytes complex dict float frozenset int list object set str tuple type";

export const python = clike({
  keywords: words(KEYWORDS),
  types: words(TYPES),
  capitalTypes: true,
  lineComment: ["#"],
  strings: [{ open: '"""', multiline: true }, { open: "'''", multiline: true }, { open: '"' }, { open: "'" }],
  stringPrefix: /^(?:[rRbBuUfF]|[rR][bBfF]|[bBfF][rR])$/,
  annotations: true,
});
