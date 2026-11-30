// The key-hint bar (static/js/ui/key-hints.js), each view's table (layout/view-keys.js) and
// the ? list (ui/keys-dialog.js).
import { CALENDAR_KEYS } from "../../static/js/calendar/calendar-keys.js";
import { NORMAL_KEYS, VISUAL_KEYS } from "../../static/js/editor/keys.js";
import { CAPTURE_SHEET_KEYS } from "../../static/js/notes/capture-sheet-keys.js";
import { FOLDER_BROWSER_KEYS } from "../../static/js/files/folder-browser-keys.js";
import { GANTT_KEYS } from "../../static/js/gantt/gantt-keys.js";
import { HISTORY_KEYS } from "../../static/js/history/history-keys.js";
import { HUB_KEYS } from "../../static/js/hubs/hub-keys.js";
import { MAIN_KEYS, installMainKeys, mainAction } from "../../static/js/layout/main-keys.js";
import { noteHints, shadowedMainActions, viewHints, viewKeyGroups, viewTable } from "../../static/js/layout/view-keys.js";
import { ONCALL_KEYS } from "../../static/js/oncall/oncall-keys.js";
import { PAGE_KEYS, pageKeysFor } from "../../static/js/pages/page-keys.js";
import { FOLDER_KEYS } from "../../static/js/resources/folder-keys.js";
import { SETTINGS_KEYS } from "../../static/js/settings/settings-keys.js";
import { TASK_PAGE_KEYS } from "../../static/js/tasks/task-page-keys.js";
import { TIME_KEYS } from "../../static/js/timesheet/time-keys.js";
import { TODAY_KEYS } from "../../static/js/today/today-keys.js";
import { TRIAGE_KEYS } from "../../static/js/triage/triage-keys.js";
import { UI_KEYS } from "../../static/js/ui/ui-keys.js";
import { capKeys, drawKeyHints, hintsOf, keyGroups, keyName } from "../../static/js/ui/key-hints.js";
import { openKeysDialog } from "../../static/js/ui/keys-dialog.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const TABLES = { MAIN_KEYS, TODAY_KEYS, HUB_KEYS, HISTORY_KEYS, CALENDAR_KEYS, TIME_KEYS, ONCALL_KEYS, PAGE_KEYS, TASK_PAGE_KEYS, GANTT_KEYS,
  FOLDER_KEYS, UI_KEYS, TRIAGE_KEYS, FOLDER_BROWSER_KEYS, CAPTURE_SHEET_KEYS, SETTINGS_KEYS };
const VIEWS = [null, "home", "people", "meetings", "trash", "template", "folder", "task", "plan", "live", "history", "settings",
  "inbox", "projects", "areas", "resources", "archive"];
const WEEK_TABS = ["plan", "timesheet", "oncall"];
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test("key hints: keys written as on a keyboard; a label's keys read back", () => {
  assertEqual([" ", "gt", "Escape", "ArrowDown", "S-Enter", "C-n", "a", "?"].map(keyName).join(), "Space,g t,Esc,↓,Shift-Enter,Ctrl-n,a,?");
  assertEqual(capKeys({ keys: ["j", "ArrowDown"], label: "j k" }).join(), "j,k");
  assertEqual(capKeys({ keys: ["ArrowDown"], label: "↑↓" }).join(), "ArrowUp,ArrowDown");
  assertEqual(capKeys({ keys: ["S-Enter"], label: "Shift-Enter" }).join(), "S-Enter");
  assertEqual(capKeys({ keys: ["[", "h"], label: "[ ]" }).join(), "[,]");
  assertEqual(capKeys({ keys: ["gt"] }).join(), "gt");
});

test("key hints: every hint: key is bound in its own table (and scope)", () => {
  for (const [name, table] of Object.entries(TABLES)) {
    for (const entry of table.filter((each) => each.hint)) {
      const bound = new Set(table.filter((each) => each.scope === entry.scope).flatMap((each) => each.keys));
      for (const key of capKeys(entry)) assertTrue(bound.has(key), `${name}: ${entry.action}'s cap names ${JSON.stringify(key)}, which it doesn't bind`);
      assertTrue(entry.help, `${name}: ${entry.action} has its help`);
    }
  }
});

test("key hints: a project's bar (projectHint:) names keys HUB_KEYS binds; 1-5 reads back as each digit", () => {
  const bound = new Set(HUB_KEYS.flatMap((entry) => entry.keys));
  for (const entry of HUB_KEYS.filter((each) => each.projectHint)) {
    for (const key of capKeys(entry)) assertTrue(bound.has(key), `${entry.action}: ${key}`);
  }
  assertEqual(capKeys({ keys: ["1"], label: "1-5" }).join(), "1,2,3,4,5");
  assertEqual(hintsOf(HUB_KEYS, { field: "projectHint" }).length, 8);
});

test("view keys: n and g h are a project's only: another dashboard's bar and ? list leave them out", () => {
  const helps = (options) => viewKeyGroups(null, "plan", options).flatMap((group) => group.rows.map((row) => row.keys.join()));
  assertTrue(!helps({ logStatus: true }).includes("n"), "an area: no n");
  assertTrue(!helps({}).includes("n"), "a person: no n");
  assertTrue(helps({ logStatus: true, project: true }).includes("n"));
  assertTrue(helps({ logStatus: true, project: true }).includes("g h"));
  assertEqual(viewTable("history").name, "History");
});

test("view keys: a project's ? list names each key once; g h is HUB_KEYS' and still works", () => {
  const keys = viewKeyGroups(null, "plan", { logStatus: true, project: true }).flatMap((group) => group.rows.flatMap((row) => row.keys));
  const twice = keys.filter((key, i) => keys.indexOf(key) !== i);
  assertEqual(twice.join(), "", "no key twice");
  const gh = viewKeyGroups(null, "plan", { logStatus: true, project: true })
    .flatMap((group) => group.rows.map((row) => ({ group: group.name, ...row }))).filter((row) => row.keys.join() === "g h");
  assertEqual(gh.length, 1);
  assertEqual(gh[0].help, HUB_KEYS.find((entry) => entry.action === "projectHistory").help, "the HUB_KEYS entry");
  // The key itself is the main window's still: it reads g h wherever the focus is.
  assertEqual(mainAction({ key: "g", target: document.body }), "pending");
  assertEqual(mainAction({ key: "h", target: document.body }), "history");
});

test("key hints: a bar from a table: a cap and its words per hint, in table order", () => {
  assertEqual(hintsOf(TODAY_KEYS).map(({ cap, words }) => `${cap}=${words}`).join(),
    "j k=move,h l=columns,Space=done,s=schedule into next free slot,d=delegate,z=snooze to tomorrow,o=open");
  assertEqual(hintsOf(PAGE_KEYS, { scope: "list" }).map(({ cap }) => cap).join(), "j k,Enter,/,o,n,F,r,a");
  assertEqual(hintsOf(TIME_KEYS).map(({ cap }) => cap).join(), "[ ],t");
  const bar = document.createElement("footer");
  drawKeyHints(bar, hintsOf(TIME_KEYS));
  assertEqual([...bar.querySelectorAll(".key-hints__hint")].map((hint) => `${hint.querySelector(".key").textContent}|${hint.querySelector(".key-hints__label").textContent}`).join(),
    "[ ]|week,t|this week");
  const first = bar.firstChild;
  drawKeyHints(bar, hintsOf(TIME_KEYS));
  assertTrue(bar.firstChild === first, "the same hints leave the bar alone");
  drawKeyHints(bar, []);
  assertEqual(bar.children.length, 0);
});

test("view keys: every main-window view's bar ends with f follow and ? all keys; Live shows the window's keys", () => {
  const caps = (view, tab) => viewHints(view, tab).map(({ cap }) => cap).join();
  for (const view of VIEWS) assertTrue(caps(view).endsWith("f,?"), String(view));
  for (const tab of WEEK_TABS) assertTrue(caps("week", tab).endsWith("f,?"), tab);
  assertEqual(viewHints("live").map(({ cap, words }) => `${cap} ${words}`).join(), "g t Today,g w Week,: command,H L back / forward,f follow,? all keys");
  const projectCaps = viewHints(null, "plan", { logStatus: true }).map(({ cap }) => cap).join();
  assertEqual(projectCaps, "j k,h l,Enter,z,a,Space,S,e,f,?", "an area's dashboard: the sections' keys");
  assertEqual(viewHints(null, "plan", { logStatus: true, project: true }).map(({ cap, words }) => `${cap} ${words}`).join(),
    "j k move,h l columns,Space done,n new task,d delegate,S log status,e edit outcome,g p Gantt,f follow,? all keys", "a project's page: Figma's bar");
  assertEqual(caps("history"), "j k,Enter,1-5,/,Esc,f,?", "History's bar");
  assertEqual(caps(null), "j k,h l,Enter,z,a,Space,e,f,?", "a person's dashboard: no status to log");
  assertEqual(viewHints("settings").map(({ cap, words }) => `${cap} ${words}`).join(), "Esc back,f follow,? all keys", "Settings: Esc back, f follow, ? all keys");
  assertEqual(caps("trash"), "j k,Enter,/,f,?", "the Trash has no New");
  assertEqual(viewHints("task").map(({ cap, words }) => `${cap} ${words}`).join(),
    "Space done,e edit notes,d delegate,s schedule,a add subtask,j k move,h l columns,Esc back,f follow,? all keys", "a task's page, as in Figma");
  assertEqual(viewHints("trash").find(({ cap }) => cap === "Enter").words, "restore", "Enter restores in the Trash");
  assertEqual(viewHints("people").find(({ cap }) => cap === "Enter").words, "open");
  assertTrue(!noteHints({ sheet: true }).some(({ cap }) => cap === "?"), "the note window: ? is the editor's");
  assertEqual(noteHints({ sheet: true }).at(-1).cap, "Tab");
  assertTrue(!noteHints().some(({ cap }) => cap === "Tab"), "no sheet, no Tab");
});

test("view keys: a bar shows only keys its view's table binds", () => {
  const check = (view, tab) => {
    const { table } = viewTable(view, tab);
    const bound = new Set([...table, ...MAIN_KEYS].map((entry) => (entry.label ?? keyName(entry.keys[0]))));
    for (const { cap } of viewHints(view, tab)) assertTrue(bound.has(cap), `${view}/${tab}: ${cap}`);
  };
  for (const view of VIEWS) check(view);
  for (const tab of WEEK_TABS) check("week", tab);
});

test("view keys: the Week Plan's bar as in Figma, g t the tray there and Today elsewhere", () => {
  assertEqual(viewHints("week", "plan").map(({ cap, words }) => `${cap} ${words}`).join(),
    "[ ] week,g t tray,g c calendar,j k move,s schedule,Enter block menu,f follow,? all keys");
  assertEqual(shadowedMainActions("week", "plan").join(), "today", "the Plan tab's gt shadows the window's");
  for (const tab of ["timesheet", "oncall"]) assertEqual(shadowedMainActions("week", tab).join(), "", tab);
  for (const view of VIEWS) assertEqual(shadowedMainActions(view).join(), "", String(view));
  const plan = viewKeyGroups("week", "plan");
  const anywhere = plan.find((group) => group.name === "Anywhere in This Window").rows.map((row) => row.help);
  assertTrue(!anywhere.includes("Today"), "the ? list on Plan: g t is the tray's");
  assertTrue(viewKeyGroups("week", "timesheet").at(-1).rows.some((row) => row.help === "Today"), "Timesheet: g t is Today");
  assertTrue(plan[0].rows.some((row) => row.keys.join() === "i"), "i is in the Plan's ? list");
});

test("main keys: a shadowed gt goes on to the scope; elsewhere it is Today", () => {
  const target = document.createElement("div");
  const scope = document.createElement("div");
  scope.tabIndex = -1;
  const outside = document.createElement("div");
  outside.tabIndex = -1;
  target.append(scope, outside);
  document.body.append(target);
  const ran = [];
  const reached = [];
  installMainKeys(target, { today: () => ran.push("today") }, { shadowed: (event) => (scope.contains(event.target) ? ["today"] : []) });
  target.addEventListener("keydown", (event) => reached.push(event.key));
  const press = (node, key) => node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  try {
    press(scope, "g");
    press(scope, "t");
    assertEqual(ran.join(), "", "in the scope, not Today");
    assertEqual(reached.join(), "g,t", "the scope gets both keys");
    press(outside, "g");
    press(outside, "t");
    assertEqual(ran.join(), "today", "outside it, Today");
  } finally {
    target.remove();
  }
});

test("view keys: the ? list leaves out what the bar leaves out", () => {
  const helps = (...args) => viewKeyGroups(...args).flatMap((group) => group.rows.map((row) => row.keys.join()));
  assertTrue(!helps("trash").includes("a"), "the Trash: no New");
  assertTrue(helps("people").includes("a"));
  assertTrue(helps("settings").includes("g ,"), "Settings: the window's keys in its ? list");
  assertTrue(!helps("week", "timesheet").includes("c"), "the Timesheet: no c, its copy is gone");
  assertTrue(!helps(null).includes("S"), "a person's dashboard: no Log Status");
  assertTrue(helps(null, "plan", { logStatus: true }).includes("S"));
});

test("main keys: f's help names follow mode's own keys from their table", () => {
  const help = MAIN_KEYS.find((entry) => entry.action === "follow").help;
  for (const entry of UI_KEYS.filter((each) => each.scope === "follow")) {
    assertTrue(help.includes(`${keyName(entry.keys[0])}: ${entry.help}`), `${entry.action} in ${JSON.stringify(help)}`);
  }
  assertTrue(help.includes("Backspace"), "Backspace is named");
});

test("main keys: f is follow anywhere in the window, never in a text box; it is under Anywhere in the ? list", () => {
  assertEqual(mainAction({ key: "f", target: document.body }), "follow");
  assertEqual(mainAction({ key: "F", shiftKey: true, target: document.body }), null, "F is a view's (Today's File all…)");
  const input = document.createElement("input");
  document.body.append(input);
  try {
    assertEqual(mainAction({ key: "f", target: input }), null, "a text box types its f");
  } finally {
    input.remove();
  }
  for (const [name, table] of Object.entries(TABLES)) {
    if (name !== "MAIN_KEYS") assertTrue(!table.some((entry) => entry.keys.includes("f")), `${name} binds no f`);
  }
  for (const view of [...VIEWS, "week"]) {
    const anywhere = viewKeyGroups(view).find((group) => group.name === "Anywhere in This Window");
    assertTrue(anywhere.rows.some((row) => row.keys.join() === "f"), `${view}: f in the ? list`);
  }
});

test("view keys: ? is the main window's, never in a text box", () => {
  const event = (target) => ({ key: "?", shiftKey: true, target });
  assertEqual(mainAction(event(document.body)), "keys");
  const input = document.createElement("input");
  document.body.append(input);
  try {
    assertEqual(mainAction(event(input)), null);
  } finally {
    input.remove();
  }
});

test("keys dialog: lists a table as it groups its keys; Escape closes it, the focus goes back", async () => {
  assertEqual(keyGroups(PAGE_KEYS).map((group) => `${group.name}:${group.rows.length}`).join(), "list:15,search:1");
  const groups = viewKeyGroups("people");
  assertEqual(groups.map((group) => group.name).join("|"), "People: The List|People: The Search Box|Anywhere in This Window");
  const row = document.createElement("button");
  document.body.append(row);
  row.focus();
  try {
    const closed = openKeysDialog({ title: "Keys: People", groups });
    const dialog = document.querySelector("dialog.keys-dialog");
    assertTrue(dialog?.open, "open");
    assertEqual(dialog.querySelectorAll(".keys-dialog__group").length, 3);
    assertEqual(dialog.querySelectorAll(".keys-dialog__help").length, pageKeysFor("people").length + MAIN_KEYS.length, "every key with its help");
    const first = dialog.querySelector(".keys-dialog__keys");
    assertEqual([...first.querySelectorAll(".key")].map((cap) => cap.textContent).join(), "j,↓");
    assertTrue(!dialog.querySelector("input, textarea, select"), "read-only");
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await closed;
    await tick();
    assertEqual(document.querySelector("dialog.keys-dialog"), null);
    assertTrue(document.activeElement === row, "the focus is back where it was");
  } finally {
    row.remove();
  }
});

test("note keys: the note window's bar, as Figma has it: the capture leader, then @, :w and Tab", () => {
  assertEqual(noteHints({ sheet: true }).map(({ cap, words }) => `${cap} ${words}`).join(" | "),
    "\\ t line → task | \\ q → question | \\ d → decision | v … \\ t from a selection | \\ u uncapture | @ person | :w save | Tab sheet");
  // Each leader cap is bound in the editor's own table: \t \q \d \u in normal mode, \t on a selection.
  const bound = (table, keys) => table.some((entry) => entry.keys === keys);
  for (const keys of ["\\t", "\\q", "\\d", "\\u"]) assertTrue(bound(NORMAL_KEYS, keys), keys);
  assertTrue(bound(VISUAL_KEYS, "\\t") && bound(NORMAL_KEYS, "v"));
});

test("view keys: a person's page has its own bar; People shows n, not a", () => {
  const bar = (view, options) => viewHints(view, "plan", options).map(({ cap, words }) => `${cap} ${words}`).join(",");
  assertEqual(bar(null, { person: true }),
    "j k move,h l columns,Tab next column,Space done,d delegate,a add topic,r raised,n 1:1 notes,o open,f follow,? all keys",
    "h l columns after move, as on every other dashboard; Tab still the next card");
  assertEqual(bar("people"), "j k move,Enter open,/ filter by name,o open items / everyone,n new person,f follow,? all keys");
  assertEqual(bar("meetings"), "j k move,Enter open,/ search,a new,f follow,? all keys", "Meetings has no o or n");
  const helps = (...args) => viewKeyGroups(...args).flatMap((group) => group.rows.map((row) => row.keys.join()));
  assertTrue(helps("people").includes("a"), "a still makes a new person: in the ? list");
  assertTrue(helps("people").includes("n") && helps("people").includes("o"));
  assertTrue(!helps("meetings").includes("n"));
  const person = helps(null, "plan", { person: true });
  for (const key of ["Tab", "Shift-Tab", "a", "r", "n", "o", "d", "Space"]) assertTrue(person.includes(key), `person ? lists ${key}`);
  assertTrue(!person.includes("S"), "a person logs no status");
  assertTrue(!helps(null).includes("Tab"), "no Tab on other dashboards");
  assertEqual(viewTable(null, "plan", { person: true }).name, "Person");
  const { table } = viewTable(null, "plan", { person: true });
  const bound = new Set(table.flatMap((entry) => entry.keys));
  for (const entry of table.filter((each) => each.page === "person")) assertTrue(entry.help, entry.action);
  assertTrue(bound.has("S-Tab"));
});

test("key tables: no sidebar left (spec 054): no sidebar action, no help or hint naming it", () => {
  for (const [name, table] of Object.entries(TABLES)) {
    for (const entry of table) {
      assertTrue(entry.action !== "sidebar", `${name}: ${entry.keys.join()}`);
      const words = [entry.help, entry.hint, entry.projectHint, entry.followHint].filter(Boolean).join(" ");
      assertTrue(!/sidebar/i.test(words), `${name}: ${entry.keys.join()} says "${words}"`);
    }
  }
  for (const view of VIEWS) assertTrue(!viewHints(view).some(({ words }) => /sidebar/i.test(words)), String(view));
  assertTrue(!viewHints(null, "plan", { person: true }).some(({ words }) => /sidebar/i.test(words)), "a person's bar");
});

test("key hints: < > choose the previous or next task tab on a page's sections, Today and the Week's Plan (spec 065)", () => {
  for (const [name, table] of Object.entries({ HUB_KEYS, TODAY_KEYS, CALENDAR_KEYS })) {
    const action = (key) => table.find((entry) => entry.keys.includes(key))?.action;
    assertEqual(`${action("<")} ${action(">")}`, "previousTab nextTab", name);
  }
  const listed = viewKeyGroups("home").flatMap((group) => group.rows.map((row) => row.keys.join()));
  assertTrue(listed.includes("<") && listed.includes(">"), "Today's ? list names them");
});

test("view keys: a plan template's ? list leaves out t, since a template has no date history (spec 062)", () => {
  const actions = (view) => viewTable(view).table.map((entry) => entry.action);
  assertTrue(actions("plan").includes("history"), "the plan page lists t");
  assertTrue(!actions("template").includes("history"), "the template page does not");
});

test("view keys: the Gantt's a is Add Story and E Edit Story; a plan template lists neither E nor t (spec 076)", () => {
  const entry = (action) => GANTT_KEYS.find((each) => each.action === action);
  assertEqual(`${entry("addStory").keys.join()} ${entry("addStory").hint}`, "a story");
  assertTrue(/^Add Story/.test(entry("addStory").help), "its help names Add Story");
  assertEqual(entry("editStory").keys.join(), "E");
  assertTrue(!GANTT_KEYS.some((each) => each.action === "addTask"), "no Add Task on the Gantt any more");
  const actions = (view) => viewTable(view).table.map((each) => each.action);
  assertTrue(actions("plan").includes("editStory") && !actions("template").includes("editStory"));
});

test("view keys: J and K move a story down and up the priority; e and E read as spec 083 says; a template lists none of J, K, E", () => {
  const entry = (action) => GANTT_KEYS.find((each) => each.action === action);
  assertEqual(JSON.stringify([entry("moveStoryDown").keys.join(), entry("moveStoryDown").help]), JSON.stringify(["J", "move the story down the priority (dates follow)"]));
  assertEqual(JSON.stringify([entry("moveStoryUp").keys.join(), entry("moveStoryUp").help]), JSON.stringify(["K", "move the story up the priority"]));
  assertEqual(entry("edit").help, "Edit dates…; on a step row Edit Task (its days and who), on a story's row Edit Story");
  assertEqual(entry("editStory").help, "Edit Story (also a click on the story's name)");
  const actions = (view) => viewTable(view).table.map((each) => each.action);
  for (const action of ["moveStoryDown", "moveStoryUp", "editStory"]) {
    assertTrue(actions("plan").includes(action) && !actions("template").includes(action), action);
  }
  // A template has no step or story rows, so its e speaks of what it has.
  const templateEdit = viewTable("template").table.find((each) => each.action === "edit");
  assertEqual(templateEdit.help, "edit the chosen phase, milestone or task (its name and days)");
  assertEqual(templateEdit.keys.join(), "e");
});

test("view keys: the Gantt's P is Paste Stories; a plan template leaves it out (spec 082)", () => {
  const entry = GANTT_KEYS.find((each) => each.action === "pasteStories");
  assertEqual(entry.keys.join(), "P");
  assertTrue(/^Paste Stories/.test(entry.help), "its help names Paste Stories");
  const actions = (view) => viewTable(view).table.map((each) => each.action);
  assertTrue(actions("plan").includes("pasteStories") && !actions("template").includes("pasteStories"));
});
