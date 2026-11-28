import { highlightLines } from "../../static/js/markdown/highlight/index.js";
import { assertEqual, test } from "./harness.js";
import { kinds, lineKinds } from "./highlight-helpers.js";

test("highlight js: keywords, strings, numbers, comments and decorators", () => {
  assertEqual(kinds("js", "import { LightningElement, api } from 'lwc';"), "keyword:import | type:LightningElement | keyword:from | string:'lwc'");
  assertEqual(kinds("lwc", "  @api recordId; // id"), "annotation:@api | comment:// id");
  assertEqual(kinds("javascript", 'const n = 0x1f + 3.5e2 + "s";'), 'keyword:const | number:0x1f | number:3.5e2 | string:"s"');
  // Case-sensitive: "Const" is a type-like name, not the keyword.
  assertEqual(kinds("js", "Const const"), "type:Const | keyword:const");
});

test("highlight js: a template literal and a block comment over lines", () => {
  assertEqual(lineKinds("js", "s = `a\nb ${x}`; let y;").join(" / "), "string:`a / string:b ${x}` | keyword:let");
  assertEqual(lineKinds("js", "/* a\nb */ let").join(" / "), "comment:/* a / comment:b */ | keyword:let");
  assertEqual(highlightLines("js", ["s = `open"]).state.close, "`");
});

test("highlight java: keywords, primitive types, annotations, text blocks", () => {
  assertEqual(kinds("java", "@Override public static int main(String[] args) {"),
    "annotation:@Override | keyword:public | keyword:static | type:int | type:String");
  assertEqual(kinds("java", "char c = 'x'; // c"), "type:char | string:'x' | comment:// c");
  assertEqual(kinds("java", "PUBLIC"), "");
  assertEqual(kinds("java", "public class A extends B {}"), "keyword:public | keyword:class | type:A | keyword:extends | type:B");
  assertEqual(lineKinds("java", 'String t = """\n  a\n  """;').join(" / "), 'type:String | string:""" / string:  a / string:  """');
  assertEqual(lineKinds("java", "/* a\n b\n c */").join(" / "), "comment:/* a / comment: b / comment: c */");
});

test("highlight python: keywords, decorators, prefixed and triple-quoted strings", () => {
  assertEqual(kinds("python", "@dataclass"), "annotation:@dataclass");
  assertEqual(kinds("py", "class Foo(Base):"), "keyword:class | type:Foo | type:Base");
  assertEqual(kinds("py", "x = f\"hi {a}\" + r'\\d'  # c"), "string:f\"hi {a}\" | string:r'\\d' | comment:# c");
  assertEqual(kinds("py", "def f(n: int) -> None: return 1.5"), "keyword:def | type:int | keyword:None | keyword:return | number:1.5");
  assertEqual(kinds("py", "none NONE"), "");
  assertEqual(lineKinds("py", '"""doc\nmore\n""" + x').join(" / "), 'string:"""doc / string:more / string:"""');
  assertEqual(highlightLines("py", ["'''open"]).state.close, "'''");
});

test("highlight css: selectors, properties, values, at-rules and comments", () => {
  assertEqual(kinds("css", ":host { display: block; }"), "type::host | attr:display");
  assertEqual(kinds("css", "div.card:hover > p {"), "tag:div | type:.card | type::hover | tag:p");
  assertEqual(lineKinds("css", ".b {\n  color: #fff !important;\n  margin: 0 4px;\n  --gap: 1rem;\n  font: 'Mono';\n}").join(" / "),
    "type:.b / attr:color | number:#fff | keyword:!important / attr:margin | number:0 | number:4px / attr:--gap | number:1rem / attr:font | string:'Mono' / ");
  assertEqual(kinds("css", "@media (max-width: 600px) { .c { top: 1px } }"), "keyword:@media | attr:max-width | number:600px | type:.c | attr:top | number:1px");
  assertEqual(lineKinds("css", "/* a\nb\nc */ p {}").join(" / "), "comment:/* a / comment:b / comment:c */ | tag:p");
});

test("highlight js: a regex literal is a string, so a quote inside it opens nothing", () => {
  assertEqual(kinds("js", "re = /it's/g; x = 'ok'"), "string:/it's/g | string:'ok'");
  assertEqual(kinds("js", "if (/[/']/.test(s)) return /a\\/b/;"), "keyword:if | string:/[/']/ | keyword:return | string:/a\\/b/");
  // After a value, "/" divides.
  assertEqual(kinds("js", "n = a / 2 / b; m = (x) / 3"), "number:2 | number:3");
});
