// What the Templates area's dashboard says about templates: the text templates in the tree and
// their first lines. Pure.
//
//   textTemplatesIn(tree)               every text template note (kind "template"), by title
//   previewLines(body, n = 2)           a text's first n lines with words, plain, one string
//   firstLine(body)                     the first of them
//   templatesAreaRefusal(tree, areaId, id)   the server's 409 for trashing or archiving the
//                                       Templates area while it holds text templates, or ""
//                                       (asked here first: a 409 is a failed load in the console)
import { titleKey } from "../notes/titles.js";

const byTitle = (a, b) => titleKey(a.title).localeCompare(titleKey(b.title)) || a.id - b.id;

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

export const TEMPLATES_LIVE_HERE = "Templates live here: move or delete them first";

export function templatesAreaRefusal(tree, areaId, id) {
  if (areaId === null || areaId === undefined || id !== areaId) return "";
  return tree.children(id).some((note) => note.kind === "template") ? TEMPLATES_LIVE_HERE : "";
}
