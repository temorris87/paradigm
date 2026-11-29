// Spec 052: a name after a member dot is plain, and Apex built-in types need a capital.
import { md } from "./markdown-helpers.js";
import { codeBlockAt } from "../../static/js/editor/markdown-tokens.js";
import { assertEqual, assertTrue, test } from "./harness.js";
import { hasToken, kinds, lineKinds } from "./highlight-helpers.js";

test("highlight members: a method after '.' is plain, its receiver keeps its colour", () => {
  assertEqual(kinds("apex", "Account a = accMap.get(id);"), "type:Account");
  assertEqual(kinds("apex", "Database.update(a);"), "type:Database");
  assertEqual(kinds("js", "Array.from(x);"), "type:Array");
  assertEqual(kinds("apex", "this.list = l;"), "keyword:this");
  assertEqual(kinds("js", "a?.delete(k); obj. new"), "");
  assertEqual(kinds("python", "self.import_x(); a.set"), "");
});

test("highlight members: keywords still count after anything but a dot", () => {
  assertEqual(kinds("apex", "return list;"), "keyword:return");
  assertEqual(kinds("apex", "update accs;"), "keyword:update");
  assertEqual(kinds("apex", "insert accs; delete x;"), "keyword:insert | keyword:delete");
  assertEqual(kinds("js", "f(...this.items); x = 1. + new Foo()"), "keyword:this | number:1 | keyword:new | type:Foo");
  assertEqual(kinds("python", "from . import a"), "keyword:from | keyword:import");
});

test("highlight members: the dot may end one line or lead the next", () => {
  assertEqual(lineKinds("js", "Array.\n  from(x);\nreturn 1;").join(" / "), "type:Array /  / keyword:return | number:1");
  assertEqual(lineKinds("apex", "q\n  .update(a)\n  .get();").join(" / "), " /  / ");
  assertEqual(lineKinds("apex", "a.\n\nnew A();").join(" / "), " /  / type:A", "a blank line keeps the dot");
});

test("highlight members: Apex built-in types need a capital, keywords do not", () => {
  assertEqual(kinds("apex", "Date date = Date.today();"), "type:Date | type:Date");
  assertEqual(kinds("apex", "Id id; String s; List<Id> list;"), "type:Id | type:String | type:List | type:Id");
  assertEqual(kinds("apex", "SELECT_X; select; PUBLIC public"), "keyword:PUBLIC | keyword:public");
  assertEqual(kinds("apex", "Set<Id> a; set<Id> b;"), "type:Set | type:Id | type:Id");
});

test("highlight members: SOQL keeps its keywords, after a dot too", () => {
  assertEqual(kinds("apex", "x = [SELECT Id FROM A WHERE b.Order = 1 ORDER BY Name];"),
    "keyword:SELECT | keyword:FROM | keyword:WHERE | keyword:Order | number:1 | keyword:ORDER | keyword:BY");
  assertTrue(hasToken("soql", "SELECT Owner.Name FROM Account", "keyword", "SELECT"));
});

const ACCEPTANCE = "Map<Id, Account> accMap = new Map<Id, Account>(); Account a = accMap.get(id); Database.update(a); Date date = Date.today();";
const ACCEPTANCE_KINDS = "type:Map | type:Id | type:Account | keyword:new | type:Map | type:Id | type:Account | type:Account | type:Database | type:Date | type:Date";

test("highlight members: the spec's Apex line, as text, rendered and in the editor", () => {
  assertEqual(kinds("apex", ACCEPTANCE), ACCEPTANCE_KINDS);
  const html = md("```apex\n" + ACCEPTANCE + "\n```");
  for (const word of ["get", "update", "today", "id", "date"]) {
    assertTrue(!new RegExp(`<span class="tok-[a-z]+">${word}</span>`).test(html), `${word} is plain`);
  }
  const block = codeBlockAt(["```apex", ACCEPTANCE, "```"], 1);
  const editor = block.tokens[0].map(({ from, to, cls }) => `${cls.replace("tok-", "")}:${ACCEPTANCE.slice(from, to)}`).join(" | ");
  assertEqual(editor, ACCEPTANCE_KINDS);
});
