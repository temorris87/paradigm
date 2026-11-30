// The Templates area (spec 060): its dashboard's layout and rows, plan blocks on the chart,
// counts with blocks, loops, the apply message, and fillTemplate's shared cases (the server's
// paradigm/templates/fill.py is tested on the same ones).
import { DASHBOARD_LAYOUT, HUB_SECTIONS, dashboardFor } from "../../static/js/hubs/hub-sections.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { NAV_GROUPS } from "../../static/js/notes/hub-groups.js";
import { PAGE_VIEWS } from "../../static/js/notes/page-views.js";
import { LANDING_PAGES } from "../../static/js/pages/landing-model.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { templateRows } from "../../static/js/plan/plan-rows.js";
import { fillTemplate } from "../../static/js/templates/template-text.js";
import { appliedText, noteChoiceText, blockChoices, blockInUseRefusal, containsTemplate, templatesAreaRefusal, firstLine, noteTemplateUses, previewLines, templateCounts,
  templateOutline, textTemplatesIn, usageText } from "../../static/js/templates/templates-model.js";
import { TemplateLines } from "../../static/js/templates/template-lines.js";
import { assertEqual, assertTrue, test } from "./harness.js";
import { TemplatePage } from "../../static/js/plan/template-page.js";
// Loaded so a slip in them fails here: they need a page to run, not to load.
import "../../static/js/plan/plan-commands.js";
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

// Deployment (2 phases, 1 day each); Incident response (Triage 0, Fix 1–3, SLA met day 3, then
// the Deployment block at day 4), as acceptance check 3 builds them.
const DEPLOYMENT = { id: 10, title: "Deployment", area_id: 1, used_as_block: 1, items: [
  { id: 101, kind: "phase", title: "Deploy", start: 0, end: 0, phase_id: null, tasks: [] },
  { id: 102, kind: "phase", title: "Verify", start: 1, end: 1, phase_id: null, tasks: [{ id: 1, parent_id: null, title: "Smoke test" }] },
] };
const INCIDENT = { id: 11, title: "Incident response", area_id: 1, used_as_block: 0, items: [
  { id: 111, kind: "phase", title: "Triage", start: 0, end: 0, phase_id: null, tasks: [], note_template_id: 3, note_template_title: "Incident note" },
  { id: 112, kind: "phase", title: "Fix", start: 1, end: 3, phase_id: null, tasks: [] },
  { id: 113, kind: "milestone", title: "SLA met", start: 3, end: 3, phase_id: null, tasks: [] },
  { id: 114, kind: "block", title: "", start: 4, end: 5, phase_id: null, tasks: [], block_template_id: 10, block_title: "Deployment" },
] };
const TEMPLATES = [DEPLOYMENT, INCIDENT];

test("templates area: its dashboard has its own layout; other areas have no Plan templates section", () => {
  const area = tree().get(1);
  const lanes = dashboardFor(area, { templatesAreaId: 1 });
  assertEqual(lanes.act.map((each) => each.key).join(), "planTemplates");
  assertEqual(lanes.know.map((each) => each.key).join(), "textTemplates");
  assertEqual(lanes.foot, "The area can't be trashed while it holds templates.");
  const other = dashboardFor(tree().get(2), { templatesAreaId: 1 });
  assertTrue(![...other.wide, ...other.act, ...other.know].some((each) => /emplates/.test(each.key)), "no templates on another area");
  assertTrue(dashboardFor(area).wide.some((each) => each.key === "areaProjects"), "unknown area id: an area's own layout");
  assertEqual(DASHBOARD_LAYOUT.area.know.includes("templates"), false);
  const section = (key) => HUB_SECTIONS.find((each) => each.key === key);
  assertEqual(section("planTemplates").label, "Plan Templates");
  assertEqual(section("textTemplates").label, "Text Templates");
  assertEqual(section("planTemplates").add.label, "Plan Template");
  assertEqual(section("textTemplates").add.label, "Text Template");
});

test("templates area: Plan Templates rows say their outline, length, counts and use", () => {
  const plan = new Plan({ applied: [{ project_id: 5, template_id: 11, title: "Incident response", applied_at: T }] });
  const ctx = { tree: tree(), planTemplates: TEMPLATES, plan };
  const rows = HUB_SECTIONS.find((each) => each.key === "planTemplates").rows(ctx, tree().get(1));
  assertEqual(rows.map((row) => row.title).join(), "Deployment,Incident response", "by name");
  assertEqual(rows[1].template, 11, "Enter opens its page");
  assertEqual(rows[1].detail, "6 working days · 4 phases · 1 block · used by 1 project");
  assertEqual(rows[1].under.text, "Triage, Fix, then the Deployment block");
  assertEqual(rows[0].detail, "2 working days · 2 phases · 0 blocks · used as a block in 1");
  assertEqual(rows[0].under.text, "Deploy, Verify");
});

test("templates area: Text Templates rows: every template note, first lines in mono, plan items using it", () => {
  const ctx = { tree: tree(), planTemplates: TEMPLATES, templateLines: new Map([[3, "Incident {{title}} · Opened {{date}}"]]) };
  const rows = HUB_SECTIONS.find((each) => each.key === "textTemplates").rows(ctx, tree().get(1));
  assertEqual(rows.map((row) => `${row.id}:${row.title}`).join(), "3:Incident note,4:Kick-off");
  assertEqual(rows[0].under.text, "Incident {{title}} · Opened {{date}}");
  assertTrue(rows[0].under.mono);
  assertEqual(rows[0].detail, "used by 1 plan item");
  assertEqual(rows[1].detail, "");
  assertEqual(rows[0].template, undefined, "Enter opens the note (the note window), not a plan page");
  assertEqual(textTemplatesIn(tree()).map((note) => note.id).join(), "3,4", "under the area, not only at the top");
  assertEqual(noteTemplateUses(TEMPLATES, 3), 1);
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

test("plan blocks: length and counts include blocks; the outline; the use", () => {
  assertEqual(JSON.stringify(templateCounts(INCIDENT, TEMPLATES)), JSON.stringify({ days: 6, phases: 4, milestones: 1, tasks: 1, blocks: 1 }), "phases and tasks include the block's");
  assertEqual(templateCounts({ ...INCIDENT, days: 9, blocks: 2 }, TEMPLATES).days, 9, "the server's numbers win");
  assertEqual(templateOutline({ id: 12, items: [{ id: 1, kind: "block", start: 0, block_template_id: 10 }] }, TEMPLATES),
    "the Deployment block");
  assertEqual(usageText(DEPLOYMENT, new Plan()), "used as a block in 1");
  assertEqual(usageText(INCIDENT, new Plan()), "used by 0 projects");
});

test("plan blocks: the chart draws a dashed block with its template's phases under it, read-only", () => {
  const rows = templateRows(INCIDENT, TEMPLATES);
  assertEqual(rows.map((row) => `${row.kind}:${row.label}:${row.start}-${row.end}`).join(" | "),
    "phase:Triage:0-0 | phase:Fix:1-3 | block:Deployment:4-5 | inner:Deploy:4-4 | inner:Verify:5-5 | milestone:Milestones:NaN-NaN");
  const block = rows[2];
  assertEqual(block.badge, "Block");
  assertTrue(block.draggable && !block.readOnly, "the block itself moves");
  assertTrue(rows[3].readOnly && !rows[3].draggable && rows[3].id === null, "its phases are read-only");
  assertEqual(rows[0].note, "📄 Incident note", "a phase's note from template on the chart");
  assertEqual(new Set(rows.map((row) => row.key)).size, rows.length, "keys are unique");
  // A loop the server would refuse still draws (and stops).
  const loop = [{ id: 20, title: "A", items: [{ id: 1, kind: "block", start: 0, block_template_id: 21 }] },
    { id: 21, title: "B", items: [{ id: 2, kind: "block", start: 1, block_template_id: 20 }] }];
  assertTrue(templateRows(loop[0], loop).length < 10);
});

test("plan blocks: + Block offers neither itself nor one that holds it", () => {
  assertTrue(containsTemplate(TEMPLATES, 11, 10), "Incident response holds Deployment");
  assertTrue(!containsTemplate(TEMPLATES, 10, 11));
  assertEqual(blockChoices(TEMPLATES, 10).map((each) => each.title).join(), "", "Deployment: Incident response holds it");
  assertEqual(blockChoices(TEMPLATES, 11).map((each) => each.title).join(), "Deployment");
  const nested = [...TEMPLATES, { id: 12, title: "Major incident", items: [{ id: 1, kind: "block", start: 0, block_template_id: 11 }] }];
  assertEqual(blockChoices(nested, 10).map((each) => each.title).join(), "", "nor one holding it deeper");
});

test("apply: the message counts what was made and the notes filled", () => {
  assertEqual(appliedText({ phases: 3, milestones: 2, tasks: 11, notes: [41, 42] }), "Applied: 3 phases, 2 milestones, 11 tasks, 2 notes filled");
  assertEqual(appliedText({ phases: 1, milestones: 0, tasks: 1, notes: [] }), "Applied: 1 phase, 0 milestones, 1 task");
});

test("note from template: the message names the item bare, the template in quotes", () => {
  assertEqual(noteChoiceText("Triage", "Incident note"), 'Triage\'s note will come from "Incident note"');
  assertEqual(noteChoiceText("Triage", null), '"Triage" brings no note');
});

// The same cases as the server's twin (paradigm/templates/fill.py): body, values, the text and
// the tasks it makes.
const FILL_CASES = [
  {
    name: "acceptance 4: a phase note",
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

test("plan template page: Cancel on Apply to a project… puts the focus back on Apply", async () => {
  const section = document.createElement("section");
  document.body.append(section);
  const notes = [...NOTES, { id: 6, parent_id: null, title: "Pilot", kind: "project", updated_at: T, version: 1 }];
  const app = { tree: new NoteTree(notes), plan: new Plan(), today: () => new Date(2026, 10, 25), fail: (error) => { throw error; } };
  try {
    const page = new TemplatePage(section, { app: () => app, onLeave() {} });
    page.show({ planTemplates: TEMPLATES, templateId: 11, tree: app.tree, plan: app.plan });
    const apply = section.querySelector('[data-focus-key="apply"]');
    // A click that leaves the focus where it was (Safari's, a mouse): returnFocus brings it there.
    page.focus();
    apply.click();
    const dialog = document.querySelector("dialog.dialog");
    assertTrue(dialog, "the dialog opened");
    [...dialog.querySelectorAll("button")].find((each) => each.textContent.startsWith("Cancel")).click();
    await Promise.resolve();
    assertEqual(document.activeElement, section.querySelector('[data-focus-key="apply"]'));
  } finally {
    document.querySelectorAll("dialog.dialog").forEach((node) => node.remove());
    section.remove();
  }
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

test("refusals asked first: the Templates area while it holds templates, a template used as a block", () => {
  assertEqual(templatesAreaRefusal(tree(), [], 1, 1), "Templates live here: move or delete them first", "text templates in it");
  assertEqual(templatesAreaRefusal(new NoteTree(NOTES.filter((note) => note.parent_id !== 1)), [DEPLOYMENT], 1, 1),
    "Templates live here: move or delete them first", "a plan template in it");
  assertEqual(templatesAreaRefusal(new NoteTree(NOTES.filter((note) => note.parent_id !== 1)), [], 1, 1), "", "empty");
  assertEqual(templatesAreaRefusal(tree(), [], 1, 2), "", "another area");
  assertEqual(templatesAreaRefusal(tree(), [], null, 1), "", "no Templates area known");
  assertEqual(blockInUseRefusal(TEMPLATES, 10), "Used as a block in Incident response");
  assertEqual(blockInUseRefusal(TEMPLATES, 11), "");
});

// A page whose saves draw it again, as the app does: refreshTree shows it anew, and a second
// redraw comes after (the change broadcast's), each one replacing every control.
function redrawingPage(section) {
  const notes = [...NOTES, { id: 6, parent_id: null, title: "Pilot", kind: "project", updated_at: T, version: 1 }];
  const ctx = () => ({ planTemplates: TEMPLATES, templateId: 11, tree: app.tree, plan: app.plan });
  const app = {
    tree: new NoteTree(notes), plan: new Plan(), today: () => new Date(2026, 10, 25), said: [],
    fail: (error) => { throw error; }, say(text) { this.said.push(text); },
    changes: { send() {} },
    planTemplatesApi: { updateItem: async () => ({}), apply: async () => ({ phases: 1, milestones: 0, tasks: 0, notes: 0 }) },
    refreshTree: async () => {
      page.show(ctx());
      setTimeout(() => page.show(ctx()), 0);
    },
  };
  const page = new TemplatePage(section, { app: () => app, onLeave() {} });
  page.show(ctx());
  return page;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

test("plan template page: after a Note from template pick redraws the page, the focus is on that select again", async () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    redrawingPage(section);
    const select = section.querySelector('[data-focus-key="note-template-112"]');
    assertTrue(select, "the Fix phase's select carries its focus key");
    select.focus();
    select.value = "4";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    assertTrue(!select.isConnected, "the page was drawn again");
    assertEqual(document.activeElement, section.querySelector('[data-focus-key="note-template-112"]'));
  } finally {
    section.remove();
  }
});

test("plan template page: Enter (submit) on Apply to a project… puts the focus back on Apply after the redraws", async () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    redrawingPage(section);
    const apply = section.querySelector('[data-focus-key="apply"]');
    apply.focus();
    apply.click();
    const dialog = document.querySelector("dialog.dialog");
    assertTrue(dialog, "the dialog opened");
    dialog.querySelector("form").requestSubmit();
    await settle();
    assertTrue(!document.querySelector("dialog.dialog"), "the dialog closed");
    assertTrue(!apply.isConnected, "the head was drawn again");
    assertEqual(document.activeElement, section.querySelector('[data-focus-key="apply"]'));
  } finally {
    document.querySelectorAll("dialog.dialog").forEach((node) => node.remove());
    section.remove();
  }
});
