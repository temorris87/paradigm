// PARA groups: THE table of what a top-level note can be filed as, in the top bar's order
// (label names one of them: "a Project"). A note with no kind waits in the Inbox. Projects and
// areas are hubs; a resource is a plain note, sorted into folders (static/js/resources/). Pure.
// Keep the kinds in step with paradigm/notes/hubs.py (FILE_KINDS, HUB_KINDS).
//
// Archived hubs (archived_at set on the top-level note) leave their group for the Archive,
// which comes last. A hub keeps its kind there,
// so restoring it puts it back in its group.
//
// People (kind "person", static/js/people/) are top-level notes too, in their own group
// after Resources, folded by default. They are not hubs and have no filing command.
//
// Meetings (kind "meeting", static/js/meetings/), decisions and questions (kinds "decision"
// and "question", static/js/records/) are notes inside a hub, never at the top. So are a
// project's phases (kind "phase", directly under it; they hold notes)
// and milestones (kind "milestone", under the project or a phase; static/js/plan/).
//
// Text templates (kind "template", static/js/templates/) live under the Templates area (spec
// 060), with the plan templates, not in a group of their own. TEMPLATES_GROUP is kept for
// groupForKind's sake (a template's label).
//
// landing: the main window's page listing the group (pages/landing-page.js), whose icon on the
// main window's top bar is lit on a dashboard in the group (layout/top-icons.js).
// asWhat is for sentences ("is now a project"); asLabel, Title Case, for the File as command.
export const HUB_GROUPS = [
  { key: "inbox", label: "Inbox", kind: null, heading: "Inbox", command: "inbox", asWhat: "in the Inbox", landing: "inbox" },
  { key: "project", label: "Project", kind: "project", heading: "Projects", command: "project", asWhat: "a project", asLabel: "a Project",
    landing: "projects" },
  { key: "area", label: "Area", kind: "area", heading: "Areas", command: "area", asWhat: "an area", asLabel: "an Area", landing: "areas" },
  { key: "resource", label: "Resource", kind: "resource", heading: "Resources", command: "resource", asWhat: "a resource", asLabel: "a Resource",
    folders: true, landing: "resources" },
];

// Not groups: the kinds of note that live inside a hub with no notes under them (the tree
// leaves them out: they are on their hub's page), and what their rows are tagged with.
export const RECORD_LABELS = Object.freeze({ meeting: "Meeting", decision: "Decision", question: "Question",
  milestone: "Milestone" });

export function isRecordKind(kind) {
  return typeof kind === "string" && Object.hasOwn(RECORD_LABELS, kind);
}

export const PEOPLE_GROUP = { key: "people", label: "Person", kind: "person", heading: "People", foldedByDefault: true,
  landing: "people" };
export const TEMPLATES_GROUP = { key: "templates", label: "Template", kind: "template", heading: "Templates", foldedByDefault: true };
// showsKind: its hubs say what they were ("Project"), since their group no longer does.
export const ARCHIVE_GROUP = { key: "archive", heading: "Archive", foldedByDefault: true, showsKind: true, landing: "archive" };

/** Every group, in order (templates are in the Templates area, spec 060). */
export const NAV_GROUPS = [...HUB_GROUPS, PEOPLE_GROUP, ARCHIVE_GROUP];

const KIND_GROUPS = [...HUB_GROUPS, PEOPLE_GROUP, TEMPLATES_GROUP];
const HUB_KINDS = new Set(["project", "area"]);

/** A group's New: "New Project", "New Person", "New Note" (the Inbox), "New Note or Folder"
 * (Resources). */
export function addLabel(group) {
  if (group.folders) return "New Note or Folder";
  return group.kind ? `New ${group.label}` : "New Note";
}

export function groupForKind(kind) {
  return KIND_GROUPS.find((group) => group.kind === (kind ?? null)) ?? HUB_GROUPS[0];
}

/** The group a note is in: its top-level ancestor's (or its own, at the top). */
export function groupOf(tree, id) {
  if (!tree.has(id)) return null;
  const top = tree.path(id)[0];
  return top.archived_at ? ARCHIVE_GROUP : groupForKind(top.kind);
}

/** The top-level notes in a group, sorted by title (the archived ones only in the Archive). */
export function hubsIn(tree, group) {
  const archive = group === ARCHIVE_GROUP;
  return tree.children(null).filter((note) =>
    Boolean(note.archived_at) === archive && (archive || groupForKind(note.kind) === group));
}

/** The top-level note holding a note (the note itself at the top), or null. */
export function topNoteOf(tree, id) {
  return tree.has(id) ? tree.path(id)[0] : null;
}

/** Whether a note is archived: its top-level note is. */
export function isArchived(tree, id) {
  return Boolean(topNoteOf(tree, id)?.archived_at);
}

/** Whether a note is a hub: a top-level note filed as a project or an area. */
export function isHub(tree, id) {
  const note = tree.get(id);
  return HUB_KINDS.has(note?.kind) && tree.parentId(id) === null;
}

/** Whether a note is a project's phase, or a milestone. */
export function isPhase(tree, id) {
  return tree.get(id)?.kind === "phase";
}

export function isMilestone(tree, id) {
  return tree.get(id)?.kind === "milestone";
}

export function isTemplate(tree, id) {
  return tree.get(id)?.kind === "template";
}

/** The phase a note is in (itself when it is one), or null. */
export function phaseOf(tree, id) {
  if (!tree.has(id)) return null;
  return [...tree.path(id)].reverse().find((note) => note.kind === "phase") ?? null;
}

/** Whether a note is a person's own note (always a top-level note). */
export function isPerson(tree, id) {
  return tree.get(id)?.kind === "person" && tree.parentId(id) === null;
}

/** Whether a note is a meeting (a note inside a hub with a meeting record). */
export function isMeeting(tree, id) {
  return tree.get(id)?.kind === "meeting";
}

/** Whether a note is a decision or a question (a note inside a hub with a record). */
export function isDecisionOrQuestion(tree, id) {
  const kind = tree.get(id)?.kind;
  return kind === "decision" || kind === "question";
}

/** The meeting a note is in (the nearest one above it), or null. */
export function meetingOf(tree, id) {
  if (!tree.has(id)) return null;
  return [...tree.path(id)].reverse().find((note) => note.kind === "meeting" && note.id !== id) ?? null;
}

/** The hub holding a note (its top-level note, when that is a hub), or null. */
export function hubOf(tree, id) {
  const top = topNoteOf(tree, id);
  return top && isHub(tree, top.id) ? top : null;
}

/** Whether a note is a meeting, decision or question, or inside one, counting from below a
 * note (exclusive): those have their own tabs. */
export function inRecordBelow(tree, id, fromId) {
  for (const note of [...tree.path(id)].reverse()) {
    if (note.id === fromId) return false;
    if (isRecordKind(note.kind)) return true;
  }
  return false;
}
