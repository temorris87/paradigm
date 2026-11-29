// Apex: Java-like, but keywords ignore case (built-in types count only capitalised, so "id"
// and "date" can be variables) and strings are single-quoted.
// A "[SELECT ...]" or "[FIND ...]" is SOQL or SOSL up to its "]", over as many lines as it
// takes: the state then holds the query's language and its own state. A "[" that ends its line
// may open a query on the next one (the common layout), so it carries a "bracket" state.
import { scan, words } from "./clike.js";
import { SOQL_CONFIG, SOSL_CONFIG } from "./soql.js";

const KEYWORDS = `abstract after before break catch class continue delete do else enum extends false
  final finally for global if implements inherited insert instanceof interface merge new null
  on override private protected public return sharing static super switch testmethod this
  throw transient trigger true try undelete update upsert virtual void webservice when while
  with without get set`;

const TYPES = `blob boolean date datetime decimal double id integer long object string time list map
  set sobject`;

const QUERY = /\[\s*(select|find)\b/iy;
const QUERY_START = /^\s*(select|find)\b/i;
// "set" is a keyword (a property's "get; set;") but the collection type in "Set<Id>".
const SET_TYPE = /set(?=\s*<)/iy;

const APEX_CONFIG = {
  keywords: words(KEYWORDS, true),
  types: words(TYPES, true),
  caseInsensitive: true,
  capitalBuiltins: true,
  capitalTypes: true,
  loneCapitalTypes: true,
  lineComment: ["//"],
  blockComment: ["/*", "*/"],
  strings: [{ open: "'" }],
  annotations: true,
  hook: apexHook,
};

function configOf(lang) {
  return lang === "sosl" ? SOSL_CONFIG : SOQL_CONFIG;
}

function apexHook(text, at, tokens) {
  if (text[at] === "[") return queryHook(text, at, tokens);
  if ((text[at] === "s" || text[at] === "S") && !/[\w$]/.test(text[at - 1] ?? "")) return setTypeHook(text, at, tokens);
  return null;
}

// "[" opening a query: its tokens go in `tokens`; the scan resumes after its "]", or the
// query stays open into the next line. A "[" with nothing after it waits for the next line.
function queryHook(text, at, tokens) {
  QUERY.lastIndex = at;
  const match = QUERY.exec(text);
  if (!match) return text.slice(at + 1).trim() === "" ? { end: text.length, state: { mode: "bracket" } } : null;
  return runQuery(text, at + 1, langOf(match[1]), null, tokens);
}

function setTypeHook(text, at, tokens) {
  SET_TYPE.lastIndex = at;
  if (!SET_TYPE.test(text)) return null;
  // Capitalised like the other built-in types; a lower-case "set<" is plain, not the keyword.
  if (text[at] === "S") tokens.push({ from: at, to: at + 3, kind: "type" });
  return { end: at + 3 };
}

function langOf(word) {
  return word.toLowerCase() === "find" ? "sosl" : "soql";
}

function runQuery(text, from, lang, inner, tokens) {
  const result = scan(configOf(lang), text, from, inner, "]");
  tokens.push(...result.tokens);
  if (result.stopped) return { end: result.end + 1 };
  return { end: text.length, state: { mode: "query", lang, inner: result.state } };
}

function tokenizeLine(text, state) {
  const tokens = [];
  let from = 0;
  let carried = state;
  if (state?.mode === "bracket") {
    // Blank lines keep the bracket open; anything but SELECT or FIND makes it plain Apex.
    if (text.trim() === "") return { tokens, state };
    const start = QUERY_START.exec(text);
    carried = null;
    if (start) state = { mode: "query", lang: langOf(start[1]), inner: null };
  }
  if (state?.mode === "query") {
    const query = runQuery(text, 0, state.lang, state.inner, tokens);
    if (query.state) return { tokens, state: query.state };
    from = query.end;
    carried = null;
  }
  const result = scan(APEX_CONFIG, text, from, carried, null);
  return { tokens: tokens.concat(result.tokens), state: result.state };
}

export const apex = { tokenizeLine };
