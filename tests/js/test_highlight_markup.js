import { highlightLines } from "../../static/js/markdown/highlight/index.js";
import { assertEqual, test } from "./harness.js";
import { kinds, lineKinds } from "./highlight-helpers.js";

test("highlight markup: tags, attributes and quoted values", () => {
  assertEqual(kinds("html", '<div class="a b" hidden>text</div>'),
    'tag:<div | attr:class | string:"a b" | attr:hidden | tag:> | tag:</div | tag:>');
  assertEqual(kinds("xml", "<?xml version='1.0'?>"), "tag:<?xml | attr:version | string:'1.0' | tag:?>");
  assertEqual(kinds("html", "<br/>"), "tag:<br | tag:/>");
  assertEqual(kinds("html", "a < b"), "");
});

test("highlight markup: Visualforce, Aura and LWC expressions", () => {
  assertEqual(kinds("vf", '<apex:outputText value="{!account.Name}"/>'),
    'tag:<apex:outputText | attr:value | string:" | expr:{!account.Name} | string:" | tag:/>');
  assertEqual(kinds("visualforce", "Hello {!$User.FirstName}"), "expr:{!$User.FirstName}");
  assertEqual(kinds("aura", '<ui:button label="Go {!v.x} now"/>'),
    'tag:<ui:button | attr:label | string:"Go  | expr:{!v.x} | string: now" | tag:/>');
  assertEqual(kinds("html", "<lightning-button onclick={handleClick}>{label}</lightning-button>"),
    "tag:<lightning-button | attr:onclick | expr:{handleClick} | tag:> | expr:{label} | tag:</lightning-button | tag:>");
});

test("highlight markup: comments and tags over lines", () => {
  assertEqual(lineKinds("html", "<!-- one\ntwo\nthree --> <p>").join(" / "), "comment:<!-- one / comment:two / comment:three --> | tag:<p | tag:>");
  assertEqual(lineKinds("vf", '<apex:page controller="X"\n   rendered="true">').join(" / "),
    'tag:<apex:page | attr:controller | string:"X" / attr:rendered | string:"true" | tag:>');
  assertEqual(kinds("vf", "<!-- a comment --> x"), "comment:<!-- a comment -->");
  assertEqual(highlightLines("html", ["<a href='x"]).state.quote, "'");
});

test("highlight markup: script and style bodies in their own language", () => {
  assertEqual(kinds("html", '<script>const a = "<b>"; // x'), 'tag:<script | tag:> | keyword:const | string:"<b>" | comment:// x');
  assertEqual(lineKinds("html", "<script>\nlet a;\n</script><p>").join(" / "), "tag:<script | tag:> / keyword:let / tag:</script | tag:> | tag:<p | tag:>");
  assertEqual(kinds("html", "<style>.a { color: red; }</style>"), "tag:<style | tag:> | type:.a | attr:color | tag:</style | tag:>");
});
