// A project's Phases strip on its dashboard (the main window, spec 078): one compact pill per
// phase, in date order, side by side on one line (they scroll sideways when they don't fit,
// never wrap). Each pill has the name, its state chip, its dates short ("9–20 Nov"), "Tasks
// done/total" and, only when it moved later, "+2 d" in danger; its tooltip keeps the full slip
// and the next milestone. The current phase's pill is lit. The pills are drawn inside one row of
// the sections' list (hub-panel.js): j and k reach the row, h and l move the cursor across its
// pills, Enter opens the phase's dashboard. No phases: "No phases yet".
//
//   phaseCardsNode(cards, cursor)   cards: plan/phase-state.js phaseCards; cursor: the pill the
//                                   row's cursor is on (its index)
//   markCardCursor(node, cursor)    moves the cursor without drawing the pills again
import { chip } from "../ui/chip.js";

export function phaseCardsNode(cards, cursor = 0) {
  if (!cards.length) return element("div", "phase-cards phase-cards--empty", "No phases yet");
  const box = element("div", "phase-cards");
  cards.forEach((card, index) => {
    const node = element("div", `phase-card phase-card--${card.state}${card.current ? " phase-card--current" : ""}`);
    node.dataset.card = String(index);
    node.title = card.tip ?? `${card.title}: Enter opens`;
    node.append(element("span", "phase-card__title", card.title), chip(card.chip.text, card.chip.tone),
      element("span", "phase-card__dates", card.short ?? card.dates), element("span", "phase-card__tasks", card.tasks));
    if (card.slipShort) node.append(element("span", "phase-card__slip phase-card__slip--later", card.slipShort));
    box.append(node);
  });
  markCardCursor(box, cursor);
  return box;
}

export function markCardCursor(node, cursor) {
  for (const card of node.querySelectorAll(".phase-card")) card.classList.toggle("phase-card--cursor", Number(card.dataset.card) === cursor);
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
