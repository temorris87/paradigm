// A phase's or milestone's "Date History" (spec 062): its date changes newest first, each with
// its day, what moved and why, then where it was first planned. It opens in a modal from a
// plan's chart (t, or a click on the bar or diamond).
//
//   dateHistory(tree, plan, id, today)   { title, rows: [{ day, what, why }], baseline, notice }, or
//                                        null when id is neither a phase nor a milestone (pure);
//                                        notice: "Scope not finalized…" while its project's
//                                        moves aren't logged (spec 061), else ""
//   openHistoryDialog(history)           the modal; a promise that settles once it closes
//
// Escape (ui-keys.js "dialog") or Close shuts it, and the focus goes back where it was (the
// chart, its row still chosen).
import { element, openModal, restoreFocus, uniqueId } from "../ui/dom.js";
import { uiAction } from "../ui/ui-keys.js";
import { dayText, localDayOf } from "../ui/dates.js";
import { movesLogged } from "./plan-model.js";
import { SCOPE_NOT_FINAL } from "./plan-commands.js";

const FIELDS = { start: "Start", end: "End", day: "Day" };

export function dateHistory(tree, plan, id, today) {
  const phase = plan.phase(id);
  const milestone = plan.milestone(id);
  if (!phase && !milestone) return null;
  const rows = [...plan.changesOf(id)].reverse().map((change) => {
    // Working days, as the Scope Creep report and the Gantt's row label count them.
    const shift = plan.workingDaysBetween(change.old, change.new);
    return {
      day: plainDay(localDayOf(change.changed_at), today),
      what: `${FIELDS[change.field] ?? "Day"} ${shift > 0 ? "+" : ""}${shift} d → ${dayText(change.new, { today })}`,
      why: change.reason || "no reason given",
    };
  });
  const first = phase ? `${plainDay(phase.baseline_start, today)} – ${plainDay(phase.baseline_end, today)}`
    : plainDay(milestone.baseline_day ?? "", today);
  return { title: `${tree.get(id)?.title ?? ""} · Date History`, rows, baseline: `First planned ${first} · the baseline`,
    notice: movesLogged(tree, plan, id) ? "" : SCOPE_NOT_FINAL };
}

/** "2 Dec" (and the year when it isn't this year's). */
function plainDay(day, today) {
  return dayText(day, { today, weekday: false });
}

export function openHistoryDialog({ title, rows, baseline, notice = "" }) {
  return new Promise((resolve) => {
    const before = document.activeElement;
    const dialog = element("dialog", "dialog history-dialog");
    const heading = element("h2", "dialog__title", title);
    heading.id = uniqueId("history-title");
    dialog.setAttribute("aria-labelledby", heading.id);
    const list = element("ol", "history-dialog__list");
    // Before the scope is finalized nothing is logged, so it says why instead of "No date changes".
    if (notice) list.append(element("li", "history-dialog__empty", notice));
    else if (!rows.length) list.append(element("li", "history-dialog__empty", "No date changes yet."));
    for (const row of rows) {
      const item = element("li", "history-dialog__move");
      item.append(element("span", "history-dialog__day", row.day), element("span", "history-dialog__what", row.what),
        element("span", "history-dialog__why", row.why));
      list.append(item);
    }
    // Not finalized, the baseline only follows the dates, so there is no "first planned" to show.
    if (!notice) list.append(element("li", "history-dialog__baseline", baseline));
    const close = element("button", "dialog__button", "Close");
    close.type = "button";
    const buttons = element("div", "dialog__buttons");
    buttons.append(close);
    dialog.append(heading, list, buttons);
    document.body.append(dialog);

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      dialog.close();
      dialog.remove();
      restoreFocus(before);
      resolve();
    };
    close.addEventListener("click", finish);
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish();
    });
    dialog.addEventListener("keydown", (event) => {
      if (uiAction(event, "dialog") !== "close") return;
      event.preventDefault();
      event.stopPropagation();
      finish();
    });
    openModal(dialog, close);
  });
}
