// The note hierarchy (pure), the groups, the breadcrumb. (The note window's tree view went
// with the sidebar, spec 054: the palette finds notes.)
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { showBreadcrumb } from "../../static/js/notes/breadcrumb.js";
import { ARCHIVE_GROUP, HUB_GROUPS, NAV_GROUPS, addLabel, groupOf, hubsIn, isArchived } from "../../static/js/notes/hub-groups.js";
import { NOTE_COMMANDS, runNoteCommand } from "../../static/js/notes/commands.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const NOTES = [
  { id: 1, parent_id: null, title: "projects" },
  { id: 2, parent_id: 1, title: "Northwind" },
  { id: 3, parent_id: 1, title: "acme" },
  { id: 4, parent_id: 3, title: "Kickoff" },
  { id: 5, parent_id: null, title: "Inbox" },
];

test("tree model: children sorted by title, ignoring case", () => {
  const tree = new NoteTree(NOTES);
  assertEqual(tree.children(null).map((n) => n.id).join(), "5,1");
  assertEqual(tree.children(1).map((n) => n.title).join(), "acme,Northwind");
  assertEqual(tree.children(4).length, 0);
});

test("tree model: ancestors, path and pathText", () => {
  const tree = new NoteTree(NOTES);
  assertEqual(tree.ancestors(4).join(), "3,1");
  assertEqual(tree.path(4).map((n) => n.id).join(), "1,3,4");
  assertEqual(tree.pathText(4), "/projects/acme/Kickoff");
  assertEqual(tree.inOrder().map((n) => n.id).join(), "5,1,3,4,2");
});

test("tree model: a note whose parent is missing shows at the top", () => {
  const tree = new NoteTree([{ id: 1, parent_id: 99, title: "Lost" }]);
  assertEqual(tree.children(null).map((n) => n.id).join(), "1");
  assertEqual(tree.ancestors(1).length, 0);
});

test("breadcrumb: ancestors open their note, the note itself opens its menu", () => {
  const nav = document.createElement("nav");
  const opened = [];
  const menus = [];
  showBreadcrumb(nav, new NoteTree(NOTES), 4, (id) => opened.push(id), (button) => menus.push(button));
  assertEqual(nav.textContent, "Inbox›projects›acme›Kickoff▾");
  assertEqual(nav.querySelector(".crumbs__group").tagName, "SPAN", "the group is plain text");
  const links = nav.querySelectorAll(".crumbs__link");
  assertEqual(links.length, 2);
  links[1].click();
  assertEqual(opened.join(), "3");
  const here = nav.querySelector("[aria-current]");
  assertEqual(here.querySelector(".crumbs__title").textContent, "Kickoff");
  assertEqual(here.getAttribute("aria-haspopup"), "menu");
  here.click();
  assertEqual(menus[0], here);
});

const FILED = [
  { id: 1, parent_id: null, title: "Acme", kind: "project" },
  { id: 2, parent_id: 1, title: "Kickoff", kind: null },
  { id: 3, parent_id: null, title: "Welcome", kind: null },
  { id: 4, parent_id: null, title: "Health", kind: "area" },
  { id: 5, parent_id: null, title: "Beta", kind: "project" },
];

test("hub groups: four in order, notes grouped by their top-level note", () => {
  assertEqual(HUB_GROUPS.map((group) => group.heading).join(), "Inbox,Projects,Areas,Resources");
  const tree = new NoteTree(FILED);
  assertEqual(groupOf(tree, 2).key, "project", "a nested note is in its hub's group");
  assertEqual(groupOf(tree, 3).key, "inbox");
  assertEqual(groupOf(tree, 99), null);
  assertEqual(hubsIn(tree, HUB_GROUPS[1]).map((note) => note.title).join(), "Acme,Beta");
  assertEqual(hubsIn(tree, HUB_GROUPS[3]).length, 0);
});

test("breadcrumb: a project's note starts with Projects", () => {
  const nav = document.createElement("nav");
  showBreadcrumb(nav, new NoteTree(FILED), 2, () => {});
  assertEqual(nav.textContent, "Projects›Acme›Kickoff▾");
});

test("note commands: :project :area :resource :inbox, typed in full", () => {
  for (const group of HUB_GROUPS) {
    const command = NOTE_COMMANDS.find((each) => each.name === group.command);
    assertEqual(command.min, group.command.length, group.command);
    let filed = null;
    runNoteCommand({ kindCommand: (to) => { filed = to; } }, { name: group.command });
    assertEqual(filed, group);
  }
});

const ARCHIVED = [
  ...FILED,
  { id: 6, parent_id: null, title: "Gamma", kind: "project", archived_at: "2026-11-21T00:00:00Z" },
  { id: 7, parent_id: 6, title: "Wrap-up" },
  { id: 8, parent_id: null, title: "Scratch", kind: null, archived_at: "2026-11-21T00:00:00Z" },
];

test("hub groups: an archived hub and its notes are in the Archive, not their group", () => {
  const tree = new NoteTree(ARCHIVED);
  assertEqual(groupOf(tree, 6), ARCHIVE_GROUP);
  assertEqual(groupOf(tree, 7), ARCHIVE_GROUP, "a note inside it too");
  assertEqual(isArchived(tree, 7), true);
  assertEqual(isArchived(tree, 2), false);
  assertEqual(hubsIn(tree, HUB_GROUPS[1]).map((note) => note.title).join(), "Acme,Beta");
  assertEqual(hubsIn(tree, HUB_GROUPS[0]).map((note) => note.title).join(), "Welcome");
  assertEqual(hubsIn(tree, ARCHIVE_GROUP).map((note) => note.title).join(), "Gamma,Scratch");
});

test("breadcrumb: an archived note starts with Archive", () => {
  const nav = document.createElement("nav");
  showBreadcrumb(nav, new NoteTree(ARCHIVED), 7, () => {});
  assertEqual(nav.textContent, "Archive›Gamma›Wrap-up▾");
});

test("note commands: :arch[ive] and :resto[re]", () => {
  const calls = [];
  const app = { archiveCommand: () => calls.push("archive"), restoreCommand: () => calls.push("restore") };
  runNoteCommand(app, { name: "archive" });
  runNoteCommand(app, { name: "restore" });
  assertEqual(calls.join(), "archive,restore");
  assertEqual(NOTE_COMMANDS.find((c) => c.name === "archive").min, 4);
  assertEqual(NOTE_COMMANDS.find((c) => c.name === "restore").min, 5);
});


test("hub groups: a group's New is named for its kind", () => {
  assertEqual(addLabel(NAV_GROUPS[1]), "New project");
  assertEqual(addLabel(NAV_GROUPS[0]), "New note");
  assertEqual(addLabel(HUB_GROUPS.find((group) => group.key === "resource")), "New note or folder");
});
