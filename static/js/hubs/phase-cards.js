// A project's Phases row on its dashboard (the main window): one card per phase, in date
// order, side by side (they wrap when narrow). Each card has the name and its state chip, its
// dates, "Tasks done/total", the next milestone (or the last one reached) and its slip, faint
// (danger when it moved later). The current phase's card is lit. The cards are drawn inside
// one row of the sections' list (hub-panel.js): j and k reach the row, h and l move the
// cursor across its cards, Enter opens the phase's dashboard. No phases: "No phases yet".
//
//   phaseCardsNode(cards, cursor)   cards: plan/phase-state.js phaseCards; cursor: the card the
//                                   row's cursor is on (its index)
//   markCardCursor(node, cursor)    moves the cursor without drawing the cards again
import { chip } from "../ui/chip.js";

export function phaseCardsNode(cards, cursor = 0) {
  if (!cards.length) return element("div", "phase-cards phase-cards--empty", "No phases yet");
  const box = element("div", "phase-cards");
  cards.forEach((card, index) => {
    const node = element("div", `phase-card phase-card--${card.state}${card.current ? " phase-card--current" : ""}`);
    node.dataset.card = String(index);
    node.title = `${card.title}: open its dashboard (Enter)`;
    const head = element("div", "phase-card__head");
    head.append(element("span", "phase-card__title", card.title), chip(card.chip.text, card.chip.tone));
    node.append(head, element("div", "phase-card__dates", card.dates), element("div", "phase-card__tasks", card.tasks));
    if (card.milestone) node.append(element("div", `phase-card__milestone${card.milestone.done ? " phase-card__milestone--done" : ""}`, card.milestone.text));
    node.append(element("div", `phase-card__slip${card.slip.later ? " phase-card__slip--later" : ""}`, card.slip.text));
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
