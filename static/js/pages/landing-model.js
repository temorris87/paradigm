// The landing pages the main window's top bar icons open (Projects, Areas, Resources, Inbox,
// Archive): each page's rows, sort and filter counts, from what the app
// already reads (the notes tree, tasks, Resources' folders, linked files). Pure.
//
//   LANDING_PAGES                       [{ key, heading }] in the top bar's order
//   projectRows(ctx, { view, name }, today)   view "active" | "archived"; name: words in the title.
//                                       [{ id, title, onHold, next, open, area }], by name,
//                                       on-hold ones last; Archived by name only
//   projectCounts(tree)                 { active, archived }: the segmented filter's numbers
//   areaRows(ctx, { name })             [{ id, title, projects, open }], by name
//   resourceRows(ctx, { name })         the folders at the top of Resources, then the resources in no
//                                       folder: [{ id ("folder:3" | note id), folderId?, title, notes,
//                                       linked }], each part by name
//   inboxRows(ctx, { name })            [{ id, title, created, linksTo }], newest first
//   archiveRows(ctx, { name })          [{ id, title, kind, archived }] by name
//   linkCounts(ctx)                     { inbox, projects, areas, resources, archive }: the
//                                       groups' numbers (projects: the active ones; the
//                                       Inbox's is the top bar's badge)
import { ARCHIVE_GROUP, HUB_GROUPS, hubsIn } from "../notes/hub-groups.js";
import { titleKey } from "../notes/titles.js";
import { areaOf, projectsIn } from "../hubs/hub-areas.js";
import { countIn, notesIn } from "../resources/folders-model.js";
import { foldersOf } from "../files/files-model.js";
import { tasksOn } from "../tasks/tasks-model.js";
import { suggestHub } from "../triage/triage-model.js";
import { localDay } from "../meetings/meeting-days.js";

export const LANDING_PAGES = [
  { key: "inbox", heading: "Inbox" },
  { key: "projects", heading: "Projects" },
  { key: "areas", heading: "Areas" },
  { key: "resources", heading: "Resources" },
  { key: "archive", heading: "Archive" },
];

const [INBOX, PROJECTS, AREAS] = HUB_GROUPS;
const KIND_LABELS = { project: "Project", area: "Area", resource: "Resource", person: "Person", template: "Template" };

const byTitle = (a, b) => titleKey(a.title).localeCompare(titleKey(b.title)) || a.id - b.id;

/** Whether every word of the filter is in the title. */
function named(title, name = "") {
  const words = String(name).toLowerCase().split(/\s+/).filter(Boolean);
  const text = String(title).toLowerCase();
  return words.every((word) => text.includes(word));
}

// The local day of a stored stamp. The server's stamps are UTC ("...Z"), so slicing the text
// would show tomorrow for anything made in a western evening.
function dayOf(stamp) {
  const when = stamp ? new Date(stamp) : null;
  return when && !Number.isNaN(when.getTime()) ? localDay(when) : "";
}

/** The open tasks on a hub (and the notes in it) and the soonest due day among them. */
function openWork(ctx, hub) {
  if (!ctx.tasks) return { open: 0, next: "" };
  const open = tasksOn(ctx.tree, ctx.tasks, hub).filter((entry) => !entry.task.done);
  const next = open.map((entry) => entry.task.due).filter(Boolean).sort()[0] ?? "";
  return { open: open.length, next };
}

export function projectCounts(tree) {
  const all = tree.children(null).filter((note) => note.kind === "project");
  const archived = all.filter((note) => note.archived_at).length;
  return { active: all.length - archived, archived };
}

// On-hold projects after the live ones, each part by name.
const heldLast = (a, b) => Number(a.onHold) - Number(b.onHold) || byTitle(a, b);

export function projectRows(ctx, { view = "active", name = "" } = {}) {
  const archived = view === "archived";
  return ctx.tree.children(null)
    .filter((note) => note.kind === "project" && Boolean(note.archived_at) === archived && named(note.title, name))
    .map((project) => ({
      id: project.id,
      title: project.title,
      onHold: project.status === "on_hold",
      ...openWork(ctx, project),
      area: areaOf(ctx.tree, project.id)?.title ?? "",
    }))
    // An archived project's state no longer matters: Archived is by name.
    .sort(archived ? byTitle : heldLast);
}

export function areaRows(ctx, { name = "" } = {}) {
  return hubsIn(ctx.tree, AREAS).filter((area) => named(area.title, name)).map((area) => {
    const projects = projectsIn(ctx.tree, area.id);
    // Its own open tasks and its projects': an area's work is mostly on them.
    const open = [area, ...projects].reduce((sum, hub) => sum + openWork(ctx, hub).open, 0);
    return { id: area.id, title: area.title, projects: projects.length, open };
  }).sort(byTitle);
}

export function resourceRows({ tree, folders, files }, { name = "" } = {}) {
  const folderRows = folders ? folders.children(null).filter((folder) => named(folder.title, name))
    .map((folder) => ({ id: `folder:${folder.id}`, folderId: folder.id, title: folder.title, notes: countIn(tree, folders, folder.id),
      linked: "" })).sort(byTitleOnly) : [];
  const loose = (folders ? notesIn(tree, folders, null) : tree.children(null).filter((note) => note.kind === "resource" && !note.archived_at))
    .filter((note) => named(note.title, name))
    .map((note) => ({ id: note.id, title: note.title, notes: tree.inOrder(note.id).length,
      linked: files ? foldersOf(files, note.id).map((folder) => folder.name).join(", ") : "" }))
    .sort(byTitle);
  return [...folderRows, ...loose];
}

function byTitleOnly(a, b) {
  return titleKey(a.title).localeCompare(titleKey(b.title)) || a.folderId - b.folderId;
}

export function inboxRows(ctx, { name = "" } = {}) {
  // A note's id grows with each one made, so the highest is the newest (as created_at says).
  return hubsIn(ctx.tree, INBOX).filter((note) => named(note.title, name)).sort((a, b) => b.id - a.id)
    .map((note) => ({ id: note.id, title: note.title, created: dayOf(note.created_at),
      linksTo: suggestHub(ctx, note.id)?.hub.title ?? "" }));
}

export function archiveRows({ tree }, { name = "" } = {}) {
  return hubsIn(tree, ARCHIVE_GROUP).filter((note) => named(note.title, name)).sort(byTitle)
    .map((note) => ({ id: note.id, title: note.title, kind: KIND_LABELS[note.kind] ?? "Note", archived: dayOf(note.archived_at) }));
}

export function linkCounts({ tree }) {
  return {
    inbox: hubsIn(tree, INBOX).length,
    projects: hubsIn(tree, PROJECTS).length,
    areas: hubsIn(tree, AREAS).length,
    resources: tree.children(null).filter((note) => note.kind === "resource" && !note.archived_at).length,
    archive: hubsIn(tree, ARCHIVE_GROUP).length,
  };
}
