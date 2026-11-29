// The Archive / Restore button on a page's head (spec 070): which notes have one and what it
// reads. A whole project, area, resource or person (a top-level note) is archived, never a note
// inside one; the Templates area is never archived (the server refuses while it holds
// templates), so its head has no button at all. Pure.
//
//   archiveControl(tree, id, { templatesAreaId })  null (no button) | { restore, label, title }
//   restoredText(tree, id)   "Acme is back in Projects": the Archive page's word after a restore
import { groupOf } from "../notes/hub-groups.js";

const ARCHIVABLE_KINDS = new Set(["project", "area", "resource", "person"]);

export function archiveControl(tree, id, { templatesAreaId = null } = {}) {
  const note = id === null || id === undefined ? null : tree.get(id);
  if (!note || tree.parentId(id) !== null || !ARCHIVABLE_KINDS.has(note.kind)) return null;
  if (templatesAreaId !== null && id === templatesAreaId) return null;
  return note.archived_at
    ? { restore: true, label: "Restore", title: "Bring it back from the Archive to its group (:restore)" }
    : { restore: false, label: "Archive", title: "Move it to the Archive, with every note in it (:archive)" };
}

export function restoredText(tree, id) {
  return `${tree.get(id).title} is back in ${groupOf(tree, id).heading}`;
}
