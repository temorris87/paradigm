// The shared line icons (ui/icons.js, spec 074): every one in the top bar's style, drawn as an
// element sized and hidden from screen readers.
import { ICONS, icon } from "../../static/js/ui/icons.js";
import { assertEqual, assertTrue, test } from "./harness.js";

test("icons: the six named icons, each a whole svg in the top bar's style", () => {
  assertEqual(Object.keys(ICONS).join(), "late,follow,week,later,undated,question");
  for (const [name, text] of Object.entries(ICONS)) {
    assertTrue(text.startsWith("<svg") && text.endsWith("</svg>"), name);
    for (const part of ['viewBox="0 0 24 24"', 'fill="none"', 'stroke="currentColor"', 'stroke-width="2"',
      'stroke-linecap="round"', 'stroke-linejoin="round"']) assertTrue(text.includes(part), `${name}: ${part}`);
  }
  assertTrue(ICONS.undated.includes('<line x1="9" y1="15" x2="15" y2="15"/>'), "No Due Date: the calendar with a dash");
  assertTrue(ICONS.undated.includes(ICONS.week.slice(ICONS.week.indexOf(">") + 1, -"</svg>".length)), "on the week's calendar");
});

test("icons: icon() gives a sized, hidden svg element; an unknown name gives null", () => {
  const node = icon("follow");
  assertEqual(node.namespaceURI, "http://www.w3.org/2000/svg");
  assertEqual(node.tagName, "svg");
  assertEqual(`${node.getAttribute("class")} ${node.getAttribute("width")} ${node.getAttribute("height")}`, "icon icon--follow 16 16");
  assertEqual(`${node.getAttribute("aria-hidden")} ${node.getAttribute("focusable")}`, "true false");
  assertEqual(node.querySelectorAll("polyline, path").length, 2);
  assertEqual(icon("late", { size: 20 }).getAttribute("width"), "20");
  assertTrue(icon("late") !== icon("late"), "a new element each time");
  assertEqual(icon("nonsense"), null);
  assertEqual(icon("toString"), null, "only its own names");
});
