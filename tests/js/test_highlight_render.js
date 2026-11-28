import { codeBlockAt, tokenizeLine } from "../../static/js/editor/markdown-tokens.js";
import { EditorView } from "../../static/js/editor/render.js";
import { Vim } from "../../static/js/editor/vim.js";
import { assertEqual, assertTrue, test } from "./harness.js";
import { md } from "./markdown-helpers.js";

test("highlight render: tokens become tok spans, with the language label", () => {
  assertEqual(md("```apex\npublic Integer n = 200;\n```"),
    '<pre data-lang="apex"><code class="language-apex"><span class="tok-keyword">public</span> ' +
    '<span class="tok-type">Integer</span> n = <span class="tok-number">200</span>;\n</code></pre>');
  // The label is the info word as written, lower-cased.
  assertTrue(md("```APEX\nx\n```").startsWith('<pre data-lang="apex"><code class="language-APEX">'));
  assertTrue(md("```Py extra\nx\n```").startsWith('<pre data-lang="py">'));
});

test("highlight render: text is escaped, inside tokens too", () => {
  const html = md("```js\nconst s = '<script>alert(1)</script>';\n```");
  assertTrue(html.includes('<span class="tok-string">&#39;&lt;script&gt;alert(1)&lt;/script&gt;&#39;</span>'), html);
  assertTrue(!html.includes("<script>"));
  assertTrue(!html.includes("style="));
});

test("highlight render: a comment over three lines is a comment on each", () => {
  const html = md("```java\n/* a\nb\nc */\n```");
  assertEqual(html, '<pre data-lang="java"><code class="language-java"><span class="tok-comment">/* a</span>\n' +
    '<span class="tok-comment">b</span>\n<span class="tok-comment">c */</span>\n</code></pre>');
});

test("highlight render: no language, text and mermaid stay as they were", () => {
  assertEqual(md("```\npublic\n```"), "<pre><code>public\n</code></pre>");
  assertEqual(md("```text\npublic\n```"), '<pre><code class="language-text">public\n</code></pre>');
  assertEqual(md("```mermaid\ngraph TD\n```"), '<div class="md-mermaid">graph TD\n</div>');
  assertEqual(md("    public class"), "<pre><code>public class\n</code></pre>");
});

function blockKinds(lines, index) {
  const block = codeBlockAt(lines, index);
  return block.tokens[index - block.start].map(({ from, to, cls }) => `${cls}:${lines[index].slice(from, to)}`).join(" | ");
}

test("highlight editor: a code line gets its block's tokens", () => {
  const lines = ["# Notes", "```apex", "/* one", "two */ Integer n;", "```", "after"];
  const block = codeBlockAt(lines, 2);
  assertEqual(block.start, 2);
  assertEqual(block.end, 4);
  assertEqual(blockKinds(lines, 2), "tok-comment:/* one");
  assertEqual(blockKinds(lines, 3), "tok-comment:two */ | tok-type:Integer");
  // The fence lines and the code line keep their own look as well.
  assertEqual(tokenizeLine("```apex", null).tokens[0].cls, "md-fence");
  assertEqual(tokenizeLine("Integer n;", "code").tokens[0].cls, "md-code-block");
});

test("highlight editor: unknown languages, mermaid and an unclosed block", () => {
  assertEqual(codeBlockAt(["```mermaid", "graph TD", "```"], 1).tokens, null);
  assertEqual(codeBlockAt(["```", "public", "```"], 1).tokens, null);
  const open = codeBlockAt(["~~~PY", "def f(): pass"], 1);
  assertEqual(open.end, 2);
  assertEqual(blockKinds(["~~~PY", "def f(): pass"], 1), "tok-keyword:def | tok-keyword:pass");
});

test("highlight editor: tokens are cached by the block's text", () => {
  const lines = ["```js", "let a;", "```"];
  assertTrue(codeBlockAt(lines, 1).tokens === codeBlockAt([...lines], 1).tokens);
  const edited = codeBlockAt(["```js", "let ab;", "```"], 1).tokens;
  assertTrue(edited !== codeBlockAt(lines, 1).tokens);
});

test("highlight editor: a string holding a script tag is just a string", () => {
  assertEqual(blockKinds(["```js", "x = '<script>alert(1)</script>';", "```"], 1), "tok-string:'<script>alert(1)</script>'");
});

test("highlight editor: a fence of four or more backticks or tildes names its language", () => {
  assertEqual(blockKinds(["````apex", "String s = 'x';", "````"], 1), "tok-type:String | tok-string:'x'");
  assertEqual(blockKinds(["~~~~~py", "pass", "~~~~~"], 1), "tok-keyword:pass");
});

// The editor's rows on a 12-row screen from line `top`: each line's tok-* spans as "cls:text".
function editorTokens(source, top) {
  const vim = new Vim({ text: source });
  vim.resize(12, 40);
  vim.view.top = top;
  const view = new EditorView({ text: document.createElement("div"), status: document.createElement("div") });
  return view.lineNodes(vim, true).filter((node) => node.dataset.line).map((node) =>
    [...node.querySelectorAll("[class*='tok-']")].map((span) => `${[...span.classList].find((cls) => cls.startsWith("tok-"))}:${span.textContent}`).join(" "));
}

test("highlight editor: the editor draws tok spans for two blocks and from mid-block", () => {
  const source = "```apex\nInteger a;\n/* x\ny */\n```\ntext\n```py\ndef f(): pass\n```";
  assertEqual(editorTokens(source, 0).join(" / "),
    " / tok-type:Integer / tok-comment:/* x / tok-comment:y */ /  /  /  / tok-keyword:def tok-keyword:pass / ");
  // Starting inside the first block, its comment carries over from the line above the screen.
  assertEqual(editorTokens(source, 3).slice(0, 1).join(), "tok-comment:y */");
});

// Plain code in a coloured block draws in body text, keyed off pre[data-lang] (markdown.css) and
// md-code-lit (editor.css); a block with no highlighter keeps --text-code.
test("highlight body text: only a coloured block's pre carries data-lang", () => {
  assertTrue(md("```apex\nx\n```").startsWith("<pre data-lang="));
  assertTrue(!md("```cobol\nx\n```").includes("data-lang"));
  assertTrue(!md("```\nx\n```").includes("data-lang"));
});

test("highlight body text: the editor marks the lines of a coloured block only", () => {
  const vim = new Vim({ text: "```apex\nInteger a;\n\n```\n```cobol\nMOVE A\n```\nplain `x`" });
  vim.resize(12, 40);
  const view = new EditorView({ text: document.createElement("div"), status: document.createElement("div") });
  const marked = view.lineNodes(vim, true).filter((node) => node.dataset.line)
    .map((node) => (node.querySelector(".md-code-lit") ? "lit" : "-")).join(" ");
  assertEqual(marked, "- lit - - - - - -");
  // Its tokens still carry their own class on top of it.
  const row = view.lineNodes(vim, true)[1];
  assertTrue(row.querySelector(".md-code-lit.tok-type")?.textContent === "Integer");
});
