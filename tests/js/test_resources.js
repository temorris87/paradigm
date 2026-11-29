// Resources as notes in folders: the folders model, the pickers.
import { Folders, countIn, folderOf, notesIn } from "../../static/js/resources/folders-model.js";
import { folderTargets } from "../../static/js/resources/folder-commands.js";
import { noteMenuItems } from "../../static/js/notes/note-menu.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { HUB_GROUPS, addLabel } from "../../static/js/notes/hub-groups.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const FOLDERS = [
  { id: 1, parent_id: null, title: "Standards" },
  { id: 2, parent_id: 1, title: "Electrical" },
  { id: 3, parent_id: null, title: "Archive docs" },
];
const NOTES = [
  { id: 10, parent_id: null, title: "Welcome" },
  { id: 11, parent_id: null, title: "Cable sizing", kind: "resource", folder_id: 2 },
  { id: 12, parent_id: 11, title: "Copper" },
  { id: 13, parent_id: null, title: "Useful commands", kind: "resource", folder_id: null },
  { id: 14, parent_id: null, title: "Old manual", kind: "resource", folder_id: 3, archived_at: "2026-11-01T00:00:00Z" },
  { id: 15, parent_id: null, title: "Lost", kind: "resource", folder_id: 99 },
];
const folders = () => new Folders(FOLDERS);
const tree = () => new NoteTree(NOTES);

test("folders: children by title, paths, what is inside", () => {
  const f = folders();
  assertEqual(f.children(null).map((each) => each.title).join(), "Archive docs,Standards");
  assertEqual(f.path(2).map((each) => each.title).join(), "Standards,Electrical");
  assertEqual(f.inside(1).join(), "1,2");
  assertEqual(f.inOrder().map(({ folder, depth }) => `${folder.title}:${depth}`).join(), "Archive docs:0,Standards:0,Electrical:1");
});

test("folders: the notes in a folder; a note's folder is its top note's", () => {
  const t = tree();
  const f = folders();
  assertEqual(notesIn(t, f, 2).map((n) => n.title).join(), "Cable sizing");
  assertEqual(notesIn(t, f, null).map((n) => n.title).join(), "Lost,Useful commands", "a folder that is gone: the top");
  assertEqual(notesIn(t, f, 3).length, 0, "archived ones are in the Archive");
  assertEqual(folderOf(t, f, 12), 2, "a note under a resource is in its folder");
  assertEqual(folderOf(t, f, 10), null);
  assertEqual(countIn(t, f, 1), 1, "its folders' notes count");
});

test("folders: the picker lists the top, then folders, never into itself", () => {
  const items = folderTargets(folders(), { except: 1 });
  assertEqual(items.map((item) => item.title).join(), "Resources,Archive docs");
  assertEqual(folderTargets(folders()).find((item) => item.id === 2).detail, "Resources › Standards");
});

test("folders: a resource's menu can move it to a folder; Resources' + makes a note or folder", () => {
  const keys = (id) => noteMenuItems(tree(), id).map((item) => item.key).filter(Boolean);
  assertTrue(keys(13).includes("moveToFolder"));
  assertTrue(!keys(12).includes("moveToFolder"), "a note under a resource moves with it");
  assertTrue(!keys(10).includes("moveToFolder"));
  assertEqual(addLabel(HUB_GROUPS.find((group) => group.key === "resource")), "New Note or Folder");
});


