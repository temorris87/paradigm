// Archive and Restore controls (spec 070): which heads have the button and what it reads
// (hubs/archive-control.js, dash-head.js), and the Archive page's Restore and r (landing-page.js).
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { NotesApp } from "../../static/js/notes/app.js";
import { ApiError } from "../../static/js/notes/api.js";
import { archiveControl, restoredText } from "../../static/js/hubs/archive-control.js";
import { DashHead } from "../../static/js/hubs/dash-head.js";
import { landingPage } from "../../static/js/pages/landing-page.js";
import { pageAction, pageKeysFor } from "../../static/js/pages/page-keys.js";
import { viewHints, viewTable } from "../../static/js/layout/view-keys.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const T = "2026-11-20T09:00:00.000Z";
const GONE = "2026-11-02 10:00:00";
const NOTES = [
  { id: 1, parent_id: null, title: "Platform", kind: "area", updated_at: T },
  { id: 2, parent_id: null, title: "Northwind rollout", kind: "project", status: "active", updated_at: T },
  { id: 3, parent_id: null, title: "Old site", kind: "project", status: "active", archived_at: GONE, updated_at: T },
  { id: 4, parent_id: 2, title: "Kick-off notes", updated_at: T },
  { id: 5, parent_id: null, title: "Glossary", kind: "resource", updated_at: T },
  { id: 6, parent_id: null, title: "Ada Example", kind: "person", updated_at: T },
  { id: 7, parent_id: null, title: "Templates", kind: "area", updated_at: T },
  { id: 8, parent_id: null, title: "Stray idea", updated_at: T },
  { id: 9, parent_id: null, title: "Ops", kind: "area", archived_at: GONE, updated_at: T },
  { id: 10, parent_id: null, title: "Bea Example", kind: "person", archived_at: GONE, updated_at: T },
];
const tree = () => new NoteTree(NOTES);
const label = (id, templatesAreaId = 7) => archiveControl(tree(), id, { templatesAreaId })?.label ?? null;

test("archive control: a whole project, area, resource or person; Restore once archived", () => {
  assertEqual(label(2), "Archive", "a project");
  assertEqual(label(1), "Archive", "an area");
  assertEqual(label(5), "Archive", "a resource");
  assertEqual(label(6), "Archive", "a person");
  assertEqual(label(3), "Restore", "an archived project");
  assertEqual(label(9), "Restore", "an archived area");
  assertEqual(archiveControl(tree(), 3).restore, true);
  assertEqual(archiveControl(tree(), 2).restore, false);
});

test("archive control: none on a note inside a hub, an Inbox note, the Templates area, or no note", () => {
  assertEqual(label(4), null, "a note in a hub: only its hub is archived");
  assertEqual(label(8), null, "an Inbox note");
  assertEqual(label(7), null, "the Templates area");
  assertEqual(label(7, null), "Archive", "an area of that name, with no Templates area known, is any area");
  assertEqual(label(null), null);
  assertEqual(label(99), null, "a note not in the tree");
});

test("archive control: after a restore, the Archive page names the group it is back in", () => {
  const back = new NoteTree(NOTES.map((note) => ({ ...note, archived_at: null })));
  assertEqual(restoredText(back, 3), "Old site is back in Projects");
  assertEqual(restoredText(back, 9), "Ops is back in Areas");
  assertEqual(restoredText(back, 10), "Bea Example is back in People");
  assertEqual(restoredText(back, 5), "Glossary is back in Resources");
  assertEqual(restoredText(back, 8), "Stray idea is back in Inbox");
});

function headButtons(note, extra = {}) {
  const root = document.createElement("header");
  const ran = [];
  const head = new DashHead(root, { onLog() {}, onDigest() {}, onEdit() {}, onOneOnOne() {},
    onArchive: (each, restore) => ran.push(`${restore ? "restore" : "archive"} ${each.id}`) });
  head.show({ tree: tree(), templatesAreaId: 7, ...extra }, tree().get(note), "");
  return { root, ran, labels: [...root.querySelectorAll(".dash-head__button")].map((node) => node.textContent) };
}

test("dash head: Archive just before ··· on a project; Restore on an archived one; each runs onArchive", () => {
  const live = headButtons(2);
  assertEqual(live.labels.slice(-2).join("|"), "Archive|···");
  live.root.querySelector(".dash-head__archive").click();
  assertEqual(live.ran.join(), "archive 2");
  const gone = headButtons(3);
  assertEqual(gone.labels.slice(-2).join("|"), "Restore|···");
  gone.root.querySelector(".dash-head__archive").click();
  assertEqual(gone.ran.join(), "restore 3");
});

test("dash head: an area's and a person's head end in Archive (Restore when archived); the Templates area has none", () => {
  assertEqual(headButtons(1).labels.at(-1), "Archive", "an area");
  assertEqual(headButtons(9).labels.at(-1), "Restore", "an archived area");
  assertEqual(headButtons(6).labels.at(-1), "Archive", "a person");
  assertEqual(headButtons(10).labels.at(-1), "Restore", "an archived person");
  const templates = headButtons(7);
  assertEqual(templates.labels.join("|"), "+ Text Template|+ Plan Template");
  assertTrue(!templates.root.querySelector(".dash-head__archive"), "no Archive on the Templates area");
});

function archivePage() {
  const section = document.createElement("section");
  document.body.append(section);
  const ran = [];
  const app = { guard: () => {}, leaveView: () => {}, open: (id) => ran.push(`open ${id}`),
    restoreFromArchive: (id) => ran.push(`restore ${id}`) };
  const page = landingPage("archive", section, { app: () => app, today: () => new Date(2026, 10, 28) });
  return { section, page, ran };
}

const archivedTree = (...ids) => new NoteTree(NOTES.map((note) => (ids.includes(note.id) ? note : { ...note, archived_at: null })));

test("Archive page: every row ends in Restore; a click restores that row and doesn't open it", () => {
  const { section, page, ran } = archivePage();
  try {
    page.show({ tree: tree() });
    const rows = [...section.querySelectorAll(".list-page__list [role=option]")];
    assertEqual(rows.length, 3, "Bea Example, Old site, Ops");
    assertTrue(rows.every((row) => row.lastElementChild.querySelector(".landing__restore")?.textContent === "Restore"),
      "Restore at each row's right end");
    assertEqual(rows[0].querySelector(".landing__restore").tabIndex, -1, "the list stays one focus stop");
    rows[1].querySelector(".landing__restore").click();
    assertEqual(ran.join(), "restore 3", "Old site, and no open");
  } finally {
    section.remove();
  }
});

test("Archive page: r restores the cursor's row; once it leaves, the cursor is on the next row", () => {
  const { section, page, ran } = archivePage();
  try {
    page.show({ tree: tree() });
    page.focus();
    const press = (key) => section.querySelector(".list-page__list").dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    press("j");
    press("r");
    assertEqual(ran.join(), "restore 3", "j to Old site, then r");
    page.show({ tree: archivedTree(9, 10) });
    const selected = section.querySelector("[role=option][aria-selected=true]");
    assertEqual(selected?.querySelector(".landing__title").textContent, "Ops", "the next row");
    press("r");
    page.show({ tree: archivedTree(10) });
    assertEqual(section.querySelector("[role=option][aria-selected=true] .landing__title")?.textContent, "Bea Example",
      "the last row gone: the one before it");
  } finally {
    section.remove();
  }
});

test("Archive page keys: r is the Archive's only, and ? and the hint bar list it", () => {
  const key = (name) => new KeyboardEvent("keydown", { key: name });
  assertEqual(pageAction(key("r"), "list", "archive"), "restore");
  for (const page of ["projects", "areas", "resources", "inbox", "people", "meetings", "trash"]) {
    assertEqual(pageAction(key("r"), "list", page), null, `r does nothing on ${page}`);
  }
  assertTrue(pageKeysFor("archive").some((entry) => entry.action === "restore" && entry.help === "restore the row"));
  assertTrue(viewTable("archive").table.some((entry) => entry.keys.includes("r") && entry.help === "restore the row"), "? lists r");
  assertTrue(viewHints("archive").some(({ cap, words }) => cap === "r" && words === "restore"), "the hint bar: r restore");
  assertTrue(!viewHints("projects").some(({ cap }) => cap === "r"), "not on Projects");
});

// The head's button runs archiveCommand under guard (dashboard.js, note-main.js). The UI hides it
// where the server would refuse, so a refusal (the Templates area raced full, a 409) is checked here:
// the server's message shows as an error and nothing is redrawn.
test("archive control: a refusal from the server shows its message, and nothing changes", async () => {
  const said = [];
  let changed = 0;
  const app = { tree: tree(), planTemplates: [], templatesArea: null,
    screenNoteId: () => 2, say: (text, options) => said.push([text, Boolean(options?.error)]),
    updateMetaIfOpen: () => { changed += 1; }, noteChanged: async () => { changed += 1; },
    api: { archive: async () => { throw new ApiError(409, "the Templates area holds templates"); } } };
  for (const name of ["archiveCommand", "guard", "fail"]) app[name] = NotesApp.prototype[name];
  app.guard(app.archiveCommand());
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEqual(JSON.stringify(said), JSON.stringify([["E: the Templates area holds templates", true]]), "the server's words, as an error");
  assertEqual(changed, 0, "no redraw: the button stays Archive");
});
