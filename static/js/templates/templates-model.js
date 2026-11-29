// What the Templates area's dashboard and the plan template page say about templates: the
// text templates in the tree, their first lines, a plan template's length and counts with its
// blocks, its one-line summary and how much it is used. Pure.
//
//   textTemplatesIn(tree)               every text template note (kind "template"), by title
//   previewLines(body, n = 2)           a text's first n lines with words, plain, one string
//   firstLine(body)                     the first of them
//   templateDays(template, templates)   its length in working days, its blocks' included
//   templateCounts(template, templates) { days, phases, milestones, blocks, tasks }
//   templateOutline(template, templates)  "Triage, Fix, then the Deployment block"
//   usedByProjects(plan, templateId)    how many projects it was applied to
//   usageText(template, plan)           "used by 2 projects", "used as a block in 1"
//   noteTemplateUses(planTemplates, noteId)   how many plan items bring a note from it
//   containsTemplate(templates, outerId, innerId)   whether outer holds inner as a block, at
//                                       any depth (or is it)
//   blockChoices(templates, templateId)  the templates + Block may add to it: never itself, nor
//                                       one that holds it (the server refuses those loops too)
//   appliedText(made)                   "Applied: 3 phases, 2 milestones, 11 tasks, 2 notes filled"
//   noteChoiceText(itemTitle, name)     'Triage's note will come from "Incident note"', or
//                                       '"Triage" brings no note' (name null)
//   templatesAreaRefusal(tree, planTemplates, areaId, id)   the server's 409 for trashing or
//                                       archiving the Templates area while it holds templates, or ""
//   blockInUseRefusal(templates, id)    the server's 409 for deleting one used as a block, or ""
//                                       (both asked here first: a 409 is a failed load in the console)
import { titleKey } from "../notes/titles.js";

const byTitle = (a, b) => titleKey(a.title).localeCompare(titleKey(b.title)) || a.id - b.id;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function textTemplatesIn(tree) {
  return tree.inOrder(null).filter((note) => note.kind === "template").sort(byTitle);
}

/** A line with words, without its Markdown marks: "# {{title}} notes" -> "{{title}} notes". */
function plainLine(line) {
  return line.replace(/^#+\s*|^[-*+]\s+(\[[ xX]\]\s+)?|^>\s*/, "").replace(/[*_`]/g, "").trim();
}

export function previewLines(body, n = 2) {
  return String(body ?? "").split("\n").map((each) => each.trim()).filter((each) => /[\p{L}\p{N}]/u.test(each))
    .slice(0, n).map(plainLine).join(" · ");
}

export function firstLine(body) {
  return previewLines(body, 1);
}

/** A block item's length: the template it points at, worked out again here so a chart drawn
 * before the server's end is in still reads right. Loops (refused by the server) stop at 0. */
function blockLength(item, templates, seen) {
  const inner = templates.find((each) => each.id === item.block_template_id);
  if (!inner || seen.has(inner.id)) return 0;
  return templateDays(inner, templates, new Set([...seen, inner.id]));
}

function itemEnd(item, templates, seen) {
  if (item.kind !== "block") return item.end;
  return item.start + Math.max(blockLength(item, templates, seen), 1) - 1;
}

export function templateDays(template, templates = [], seen = new Set([template.id])) {
  if (!template.items.length) return 0;
  return Math.max(...template.items.map((item) => itemEnd(item, templates, seen))) + 1;
}

/** Its length and counts. Phases, milestones and tasks include its blocks' (spec 060: what
 * applying it makes); blocks are its own. */
export function templateCounts(template, templates = []) {
  const made = madeCounts(template, templates, new Set([template.id]));
  return {
    days: Number.isInteger(template.days) ? template.days : templateDays(template, templates),
    ...made,
    blocks: Number.isInteger(template.blocks) ? template.blocks : template.items.filter((item) => item.kind === "block").length,
  };
}

/** What applying it makes, its blocks expanded; a loop (refused by the server) stops. */
function madeCounts(template, templates, seen) {
  const counts = { phases: 0, milestones: 0, tasks: 0 };
  for (const item of template.items) {
    if (item.kind === "phase") counts.phases += 1;
    if (item.kind === "milestone") counts.milestones += 1;
    counts.tasks += item.tasks?.length ?? 0;
    const inner = item.kind === "block" ? templates.find((each) => each.id === item.block_template_id) : null;
    if (!inner || seen.has(inner.id)) continue;
    const more = madeCounts(inner, templates, new Set([...seen, inner.id]));
    for (const key of Object.keys(counts)) counts[key] += more[key];
  }
  return counts;
}

/** Its phases by start, then each block it ends with: "Triage, Fix, then the Deployment block". */
export function templateOutline(template, templates = []) {
  const byStart = [...template.items].sort((a, b) => a.start - b.start || a.id - b.id);
  const phases = byStart.filter((item) => item.kind === "phase").map((item) => item.title);
  const blocks = byStart.filter((item) => item.kind === "block")
    .map((item) => `the ${item.block_title ?? templates.find((each) => each.id === item.block_template_id)?.title ?? "missing"} block`);
  if (!phases.length) return blocks.join(", then ");
  return [phases.join(", "), ...blocks.map((block) => `then ${block}`)].join(", ");
}

export function usedByProjects(plan, templateId) {
  return plan?.applied ? [...plan.applied.values()].filter((each) => each.template_id === templateId).length : 0;
}

export function usageText(template, plan) {
  const projects = usedByProjects(plan, template.id);
  const blocks = template.used_as_block ?? 0;
  return [projects || !blocks ? `used by ${plural(projects, "project")}` : "", blocks ? `used as a block in ${blocks}` : ""]
    .filter(Boolean).join(" · ");
}

export function noteTemplateUses(planTemplates, noteId) {
  return planTemplates.reduce((sum, template) => sum + template.items.filter((item) => item.note_template_id === noteId).length, 0);
}

export function containsTemplate(templates, outerId, innerId, seen = new Set()) {
  if (outerId === innerId) return true;
  if (seen.has(outerId)) return false;
  seen.add(outerId);
  const outer = templates.find((each) => each.id === outerId);
  return Boolean(outer?.items.some((item) => item.kind === "block" && containsTemplate(templates, item.block_template_id, innerId, seen)));
}

export function blockChoices(templates, templateId) {
  return templates.filter((each) => !containsTemplate(templates, each.id, templateId))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function noteChoiceText(itemTitle, name) {
  // The item's name goes in bare: in quotes, "Triage"'s would clash with the apostrophe.
  return name === null ? `"${itemTitle}" brings no note` : `${itemTitle}'s note will come from "${name}"`;
}

export function appliedText(made) {
  const notes = Array.isArray(made.notes) ? made.notes.length : made.notes ?? 0;
  const parts = [plural(made.phases ?? 0, "phase"), plural(made.milestones ?? 0, "milestone"), plural(made.tasks ?? 0, "task")];
  if (notes) parts.push(`${plural(notes, "note")} filled`);
  return `Applied: ${parts.join(", ")}`;
}

export const TEMPLATES_LIVE_HERE = "Templates live here: move or delete them first";

export function templatesAreaRefusal(tree, planTemplates, areaId, id) {
  if (areaId === null || areaId === undefined || id !== areaId) return "";
  const held = tree.children(id).some((note) => note.kind === "template")
    || (planTemplates ?? []).some((template) => template.area_id === id);
  return held ? TEMPLATES_LIVE_HERE : "";
}

export function blockInUseRefusal(templates, id) {
  const users = templates.filter((each) => each.id !== id
    && each.items.some((item) => item.kind === "block" && item.block_template_id === id))
    .map((each) => each.title).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  return users.length ? `Used as a block in ${users.join(", ")}` : "";
}
