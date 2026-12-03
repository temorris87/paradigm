// The Templates area (spec 060): its dashboard's layout and rows, the refusal to trash it while it
// holds text templates, and fillTemplate's shared cases (the server's paradigm/templates/fill.py is
// tested on the same ones). Plan templates went in spec 086.
import { DASHBOARD_LAYOUT, HUB_SECTIONS, dashboardFor } from "../../static/js/hubs/hub-sections.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { NAV_GROUPS } from "../../static/js/notes/hub-groups.js";
import { PAGE_VIEWS } from "../../static/js/notes/page-views.js";
import { LANDING_PAGES } from "../../static/js/pages/landing-model.js";
import { fillTemplate } from "../../static/js/templates/template-text.js";
import { templatesAreaRefusal, firstLine, previewLines, textTemplatesIn } from "../../static/js/templates/templates-model.js";
import { TemplateLines } from "../../static/js/templates/template-lines.js";
import { assertEqual, assertTrue, test } from "./harness.js";
// Loaded so a slip in it fails here: it needs a page to run, not to load.
import "../../static/js/hubs/dash-head.js";

const T = "2026-11-21T12:00:00.000Z";
const NOTES = [
  { id: 1, parent_id: null, title: "Templates", kind: "area", updated_at: T, version: 1 },
  { id: 2, parent_id: null, title: "Grid ops", kind: "area", updated_at: T, version: 1 },
  { id: 3, parent_id: 1, title: "Incident note", kind: "template", updated_at: T, version: 1 },
  { id: 4, parent_id: 1, title: "Kick-off", kind: "template", updated_at: T, version: 2 },
  { id: 5, parent_id: null, title: "Pilot", kind: "project", area_id: 2, status: "active", updated_at: T, version: 1 },
];
const tree = () => new NoteTree(NOTES);
const section = (key) => HUB_SECTIONS.find((each) => each.key === key);

test("templates area: its dashboard lists text templates only; other areas have no templates section", () => {
  const area = tree().get(1);
  const lanes = dashboardFor(area, { templatesAreaId: 1 });
  assertEqual(lanes.act.map((each) => each.key).join(), "textTemplates");
  assertEqual(lanes.know.length + lanes.wide.length, 0, "nothing beside it: no Plan Templates lane");
  assertEqual(lanes.foot, "The area can't be trashed while it holds text templates.");
  const other = dashboardFor(tree().get(2), { templatesAreaId: 1 });
  assertTrue(![...other.wide, ...other.act, ...other.know].some((each) => /emplates/.test(each.key)), "no templates on another area");
  assertTrue(dashboardFor(area).wide.some((each) => each.key === "projects"), "unknown area id: an area's own layout");
  assertEqual(DASHBOARD_LAYOUT.area.know.includes("templates"), false);
  assertEqual(section("planTemplates"), undefined, "no Plan Templates section (spec 086)");
  assertEqual(section("textTemplates").label, "Text Templates");
  assertEqual(section("textTemplates").add.label, "Text Template");
});

test("templates area: Text Templates rows: every template note, first lines in mono, no plan item count", () => {
  const ctx = { tree: tree(), templateLines: new Map([[3, "Incident {{title}} · Opened {{date}}"]]) };
  const rows = section("textTemplates").rows(ctx, tree().get(1));
  assertEqual(rows.map((row) => `${row.id}:${row.title}`).join(), "3:Incident note,4:Kick-off");
  assertEqual(rows[0].under.text, "Incident {{title}} · Opened {{date}}");
  assertTrue(rows[0].under.mono);
  assertEqual(rows.map((row) => row.detail).join("|"), "|", "no \"used by n plan items\"");
  assertEqual(rows[0].template, undefined, "Enter opens the note (the note window), not a plan page");
  assertEqual(textTemplatesIn(tree()).map((note) => note.id).join(), "3,4", "under the area, not only at the top");
});

test("templates: first lines, the Templates page and group gone", () => {
  assertEqual(firstLine("\n\n# {{title}} notes\n\n- [ ] agenda"), "{{title}} notes");
  assertEqual(firstLine("   \n- [ ] Book the room"), "Book the room");
  assertEqual(firstLine(""), "");
  assertEqual(previewLines("## Incident {{title}}\nOpened {{date}}\n\n- [ ] Page"), "Incident {{title}} · Opened {{date}}");
  assertTrue(!PAGE_VIEWS.some((view) => view.key === "templates"), "no &templates page");
  assertTrue(!LANDING_PAGES.some((page) => page.key === "templates"));
  assertTrue(!NAV_GROUPS.some((group) => group.key === "templates"), "no Templates group in the tree");
});

// The same cases as the server's twin (paradigm/templates/fill.py): body, values, the text and
// the tasks it makes.
const FILL_CASES = [
  {
    name: "acceptance 4: a note from a template",
    body: "## Incident {{title}}\nOpened {{date}}\n\n- [ ] Page the on-call\n- [ ] Open the bridge\n",
    values: { date: "2026-11-30", time: "09:00", title: "Triage" },
    text: "## Incident Triage\nOpened 2026-11-30",
    tasks: [{ title: "Page the on-call", done: false, parent: null }, { title: "Open the bridge", done: false, parent: null }],
  },
  {
    name: "time, cursor, subtasks one level deep",
    body: "At {{time}} {{cursor}}\n- [ ] Photos\n  - [ ] Wide shots\n    - [x] Deeper\n- [ ] Report",
    values: { date: "2026-12-07", time: "14:30", title: "Verify" },
    text: "At 14:30 ",
    tasks: [{ title: "Photos", done: false, parent: null }, { title: "Wide shots", done: false, parent: 0 },
      { title: "Deeper", done: true, parent: 0 }, { title: "Report", done: false, parent: null }],
  },
  {
    name: "no placeholders, Windows line ends",
    body: "Plain\r\nText\r\n",
    values: { date: "2026-12-01", time: "08:00", title: "Fix" },
    text: "Plain\nText",
    tasks: [],
  },
];

test("fillTemplate: the shared cases (the server's fill.py is its twin)", () => {
  for (const { name, body, values, text, tasks } of FILL_CASES) {
    const filled = fillTemplate(body, values);
    assertEqual(filled.text, text, name);
    assertEqual(JSON.stringify(filled.tasks), JSON.stringify(tasks), name);
  }
  // {{date}} goes in as given: ISO, as the note window's commands and the server write it.
  assertEqual(fillTemplate("Opened {{date}}", { date: "2026-11-24" }).text, "Opened 2026-11-24");
});

test("template lines: each template's text read once per version, then drawn again", async () => {
  const asked = [];
  let loaded = 0;
  const lines = new TemplateLines({ get: async (id) => { asked.push(id); return { body: `# Body ${id}\nmore` }; }, onLoaded: () => { loaded += 1; } });
  lines.load(tree());
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEqual(asked.join(), "3,4");
  assertEqual(loaded, 1);
  assertEqual(lines.load(tree()).get(3), "Body 3 · more");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEqual(asked.join(), "3,4", "not asked again");
});

test("refusals asked first: the Templates area while it holds text templates", () => {
  assertEqual(templatesAreaRefusal(tree(), 1, 1), "Templates live here: move or delete them first", "text templates in it");
  assertEqual(templatesAreaRefusal(new NoteTree(NOTES.filter((note) => note.parent_id !== 1)), 1, 1), "", "empty");
  assertEqual(templatesAreaRefusal(tree(), 1, 2), "", "another area");
  assertEqual(templatesAreaRefusal(tree(), null, 1), "", "no Templates area known");
});

test("templates area: no plan template page or Plan Template head button (spec 086)", async () => {
  assertTrue(!PAGE_VIEWS.some((view) => view.key === "template" || view.key === "plan"), "no &template or &plan page");
  const source = await (await fetch("../../static/js/hubs/dash-head.js")).text();
  assertTrue(source.includes("Area · every text template lives here"), "the head line");
  assertTrue(!source.includes("Plan Template"), "no + Plan Template");
});
