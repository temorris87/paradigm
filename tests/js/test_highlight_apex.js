import { highlightLines } from "../../static/js/markdown/highlight/index.js";
import { assertEqual, assertTrue, test } from "./harness.js";
import { hasToken, kinds, lineKinds } from "./highlight-helpers.js";

test("highlight apex: keywords, types, strings, numbers, comments and annotations", () => {
  assertEqual(kinds("apex", "@isTest"), "annotation:@isTest");
  assertEqual(kinds("apex", "public class OrderSyncTest {"), "keyword:public | keyword:class | type:OrderSyncTest");
  assertEqual(kinds("apex", "static Integer n = 200; // cap"), "keyword:static | type:Integer | number:200 | comment:// cap");
  assertEqual(kinds("apex", "String s = 'it\\'s Open';"), "type:String | string:'it\\'s Open'");
  assertEqual(kinds("apex", "@AuraEnabled(cacheable=true)"), "annotation:@AuraEnabled | keyword:true");
});

test("highlight apex: keywords and built-in types ignore case; constants stay plain", () => {
  assertEqual(kinds("apex", "PUBLIC Static VOID run()"), "keyword:PUBLIC | keyword:Static | keyword:VOID");
  assertEqual(kinds("apex", "ID a; list<id> b; MAP<Id, String> c;"), "type:ID | type:list | type:id | type:MAP | type:Id | type:String");
  assertEqual(kinds("apex", "x = MAX_SIZE;"), "");
});

test("highlight apex: a block comment over three lines", () => {
  assertEqual(lineKinds("apex", "/* one\ntwo\nthree */ Integer x;").join(" / "), "comment:/* one / comment:two / comment:three */ | type:Integer");
  assertEqual(highlightLines("apex", ["/* open"]).state.mode, "comment");
});

test("highlight apex: SOQL and SOSL inside brackets", () => {
  const line = "List<Account> a = [SELECT Id FROM Account WHERE Status = 'Open' AND Id IN :ids LIMIT 200];";
  assertEqual(kinds("apex", line), "type:List | type:Account | keyword:SELECT | keyword:FROM | keyword:WHERE | string:'Open' | keyword:AND | keyword:IN | keyword:LIMIT | number:200");
  assertTrue(hasToken("apex", "x = [select id from Contact];", "keyword", "select"));
  assertEqual(kinds("apex", "r = [FIND {Acme} IN ALL FIELDS RETURNING Account(Name)];"), "keyword:FIND | string:{Acme} | keyword:IN | keyword:ALL | keyword:FIELDS | keyword:RETURNING");
  // Back in Apex after "]": a type again, and "select" outside a query is plain.
  assertEqual(kinds("apex", "[SELECT Id FROM A] ; Integer select;"), "keyword:SELECT | keyword:FROM | type:Integer");
  assertEqual(kinds("apex", "x[0] = 1;"), "number:0 | number:1");
});

test("highlight apex: a query over lines carries its state", () => {
  assertEqual(lineKinds("apex", "c = [SELECT Id\n  FROM Contact WHERE Name = 'x'];\nInteger n;").join(" / "),
    "keyword:SELECT / keyword:FROM | keyword:WHERE | string:'x' / type:Integer");
  const open = highlightLines("apex", ["c = [SELECT Id"]).state;
  assertEqual(open.mode, "query");
  assertEqual(open.lang, "soql");
});

test("highlight apex: a '[' ending its line opens a query on the next", () => {
  assertEqual(lineKinds("apex", "List<Account> a = [\n  SELECT Id\n  FROM Account];\nInteger n;").join(" / "),
    "type:List | type:Account / keyword:SELECT / keyword:FROM / type:Integer");
  assertEqual(lineKinds("apex", "r = [\n\n  FIND {Acme} RETURNING Account];").join(" / "), " /  / keyword:FIND | string:{Acme} | keyword:RETURNING", "a blank line keeps it open");
  // Anything else after the bracket is plain Apex again: an index, not a query.
  assertEqual(lineKinds("apex", "x = arr[\n  Integer.valueOf(i)];").join(" / "), " / type:Integer");
  assertEqual(highlightLines("apex", ["a = ["]).state.mode, "bracket");
});

test("highlight apex: Set<...> is a type, like List and Map; a property's set is a keyword", () => {
  assertEqual(kinds("apex", "Set<Id> ids = new Set<Id>(); List<Id> l;"), "type:Set | type:Id | keyword:new | type:Set | type:Id | type:List | type:Id");
  assertEqual(kinds("apex", "SET <Id> s; Integer n { get; set; }"), "type:SET | type:Id | type:Integer | keyword:get | keyword:set");
  assertEqual(kinds("apex", "reset<x"), "");
});

test("highlight soql and sosl: // and /* */ are comments, inside Apex too", () => {
  assertEqual(kinds("soql", "SELECT Id FROM Account // all"), "keyword:SELECT | keyword:FROM | comment:// all");
  assertEqual(kinds("sosl", "FIND {x} /* any */ RETURNING Account"), "keyword:FIND | string:{x} | comment:/* any */ | keyword:RETURNING");
  assertEqual(lineKinds("apex", "a = [SELECT Id /* x\ny */ FROM A];").join(" / "), "keyword:SELECT | comment:/* x / comment:y */ | keyword:FROM");
});

test("highlight soql: keywords ignore case, binds are plain", () => {
  assertEqual(kinds("soql", "SELECT Id FROM Account WHERE Name LIKE 'A%' AND CreatedDate = LAST_N_DAYS:30"),
    "keyword:SELECT | keyword:FROM | keyword:WHERE | keyword:LIKE | string:'A%' | keyword:AND | keyword:LAST_N_DAYS | number:30");
  assertEqual(kinds("SOQL", "select id from Account where Id in :limit"), "keyword:select | keyword:from | keyword:where | keyword:in");
  assertEqual(kinds("soql", "ORDER BY Name DESC NULLS LAST"), "keyword:ORDER | keyword:BY | keyword:DESC | keyword:NULLS | keyword:LAST");
  // An sObject named like a keyword is still a name after FROM; ORDER BY is still keywords.
  assertEqual(kinds("soql", "SELECT Id FROM Group"), "keyword:SELECT | keyword:FROM");
  assertEqual(kinds("apex", "o = [SELECT Id FROM Order ORDER BY Name];"), "keyword:SELECT | keyword:FROM | keyword:ORDER | keyword:BY");
});

test("highlight sosl: the search term is a string, scopes before FIELDS are keywords", () => {
  assertEqual(kinds("sosl", "FIND {Acme*} IN NAME FIELDS RETURNING Account(Name)"),
    "keyword:FIND | string:{Acme*} | keyword:IN | keyword:NAME FIELDS | keyword:RETURNING");
  assertEqual(kinds("sosl", "find 'x' returning Contact"), "keyword:find | string:'x' | keyword:returning");
});

test("highlight: fence names ignore case; unknown ones are plain", () => {
  assertEqual(kinds("APEX", "public"), "keyword:public");
  assertEqual(kinds("Apex", "public"), "keyword:public");
  assertEqual(kinds("text", "public class"), "");
  assertEqual(kinds("mermaid", "graph TD"), "");
  assertEqual(kinds("", "public"), "");
  assertEqual(kinds("constructor", "public"), "");
  assertEqual(highlightLines("text", ["a", "b"]).tokens.length, 2);
});
