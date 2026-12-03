// The shared line icons (ui/icons.js, spec 074): every one in the top bar's style, drawn as an
// element sized and hidden from screen readers.
import { ICONS, icon } from "../../static/js/ui/icons.js";
import { assertEqual, assertTrue, test } from "./harness.js";

test("icons: the named icons, each a whole svg in the top bar's style", () => {
  assertEqual(Object.keys(ICONS).join(), "late,follow,week,later,undated,question,meeting,decision,people,notes,files,projects,portfolio,status,all,backlinks");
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

test("icons: the tabbed cards' icons (spec 078) draw as elements", () => {
  for (const name of ["meeting", "decision", "people", "notes", "files", "projects", "portfolio", "status"]) {
    const node = icon(name);
    assertEqual(node.getAttribute("class"), `icon icon--${name}`, name);
    assertTrue(node.querySelectorAll("path, line, circle, polyline").length > 0, `${name} has shapes`);
  }
  assertTrue(ICONS.status.includes("<polyline"), "Status: a pulse line");
  assertTrue(ICONS.decision.includes('<line x1="12" y1="3" x2="12" y2="21"/>'), "Decisions: a signpost");
});
