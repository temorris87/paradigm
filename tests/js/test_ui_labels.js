// Labels are Title Case (spec 071): the label tables, checked word by word. Sentences, tooltips,
// status chips and dropdown values stay sentence case and are not in these tables.
import { NOTE_COMMANDS } from "../../static/js/notes/commands.js";
import { HUB_SECTIONS } from "../../static/js/hubs/hub-sections.js";
import { noteMenuItems } from "../../static/js/notes/note-menu.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { SETTINGS_SECTIONS } from "../../static/js/settings/settings-model.js";
import { TASK_GROUPS } from "../../static/js/tasks/task-groups.js";
import { DIAGRAM_TYPES, diagramGroups } from "../../static/js/diagrams/mermaid-types.js";
import { HUB_GROUPS, addLabel } from "../../static/js/notes/hub-groups.js";
import { People } from "../../static/js/people/people-model.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { storyDialog } from "../../static/js/plan/story-dialog.js";
import { assertEqual, assertTrue, test } from "./harness.js";

// The words kept lowercase inside a label (never first or last).
const SMALL = new Set(["a", "an", "the", "and", "or", "but", "nor", "of", "in", "on", "to", "for", "by", "at", "with",
  "from", "into", "as"]);
// Words that are cased as they are ("1:1", "OneDrive", ".msg"), or are no words at all.
const AS_IS = /^(?:1:1|OneDrive|\.msg|↗|…|·|\/|›|‹|\+|—|&)$/;

/** The words of a label that break Title Case: [] when it is fine. A bracketed note after a
 * label stays lowercase ("Due Date (leave it empty for none)"), and ${…} parts are skipped. */
export function titleCaseProblems(label) {
  const bare = label.replace(/\$\{[^}]*\}/g, "").replace(/\([^)]*\)/g, "").trim();
  const words = bare.split(/\s+/).filter((word) => /[A-Za-z]/.test(word) && !AS_IS.test(word));
  return words.filter((word, index) => {
    const core = word.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "");
    if (!core) return false;
    const small = SMALL.has(core.toLowerCase());
    const edge = index === 0 || index === words.length - 1;
    if (small && !edge) return core !== core.toLowerCase();
    // Each part of a hyphenated word is capitalised ("On-Call").
    return core.split("-").some((part) => /^[a-z]/.test(part));
  });
}

function checkAll(where, labels) {
  const bad = labels.filter(Boolean).filter((label) => titleCaseProblems(label).length);
  assertEqual(bad.join(" | "), "", `${where}: not Title Case`);
}

test("ui labels: the Title Case rule itself", () => {
  assertEqual(titleCaseProblems("Agreed in This Meeting").join(), "");
  assertEqual(titleCaseProblems("Agreed in this meeting").join(), "this,meeting");
  assertEqual(titleCaseProblems("Make It").join(), "", "a small word last is capitalised: It is not small anyway");
  assertEqual(titleCaseProblems("File As").join(), "");
  assertEqual(titleCaseProblems("File as").join(), "as", "last");
  assertEqual(titleCaseProblems("Go In the Box").join(), "In", "a small word inside stays lowercase");
  assertEqual(titleCaseProblems("Due Date (leave it empty for none)").join(), "", "the bracketed note is free");
  assertEqual(titleCaseProblems("Attach an Email (.msg)…").join(), "");
  assertEqual(titleCaseProblems("To Raise Next 1:1").join(), "");
  assertEqual(titleCaseProblems("Paste the On-Call Sheet").join(), "");
  assertEqual(titleCaseProblems("Paste the On-call Sheet").join(), "On-call");
  assertEqual(titleCaseProblems("Open in Note Window ↗").join(), "");
  assertEqual(titleCaseProblems("I Owe ${firstName(person)}").join(), "");
});

test("ui labels: the palette's and the \\ menu's commands are Title Case", () => {
  checkAll("commands.js", NOTE_COMMANDS.map((command) => command.label));
  checkAll("the \\ menu", NOTE_COMMANDS.map((command) => command.menu?.words));
  assertTrue(NOTE_COMMANDS.some((command) => command.label === "Move to Trash"), "Move to Trash");
  assertTrue(NOTE_COMMANDS.some((command) => command.label === "File as a Project"), "File as a Project: the cased asLabel");
});

test("ui labels: the dashboards' section headings, add buttons and tools are Title Case", () => {
  const person = { id: 9, title: "Ada Lovelace", kind: "person" };
  const project = { id: 1, title: "Acme", kind: "project", archived_at: null };
  const labels = HUB_SECTIONS.flatMap((section) => {
    const label = typeof section.label === "function" ? [section.label(person), section.label(project)] : [section.label];
    const tools = section.tools ? section.tools(project).map((tool) => tool.label) : [];
    return [...label, section.add?.label, ...tools];
  });
  checkAll("hub-sections.js", labels);
  assertTrue(labels.includes("I Owe Ada"), "I Owe {first}");
  assertTrue(labels.includes("They Owe Me"));
  const phases = HUB_SECTIONS.find((section) => section.key === "phases");
  assertEqual(phases.tools(project).map((tool) => tool.label).join(), "Apply Plan Template…,Gantt", "no key in the Gantt label");
  assertTrue(phases.tools(project).every((tool) => !("key" in tool)), "the tools carry no key cap");
});

test("ui labels: the note menu's items are Title Case, and Log Status… has no S", () => {
  const tree = new NoteTree([
    { id: 1, parent_id: null, title: "Acme", kind: "project", status: "active" },
    { id: 2, parent_id: 1, title: "Budget" },
    { id: 3, parent_id: null, title: "Ops", kind: "area" },
    { id: 4, parent_id: null, title: "Jane Doe", kind: "person" },
    { id: 5, parent_id: null, title: "Loose" },
    { id: 6, parent_id: null, title: "Guides", kind: "resource" },
  ]);
  const items = [1, 2, 3, 4, 5, 6].flatMap((id) => [...noteMenuItems(tree, id, { window: "note" }), ...noteMenuItems(tree, id, { window: "main" })]);
  checkAll("note-menu.js", items.filter((item) => item.key).map((item) => item.label));
  assertTrue(items.some((item) => item.group === "File As"), "the filing group's head: File As");
  const log = noteMenuItems(tree, 1).find((item) => item.key === "logStatus");
  assertEqual(`${log.label}|${log.hint ?? ""}`, "Log Status…|", "no S hint inside the label");
});

test("ui labels: Settings, the task groups, the PARA groups' New and the Mermaid picker are Title Case", () => {
  checkAll("settings-model.js", SETTINGS_SECTIONS.map((section) => section.label));
  checkAll("task-groups.js", TASK_GROUPS.map((group) => group.label));
  checkAll("hub-groups.js", HUB_GROUPS.map((group) => addLabel(group)));
  checkAll("mermaid-types.js", DIAGRAM_TYPES.map((type) => type.name));
  checkAll("the Mermaid picker's groups", diagramGroups("").map((group) => group.label));
});

test("ui labels: the landing pages' column headers are Title Case", async () => {
  const source = await (await fetch("../../static/js/pages/landing-page.js")).text();
  const columns = [...source.matchAll(/columns: \[([^\]]*)\]/g)].flatMap((match) => [...match[1].matchAll(/"([^"]*)"/g)].map((each) => each[1]));
  assertTrue(columns.includes("Next Due") && columns.includes("Archived On"), "the columns were found");
  checkAll("landing-page.js", columns);
});

test("ui labels: the Gantt's story dialogs and head buttons are Title Case (spec 076)", () => {
  checkAll("plan page and story dialogs", ["Add Story", "Plan Settings", "Edit Story", "Waits For", "Story", "Acceptance Criteria",
    "Add Step", "Steps"]);
});

test("ui labels: the plan page's head has no Roles button; the Team dialogs' labels are Title Case (spec 080)", async () => {
  const source = await (await fetch("../../static/js/plan/plan-page.js")).text();
  const tools = [...source.matchAll(/tool\("([^"]*)"/g)].map((match) => match[1]);
  assertTrue(tools.includes("Add Story") && tools.includes("Plan Settings"), "the head's tools were found");
  assertTrue(!tools.includes("Roles"), "no Roles button: a role is made in Who and changed in Team role");
  checkAll("plan page tools", tools);
  checkAll("team dialogs", ["Capacity on This Project", "Fill With", "Name", "Remove from Team", "Remove Role", "Team"]);
});

test("ui labels: Edit Story's title, field labels and buttons are Title Case (spec 083)", async () => {
  const tree = new NoteTree([{ id: 2, parent_id: null, title: "Acme returns", kind: "project", status: "active", updated_at: "" },
    { id: 3, parent_id: 2, title: "Build", kind: "phase", updated_at: "" }]);
  const plan = new Plan({ phases: [{ id: 3, start: "2026-11-23", end: "2026-12-18", baseline_start: "2026-11-23", baseline_end: "2026-12-18" }],
    stories: [{ id: 1, project_id: 2, phase_id: 3, code: "US1", title: "Start a return", story_text: "", criteria: "", position: 1, waits_for: [] },
      { id: 2, project_id: 2, phase_id: 3, code: "US2", title: "Choose items", story_text: "", criteria: "", position: 2, waits_for: [1] }] });
  const app = { tree, plan, people: new People([]), today: () => new Date(2026, 10, 23), planApi: {}, changes: { send() {} },
    refreshTree: async () => {}, say() {}, focusNote() {} };
  const open = storyDialog(app, tree.get(2), { story: plan.story(2) });
  await Promise.resolve();
  const dialog = [...document.querySelectorAll("dialog")].at(-1);
  try {
    const labels = [...dialog.querySelectorAll(".dialog__title, .dialog__label, .dialog__button, .chip-picker__add")]
      .map((node) => node.textContent);
    assertEqual(labels.join(), "Edit Story · US2,ID,Title,Phase,Story,Acceptance Criteria,Steps,Waits For,Add…,Delete Story,Cancel,Save");
    checkAll("Edit Story", labels);
  } finally {
    dialog.querySelector(".dialog__button:not(.dialog__button--ok):not(.dialog__button--extra)").click();
    await open;
  }
});

test("ui labels: Paste Stories' buttons, titles and headings are Title Case (spec 082)", () => {
  checkAll("paste dialogs", ["Paste Stories", "Copy AI Prompt…", "Copy Prompt", "Preview…", "Apply", "Add 8 Stories", "Add 1 Story",
    "Paste Stories into Acme", "AI Prompt for Acme", "Paste into Acme · Preview", "New", "Changed",
    "Not in the Paste (kept)", "Not in the Paste (removed)"]);
});
