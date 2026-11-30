// A project's Scope Creep modal (spec 072): where its dates moved after the scope was
// finalized. It opens from the project's Gantt (the Scope Creep head button, c, or :scope),
// styled as the Date History modal (history-dialog.js): the summary line, then a card per
// phase or milestone, the biggest slip first. The words come from scope-creep-model.js.
//
//   openScopeCreepDialog(view, { returnFocus })   view: scopeCreepView(); a promise that
//                                                 settles once it closes; returnFocus: where the
//                                                 focus goes then (the chart), else back where
//                                                 it was
//   scopeCommand(app)                             :scope: the plan page's report; anywhere
//                                                 else refused
//
// Escape (ui-keys.js "dialog") or Close shuts it.
import { element, openModal, restoreFocus, uniqueId } from "../ui/dom.js";
import { uiAction } from "../ui/ui-keys.js";

export const SCOPE_REFUSAL = "E: Open a project's Gantt first";

/** Async, so a refusal is a rejection for app.guard. */
export async function scopeCommand(app) {
  const page = app.role === "main" && app.views?.shown === "plan" ? app.views.pages?.plan : null;
  if (!page?.scopeCreep) throw new Error(SCOPE_REFUSAL);
  return page.scopeCreep();
}

export function openScopeCreepDialog({ title, summary, empty, cards }, { returnFocus = null } = {}) {
  return new Promise((resolve) => {
    const before = document.activeElement;
    const dialog = element("dialog", "dialog history-dialog scope-creep-dialog");
    const heading = element("h2", "dialog__title", title);
    heading.id = uniqueId("scope-creep-title");
    dialog.setAttribute("aria-labelledby", heading.id);
    const body = element("div", "scope-creep-dialog__body");
    if (summary) body.append(element("p", "scope-creep-dialog__summary", summary));
    if (empty) body.append(element("p", "history-dialog__empty", empty));
    for (const each of cards) body.append(cardNode(each));
    const close = element("button", "dialog__button", "Close");
    close.type = "button";
    const buttons = element("div", "dialog__buttons");
    buttons.append(close);
    dialog.append(heading, body, buttons);
    document.body.append(dialog);

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      dialog.close();
      dialog.remove();
      if (returnFocus) returnFocus();
      else restoreFocus(before);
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

/** A phase's or milestone's card: title and kind, its slip badge, its spans, its moves. */
function cardNode({ id, title, kind, badge, tone, spans, rows }) {
  const node = element("section", "scope-creep-dialog__card");
  node.dataset.noteId = String(id);
  const head = element("div", "scope-creep-dialog__head");
  const name = element("h3", "scope-creep-dialog__title", title);
  head.append(name, element("span", "scope-creep-dialog__kind", kind),
    element("span", `badge badge--${tone} scope-creep-dialog__slip`, badge));
  const list = element("ol", "history-dialog__list scope-creep-dialog__moves");
  for (const row of rows) {
    const item = element("li", "history-dialog__move");
    item.append(element("span", "history-dialog__day", row.day), element("span", "history-dialog__what", row.what),
      element("span", "history-dialog__why", row.why));
    list.append(item);
  }
  node.append(head, element("p", "scope-creep-dialog__spans", spans), list);
  return node;
}
