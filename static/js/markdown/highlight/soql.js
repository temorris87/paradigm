// SOQL and SOSL: Salesforce's query languages. Keywords ignore case; strings are single-quoted;
// a bind variable (":name") is plain. A word after a dot keeps its keyword colour (the query
// is left as it was). SOSL's search term in braces ("FIND {Acme}") is a string.
// The languages have no comments of their own, but notes annotate queries Apex-style, so "//"
// and "/* */" are coloured as comments (and are inside an Apex "[...]" query).
import { clike, words } from "./clike.js";

const SHARED = `and or not in like limit offset order by asc desc nulls first last where with
  null true false includes excludes update tracking viewstat security_enforced user_mode
  system_mode data category at above below above_or_below`;

const QUERY_WORDS = `select from group having rollup cube typeof when then else end using scope
  for view reference all rows count count_distinct sum avg min max format tolabel
  convertcurrency calendar_month calendar_year day_only fiscal_year grouping today yesterday
  tomorrow last_week this_week next_week last_month this_month next_month last_90_days
  next_90_days last_n_days next_n_days this_quarter last_quarter next_quarter this_year
  last_year next_year this_fiscal_year last_fiscal_year next_fiscal_year`;

const SEARCH_WORDS = `find returning fields all division snippet network highlight
  spell_correction metadata pricebookid`;

// "NAME FIELDS" and the like: a keyword only before FIELDS, so a Name field stays plain.
const SCOPE = /(?:name|email|phone|sidebar)\s+fields\b/iy;

function scopeHook(text, at, tokens) {
  if (/[\w$]/.test(text[at - 1] ?? "")) return null;
  SCOPE.lastIndex = at;
  const match = SCOPE.exec(text);
  if (!match) return null;
  tokens.push({ from: at, to: at + match[0].length, kind: "keyword" });
  return { end: at + match[0].length };
}

// "FROM Order", "FROM Group": the sObject after FROM is a name, plain like "FROM Account",
// even when it reads like a keyword.
const FROM_TARGET = /from(\s+)[A-Za-z_][\w$]*/iy;

function fromHook(text, at, tokens) {
  if (/[\w$:]/.test(text[at - 1] ?? "")) return null;
  FROM_TARGET.lastIndex = at;
  const match = FROM_TARGET.exec(text);
  if (!match) return null;
  tokens.push({ from: at, to: at + 4, kind: "keyword" });
  return { end: at + match[0].length };
}

export const SOQL_CONFIG = {
  keywords: words(`${SHARED} ${QUERY_WORDS}`, true),
  caseInsensitive: true,
  lineComment: ["//"],
  blockComment: ["/*", "*/"],
  strings: [{ open: "'" }],
  binds: true,
  keywordsAfterDot: true,
  hook: fromHook,
};

export const SOSL_CONFIG = {
  keywords: words(`${SHARED} ${SEARCH_WORDS}`, true),
  caseInsensitive: true,
  lineComment: ["//"],
  blockComment: ["/*", "*/"],
  strings: [{ open: "'" }],
  binds: true,
  keywordsAfterDot: true,
  braceStrings: true,
  hook: scopeHook,
};

export const soql = clike(SOQL_CONFIG);
export const sosl = clike(SOSL_CONFIG);
