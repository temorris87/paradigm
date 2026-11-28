// The Live page's context column (spec 049; Figma "Share · Live with a context column"): what
// the meeting watching the screen share needs beside the note, in place of the sidebar. The
// kind and title, the hub with its health, a meeting's facts, and ON THIS NOTE:
// the note's headings, the one the note window's cursor is under marked. Pure.
//
//   headingsOf(text, maxLevel?)   [{ level, text, id, line }]: H1..H3 (TOC_MAX_LEVEL) in order;
//                                 id the renderer's own (markdown/slug.js, without the page's
//                                 prefix), so a click finds the heading Live drew; a "#" line
//                                 in a code fence is code, not a heading
//   tocEntries(fields, { meeting })  [{ key, field, depth, text, line, id, index }]: a meeting's
//                                 fields first as top-level entries (line -1, id null), their
//                                 headings inside them, then "Agreed in this meeting" (key
//                                 AGREED_KEY, field null); a note's headings alone. depth 0
//                                 for the shallowest heading listed, so H3 indents under H2;
//                                 index: the heading's place among the field's listed ones
//   currentEntry(entries, field, line)   the key of the entry the cursor (field, line) is
//                                 under, or null (above a note's first heading)
//   kindLabel(kind)               "Meeting", "Project", "Note" (no kind)... (the CSS caps it)
//   hubLine(tree, statusLogs, id, today)   { id, title, key, word } (key: a health--
//                                 class; word "on track", "no status yet"), or null: no hub
//   meetingFacts(record, names)   [{ label?, text }]: "Wed 2 Dec · 13:00–14:00", With names
//   liveContext(state, { tree, meetings, statusLogs, today })   { kind, title, hub, facts, toc }
import { parseMarkdown } from "../markdown/index.js";
import { plainText } from "../markdown/render.js";
import { attendeesOf } from "../meetings/meetings-model.js";
import { hubOf } from "../notes/hub-groups.js";
import { StatusLogs, healthOf } from "../status/status-model.js";
import { dayText, timeSpan } from "../ui/dates.js";

export const TOC_MAX_LEVEL = 3;
export const AGREED_KEY = "agreed";
export const AGREED_TEXT = "Agreed in this meeting";

const KIND_LABELS = {
  meeting: "Meeting", project: "Project", area: "Area", resource: "Resource", person: "Person",
  template: "Template", decision: "Decision", question: "Question", phase: "Phase", milestone: "Milestone",
};

export function headingsOf(text, maxLevel = TOC_MAX_LEVEL) {
  const found = [];
  const walk = (blocks) => {
    for (const block of blocks) {
      // Every heading counts for the ids (the renderer numbers repeats -1, -2 in order), but
      // only H1..maxLevel are listed.
      if (block.type === "heading" && block.level <= maxLevel) {
        found.push({ level: block.level, text: plainText(block.inlines).trim() || "(untitled)", id: block.id, line: block.startLine });
      }
      walk(block.children ?? []);
    }
  };
  walk(parseMarkdown(String(text ?? "")).blocks);
  return found;
}

export function tocEntries(fields, { meeting = false } = {}) {
  const entries = [];
  for (const field of fields ?? []) {
    const headings = headingsOf(field.text);
    const top = Math.min(...headings.map((heading) => heading.level));
    const under = meeting ? 1 : 0;
    if (meeting) entries.push({ key: `field:${field.name}`, field: field.name, depth: 0, text: field.label || field.name, line: -1, id: null });
    headings.forEach((heading, index) => {
      entries.push({ key: `${field.name}:${heading.id}`, field: field.name, depth: under + heading.level - top,
        text: heading.text, line: heading.line, id: heading.id, index });
    });
  }
  if (meeting) entries.push({ key: AGREED_KEY, field: null, depth: 0, text: AGREED_TEXT, line: null, id: null });
  return entries;
}

export function currentEntry(entries, field, line) {
  let current = null;
  for (const entry of entries) {
    if (entry.field !== field || entry.line === null) continue;
    if (entry.line <= line) current = entry.key;
  }
  return current;
}

export function kindLabel(kind) {
  return KIND_LABELS[kind] ?? "Note";
}

export function hubLine(tree, statusLogs, id, today) {
  if (!tree?.has?.(id)) return null;
  const hub = hubOf(tree, id);
  if (!hub) return null;
  const health = healthOf(statusLogs ?? new StatusLogs(), hub, today);
  const word = health.key === "none" ? "no status yet" : health.label.toLowerCase();
  return { id: hub.id, title: hub.title, key: health.key, word };
}

export function meetingFacts(record, names = []) {
  const facts = [];
  const when = [record?.day ? dayText(record.day) : "", timeSpan(record?.time ?? "", record?.end_time ?? "")].filter(Boolean);
  if (when.length) facts.push({ text: when.join(" · ") });
  if (names.length) facts.push({ label: "With", text: names.join(", ") });
  return facts;
}

export function liveContext(state, { tree = null, meetings = null, statusLogs = null, today = new Date() } = {}) {
  const meeting = state.kind === "meeting";
  let facts = [];
  if (meeting && meetings && tree) {
    const names = attendeesOf(tree, meetings, state.id).map((person) => person.title);
    facts = meetingFacts(meetings.get(state.id), names);
  }
  return {
    kind: kindLabel(state.kind),
    title: state.title ?? "",
    hub: hubLine(tree, statusLogs, state.id, today),
    facts,
    toc: tocEntries(state.fields ?? [], { meeting }),
  };
}
