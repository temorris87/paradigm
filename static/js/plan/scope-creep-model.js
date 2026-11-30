// A project's Scope Creep report (spec 072), as the modal shows it: the summary line, then a
// card per phase or milestone that moved after the scope was finalized, the biggest slip first.
// The server (GET /api/plan/scope-creep) counts the working days; this only words them.
//
//   scopeCreepView(report, today)   { title, summary, empty, cards: [{ id, title, kind, badge,
//                                   tone, spans, rows: [{ day, what, why }] }] } (pure);
//                                   empty: the one sentence shown in place of the cards ("" when
//                                   there are cards)
//   scopeSummary(report, today)     "Scope finalized Mon 9 Nov. Since then 3 dates moved, 4
//                                   times. Work ends 6 working days later than first planned."
//   slipBadge(days)                 { text: "+6 d" | "−2 d" | "0 d", tone: "danger" | "neutral" }
import { dayText, localDayOf } from "../ui/dates.js";

export const NOT_FINAL_TEXT = "Turn on Scope Finalized to start counting moves.";
export const WORKED_OUT_TEXT = "Worked out from its tasks";

const FIELDS = { start: "Start", end: "End", day: "Day" };
const KINDS = { phase: "Phase", milestone: "Milestone" };

export function scopeCreepView(report, today) {
  const title = `Scope Creep · ${report?.project_title ?? ""}`;
  const finalDay = report?.scope_final_day ?? "";
  if (!finalDay) return { title, summary: "", empty: NOT_FINAL_TEXT, cards: [] };
  const items = report.items ?? [];
  if (!items.length) {
    return { title, summary: "", empty: `Nothing has moved since the scope was finalized on ${dayText(finalDay, { today })}.`, cards: [] };
  }
  const cards = [...items].sort(bySlip).map((item) => card(item, today));
  return { title, summary: scopeSummary(report, today), empty: "", cards };
}

export function scopeSummary(report, today) {
  const moved = report.moved_count ?? 0;
  const moves = report.move_count ?? 0;
  return `Scope finalized ${dayText(report.scope_final_day, { today })}. `
    + `Since then ${plural(moved, "date")} moved, ${plural(moves, "time")}. ${endText(report.end_slip_days ?? 0)}`;
}

/** "Work ends 6 working days later than first planned." / "Work ends on time." / "… 2 working days early." */
function endText(days) {
  if (days > 0) return `Work ends ${plural(days, "working day")} later than first planned.`;
  if (days < 0) return `Work ends ${plural(-days, "working day")} early.`;
  return "Work ends on time.";
}

export function slipBadge(days) {
  if (days > 0) return { text: `+${days} d`, tone: "danger" };
  // A true minus sign, as the design has it.
  if (days < 0) return { text: `−${-days} d`, tone: "neutral" };
  return { text: "0 d", tone: "neutral" };
}

function card(item, today) {
  const badge = slipBadge(item.slip_days ?? 0);
  return {
    id: item.note_id,
    title: item.title ?? "",
    kind: KINDS[item.kind] ?? "Phase",
    badge: badge.text,
    tone: badge.tone,
    spans: `First planned ${span(item.baseline_start, item.baseline_end, today)} · now ${span(item.start, item.end, today)}`,
    // Newest first; the server's order is not relied on.
    rows: [...(item.changes ?? [])].sort((a, b) => String(b.changed_at).localeCompare(String(a.changed_at)))
      .map((change) => row(change, today)),
  };
}

/** The same row shape as Date History (history-dialog.js): day, "End +4 d → Thu 10 Dec", why. */
function row(change, today) {
  const shift = change.delta_days ?? 0;
  // A true minus, so a row and its card's slip badge read the same.
  const signed = shift > 0 ? `+${shift}` : shift < 0 ? `−${-shift}` : "0";
  return {
    day: plainDay(localDayOf(change.changed_at), today),
    what: `${FIELDS[change.field] ?? "Day"} ${signed} d → ${dayText(change.new, { today })}`,
    why: change.worked_out ? WORKED_OUT_TEXT : change.reason || "no reason given",
  };
}

/** The biggest slip first; ties in title order. */
function bySlip(a, b) {
  return (b.slip_days ?? 0) - (a.slip_days ?? 0) || String(a.title ?? "").localeCompare(String(b.title ?? ""));
}

/** "23 Nov – 4 Dec", or one day when it starts and ends on it (a milestone). */
function span(start, end, today) {
  return !end || start === end ? plainDay(start ?? "", today) : `${plainDay(start, today)} – ${plainDay(end, today)}`;
}

function plainDay(day, today) {
  return dayText(day, { today, weekday: false });
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}
