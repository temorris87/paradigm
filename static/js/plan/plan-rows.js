// The rows a Gantt chart (static/js/gantt/) draws for a project, an area and a plan template.
// Pure.
//
//   projectRows(tree, plan, projectId, today)   a bar per phase (its milestones on it), then a
//                                               "Milestones" row for the project's own
//   projectChartRows(tree, plan, note, today, { archived })  projectRows for the Plan page,
//                                               with a second line under a phase's label
//                                               (done, or the slack before the due date) and
//                                               the due date on the Milestones row
//   areaRows(tree, plan, areaId, today)         a bar per live project: the span of its plan
//   templateRows(template, templates)           a template's phases, blocks and milestones, in
//                                               working days from 0 (the chart's "offsets"
//                                               mode); a block (kind "block", badge "Block")
//                                               is followed by its template's rows, shifted to
//                                               its day, kind "inner" and readOnly
// Row keys: "phase:ID", "milestones:ID", "project:ID", "item:ID", "items:ID"; a block's rows
// "item:ID>TEMPLATE:ITEM" (deeper blocks add another ">TEMPLATE:ITEM").
import { projectsIn } from "../hubs/hub-areas.js";
import { templateDays } from "../templates/templates-model.js";
import { dayNumber, daysBetween, milestonesOf, phasesOf, projectSpan, projectSlipping, shortDay, slipOf, slipText } from "./plan-model.js";

function mark(plan, { note, milestone }, today, draggable) {
  const slip = slipOf(plan, note.id);
  const done = Boolean(milestone.done_day);
  return {
    key: `milestone:${note.id}`, id: note.id, label: note.title, at: dayNumber(milestone.day), done, draggable,
    late: !done && (milestone.day < today || slip.keepsSlipping),
    detail: [shortDay(milestone.day, today), done ? `reached ${shortDay(milestone.done_day, today)}` : "", slipText(slip)].filter(Boolean).join(" · "),
  };
}

export function projectRows(tree, plan, projectId, today, { draggable = true } = {}) {
  const milestones = milestonesOf(tree, plan, projectId);
  const rows = phasesOf(tree, plan, projectId).map(({ note, phase }) => {
    const slip = slipOf(plan, note.id);
    return {
      key: `phase:${note.id}`, id: note.id, kind: "phase", label: note.title, draggable,
      start: dayNumber(phase.start), end: dayNumber(phase.end),
      baseline: { start: dayNumber(phase.baseline_start), end: dayNumber(phase.baseline_end) },
      badge: slip.moves ? `${slipText(slip)}${slip.keepsSlipping ? " · keeps slipping" : ""}` : "",
      late: slip.keepsSlipping,
      detail: `${shortDay(phase.start, today)} → ${shortDay(phase.end, today)}`,
      marks: milestones.filter((entry) => entry.phase?.id === note.id).map((entry) => mark(plan, entry, today, draggable)),
    };
  });
  const own = milestones.filter((entry) => entry.phase === null);
  if (own.length) {
    rows.push({ key: `milestones:${projectId}`, id: projectId, kind: "milestone", label: "Milestones", start: NaN, end: NaN,
      marks: own.map((entry) => mark(plan, entry, today, draggable)) });
  }
  return rows;
}

/** The Plan page's rows. A phase's slip is its badge (slipText, as everywhere): the second
 * line says only what the badge doesn't, so a moved phase never shows its slip twice. */
export function projectChartRows(tree, plan, note, today, { archived = false } = {}) {
  const rows = projectRows(tree, plan, note.id, today, { draggable: !archived });
  const phases = rows.filter((row) => row.kind === "phase");
  const lastPhase = phases[phases.length - 1];
  for (const row of phases) {
    const phase = plan.phase(row.id);
    if (phase.end < today) Object.assign(row, { note: "done", noteTone: "done" });
    if (row === lastPhase && note.due && phase.end <= note.due && phase.end >= today) {
      const slack = daysBetween(phase.end, note.due);
      Object.assign(row, { note: `${slack} d of slack left`, noteTone: slack <= 3 ? "warn" : "dim" });
    }
  }
  if (note.due) {
    const due = { key: `due:${note.id}`, id: note.id, label: "Due", at: dayNumber(note.due), done: false, draggable: false, late: note.due < today,
      detail: `due ${shortDay(note.due, today)}` };
    const own = rows.find((row) => row.kind === "milestone");
    if (own) own.marks = [...own.marks, due];
    else rows.push({ key: `milestones:${note.id}`, id: note.id, kind: "milestone", label: "Milestones", start: NaN, end: NaN, marks: [due] });
  }
  return rows;
}

export function areaRows(tree, plan, areaId, today) {
  return projectsIn(tree, areaId).map((project) => {
    const span = projectSpan(tree, plan, project.id);
    const slipping = projectSlipping(tree, plan, project.id);
    return {
      key: `project:${project.id}`, id: project.id, kind: "project", label: project.title, draggable: false,
      start: span ? dayNumber(span.start) : NaN, end: span ? dayNumber(span.end) : NaN,
      muted: project.status === "on_hold",
      late: slipping,
      badge: [project.status === "on_hold" ? "on hold" : "", slipping ? "keeps slipping" : "", span ? "" : "no plan yet"].filter(Boolean).join(" · "),
      detail: span ? `${shortDay(span.start, today)} → ${shortDay(span.end, today)}` : "",
      marks: milestonesOf(tree, plan, project.id).map((entry) => mark(plan, entry, today, false)),
    };
  });
}

export function templateRows(template, templates = []) {
  return [...itemRows(template, templates, { at: 0, inner: null, seen: new Set([template.id]) })];
}

/** A template's rows from day `at`: its own (inner null) can be dragged and opened; a block's
 * (inner: the block's key) are drawn faint and read-only under it. */
function* itemRows(template, templates, { at, inner, seen }) {
  const milestones = template.items.filter((item) => item.kind === "milestone");
  const spans = template.items.filter((item) => item.kind === "phase" || item.kind === "block")
    .sort((a, b) => a.start - b.start || a.id - b.id);
  const own = inner === null;
  const key = (item) => (own ? `item:${item.id}` : `${inner}:${item.id}`);
  const markOf = (item) => ({ key: key(item), id: own ? item.id : null, label: item.title, at: at + item.start, done: false,
    draggable: own, detail: [`day ${at + item.start}`, item.note_template_title ? `📄 ${item.note_template_title}` : ""].filter(Boolean).join(" · ") });
  for (const item of spans) {
    if (item.kind === "phase") {
      yield {
        key: key(item), id: own ? item.id : null, kind: own ? "phase" : "inner", label: item.title, draggable: own, readOnly: !own,
        start: at + item.start, end: at + item.end,
        detail: `days ${at + item.start}–${at + item.end}${item.tasks.length ? ` · ${item.tasks.length} tasks` : ""}`,
        ...(item.note_template_title ? { note: `📄 ${item.note_template_title}`, noteTone: "dim" } : {}),
        marks: milestones.filter((each) => each.phase_id === item.id).map(markOf),
      };
      continue;
    }
    const block = templates.find((each) => each.id === item.block_template_id) ?? null;
    const length = Math.max(block && !seen.has(block.id) ? templateDays(block, templates, new Set([...seen, block.id])) : 0, 1);
    const title = item.block_title ?? block?.title ?? "A missing template";
    yield {
      key: key(item), id: own ? item.id : null, kind: own ? "block" : "inner", block: true, label: title, badge: "Block",
      draggable: own, readOnly: !own, start: at + item.start, end: at + item.start + length - 1,
      detail: `Block · days ${at + item.start}–${at + item.start + length - 1} · ${title}`, marks: [],
    };
    if (block && !seen.has(block.id)) {
      yield* itemRows(block, templates, { at: at + item.start, inner: `${key(item)}>${block.id}`, seen: new Set([...seen, block.id]) });
    }
  }
  const loose = milestones.filter((each) => !spans.some((span) => span.kind === "phase" && span.id === each.phase_id));
  if (loose.length) {
    yield { key: own ? `items:${template.id}` : `${inner}:milestones`, id: own ? template.id : null, kind: own ? "milestone" : "inner",
      readOnly: !own, label: "Milestones", start: NaN, end: NaN, marks: loose.map(markOf) };
  }
}

/** Weekdays from one day to another, both counted (at least 1). */
export function weekdaysBetween(start, end) {
  let count = 0;
  for (let n = dayNumber(start); n <= dayNumber(end); n += 1) {
    const weekday = new Date(n * 86400000).getUTCDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
  }
  return Math.max(1, count);
}

/** The dashboard's Plan strip: a project's phases side by side, each as wide as its working
 * days: done, current (late: it ends past its baseline) or to come, and where today falls
 * (null: outside the plan). Null when it has no phases. */
export function planStrip(tree, plan, projectId, today) {
  const phases = phasesOf(tree, plan, projectId);
  if (!phases.length) return null;
  const milestones = milestonesOf(tree, plan, projectId);
  const segments = phases.map(({ note, phase }) => {
    const slip = slipOf(plan, note.id);
    const state = phase.end < today ? "done" : phase.start <= today ? "current" : "future";
    const late = state !== "done" && slip.days > 0;
    const marked = milestones.some((entry) => entry.phase?.id === note.id && !entry.milestone.done_day);
    const label = state === "done" ? `${note.title} ✓` : late ? `${note.title} · ${slip.moves ? slipText(slip) : `+${slip.days} d`}` : `${note.title}${marked ? " ◆" : ""}`;
    return { id: note.id, title: note.title, label, state, late, start: phase.start, end: phase.end,
      days: weekdaysBetween(phase.start, phase.end) };
  });
  const total = segments.reduce((sum, segment) => sum + segment.days, 0);
  let before = 0;
  let todayAt = null;
  for (const segment of segments) {
    if (today < segment.start && todayAt === null && before > 0) todayAt = before / total;
    if (today >= segment.start && today <= segment.end) {
      const into = today === segment.start ? 0 : weekdaysBetween(segment.start, today) - 0.5;
      todayAt = (before + Math.min(into, segment.days)) / total;
    }
    before += segment.days;
  }
  return { segments, total, todayAt };
}

/** An area's Portfolio: a bar per live project over the span of all their plans, in parts of
 * one (left, width), late when it keeps slipping, muted when on hold. */
export function portfolioBars(tree, plan, areaId, today) {
  const rows = areaRows(tree, plan, areaId, today);
  const spans = rows.filter((row) => !Number.isNaN(row.start));
  if (!spans.length) return rows.map((row) => ({ ...row, left: 0, width: 0 }));
  const first = Math.min(...spans.map((row) => row.start), dayNumber(today));
  const last = Math.max(...spans.map((row) => row.end), dayNumber(today));
  const length = Math.max(1, last - first + 1);
  return rows.map((row) => Number.isNaN(row.start) ? { ...row, left: 0, width: 0, today: (dayNumber(today) - first) / length }
    : { ...row, left: (row.start - first) / length, width: (row.end - row.start + 1) / length, today: (dayNumber(today) - first) / length });
}
