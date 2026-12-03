// A backlink's row on a person's dashboard: the one line of text around the @mention or link,
// and the kind word on its meta line. Pure.
//
//   contextLine(text, { needle = "@", max = 160 })   the first line of text (a mention's
//                       context: its line and those indented under it) as plain words: list,
//                       quote and heading marks off, [[links]], **bold** and `code` unwrapped,
//                       spaces collapsed; longer than max, cut to a window around the needle
//                       (case ignored) with "…" where it was cut
//   linkLine({ body, agenda }, targets)   { field, line, text } of the first line (agenda,
//                       then body) holding a [[link]] to one of targets (its link texts): its
//                       field ("agenda" | "body"), its 0-based line there (where opening the
//                       backlink puts the cursor) and its context line, trimmed around that
//                       link; null when none does (or the text is not loaded)
//   kindLabel(note)     "Meeting", "Decision", "Project"...; "Note" for a plain note
const LEADS = [
  /^#{1,6}\s+/, // a heading
  /^(?:>\s*)+/, // a quote
  /^(?:[-*+]|\d+[.)])\s+/, // a list item
  /^\[[ xX]\]\s+/, // its box
];
const KINDS = { meeting: "Meeting", decision: "Decision", question: "Question", phase: "Phase", milestone: "Milestone",
  project: "Project", area: "Area", resource: "Resource", person: "Person", template: "Template" };
const ELLIPSIS = "…";

export function contextLine(text, { needle = "@", max = 160 } = {}) {
  const line = plainWords(String(text ?? "").split("\n")[0]);
  if (line.length <= max) return line;
  const at = Math.max(0, line.toLowerCase().indexOf(String(needle).toLowerCase()));
  // The needle a third of the way in, so the words before it read as its lead-in.
  let start = Math.max(0, Math.min(at - Math.floor(max / 3), line.length - max));
  let end = start + max;
  if (start > 0) start = wordStart(line, start);
  if (end < line.length) end = wordEnd(line, end, start);
  return `${start > 0 ? ELLIPSIS : ""}${line.slice(start, end).trim()}${end < line.length ? ELLIPSIS : ""}`;
}

export function linkLine(texts, targets) {
  const wanted = (targets ?? []).map((target) => String(target).toLowerCase()).filter(Boolean);
  for (const field of ["agenda", "body"]) {
    const lines = String(texts?.[field] ?? "").split("\n");
    for (const [line, words] of lines.entries()) {
      const target = linkTargetsOn(words).find((each) => wanted.includes(each.toLowerCase()));
      // Its words, as the line reads once [[links]] are unwrapped.
      if (target !== undefined) return { field, line, text: contextLine(words, { needle: target }) };
    }
  }
  return null;
}

/** The [[link]] texts on one line as links.js stores them: no "#heading", no "|label". */
function linkTargetsOn(line) {
  return [...line.matchAll(/\[\[([^\]|]*)(?:\|[^\]]*)?\]\]/g)].map((match) => match[1].split("#")[0].trim());
}

export function kindLabel(note) {
  return KINDS[note?.kind] ?? "Note";
}

function plainWords(line) {
  let text = line.trim();
  for (const lead of LEADS) text = text.replace(lead, "");
  return text
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2")
    .replace(/\[\[([^\]]*)\]\]/g, (_, target) => target.split("#")[0])
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|`)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The start of the word at index, moved on past it when the cut falls inside one. */
function wordStart(line, index) {
  const space = line.indexOf(" ", index - 1);
  return space >= 0 && space - index < 20 ? space + 1 : index;
}

/** The end of the word before index, when a space falls a little before it. */
function wordEnd(line, index, start) {
  const space = line.lastIndexOf(" ", index);
  return space > start && index - space < 20 ? space : index;
}
