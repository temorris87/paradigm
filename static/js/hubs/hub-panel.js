// The sections under a hub's text: each a heading (label, count, add button) and its rows,
// folded or not, every row drawn: on a dashboard the rows scroll inside their card, under its
// heading and tabs and over its footer (.hub__rows, spec 077). Sections with nothing in them
// share one quiet line at the foot of their lane. It draws what it is given and reports what
// the user asked for; HubPage decides the rest.
//
//   const panel = new HubPanel(sectionElement, { onRow(section, row), onToggle(section),
//     onExpand(section, row), onAdd(section), onMenu(section, button),
//     onRowAction(section, row, key), onHistory(tab), onTab(section, key),
//     onCommand(action), onLeave(), renderSnippet(markdown) -> html });
//     onExpand: z (or a click on its ▸) on a row that opens in place (row.expanded set)
//   panel.draw(sections)            one lane (the note window); h l cross its sections where
//                                   they sit side by side (a phase's Tasks and Milestones)
//   panel.draw({ wide, cards, act, know, emptyLine, foot, page, stops })  two lanes side by side (the main
//                                   window's dashboard), under the wide sections (full width)
//                                   and the cards (a row of equal columns, each a lane of its
//                                   own: a person's); emptyLine "foot": both lanes' empty
//                                   sections on one line under them; "none": each section shows
//                                   its own empty line, none on a Nothing yet line (a project's,
//                                   an area's and a phase's, spec 078); foot: a line of words under
//                                   everything (the Templates area's); page: the owner's kind, for
//                                   its page-specific keys (hub-keys.js). With cards, or stops
//                                   "sections", every section draws its own empty line, and Tab /
//                                   Shift+Tab move across the columns and down a column's sections
//                                   (a person's: Tasks, then To Raise, then the tabbed card).
//     each section: { key, label, detail, folded, rows, empty, add, addPlain, menu, main?, columns?, footer?,
//       caption?, reveal? }
//     main: the lane's main list card (hub__section--main): it takes the height the lane's
//     other cards leave (dashboard.css)
//     caption: a quiet line under its rows, never selected (a person's Backlinks); reveal: drawn
//     only once a row unfolds it, so with cards it is no Tab stop of its own
//     footer: { text, tab } a line under its rows with History ↗ (onHistory(tab)); a section
//     with no rows but a footer keeps its place for it; history: the tab its item on the empty
//     line opens (onHistory), for a section that has no rows of its own
//     add: the button's label or null (addPlain: without the "+"); menu: the label of a
//     "···" button after it (onMenu opens the menu under it) or null;
//     columns: a table's column names (its rows carry cells)
//     tabs: { chosen, counts, tabs? } a grouped task list's tabs (tasks/task-tabs.js) under its heading
//     (tabs: the list of them when not TASK_TABS: a person's, All first):
//     a click or < > runs onTab(section, key), then the cursor goes to the first row shown; a
//     section with tabs keeps its place when the chosen group has no rows (its empty line)
//     tools: [{ label, title, action }] more buttons in its heading, after its add button
//     (a project's Phases: Apply Plan Template…, Gantt); a click runs onCommand(action)
//     card: { key, chosen, tabs: [{ key, label, icon, count, tone }] } a tabbed card (spec 078,
//     hub__section--card): its heading is its tab row (no label or count), then the chosen tab's
//     add, menu and tools; the rest is the chosen tab's section. A click or < > anywhere in it
//     runs onTab(section, key), wrapping round; the cursor then goes to the tab's first row.
//     Folded (z on its heading), it does not step. It is always drawn, even with no rows.
//     strip: one row holding the label, the row's pills and the buttons (a project's Phases)
//   A row with cards (a project's Phases, hubs/phase-cards.js) is one option: h and l move the
//   cursor across its cards, Enter (or a click on a card) opens that card's phase: onRow(section,
//   { id: the card's id }).
//   panel.focus()
//   panel.reset()                  another note: the next draws start on its first task again,
//                                  its cards and lanes scrolled to the top
//
// The whole panel is one focus stop (Tab passes through it once): a listbox whose options are
// the headings and the rows, the active one shown with
// aria-activedescendant. The buttons are for the mouse (tabIndex -1); the keys do the same
// (hub-keys.js). A task group's subheading (a row with subheading set: "Late Tasks 2") is a
// line between the rows, not an option: j k and the rest pass over it (spec 057).
import { chip } from "../ui/chip.js";
import { columnTarget, laneColumns } from "../ui/column-target.js";
import { hubAction } from "./hub-keys.js";
import { survivorIndex } from "../ui/reselect.js";
import { restoreRowScrolls, revealInBox, saveRowScrolls } from "../ui/rows-scroll.js";
import { markCardCursor, phaseCardsNode } from "./phase-cards.js";
import { stepTab } from "../tasks/task-groups.js";
import { taskTabs } from "../tasks/task-tabs.js";

const MAX_DEPTH = 6;
// A section with nothing to draw: no rows, and no footer or tabs to keep it in its column.
// A rows box is known again after a redraw by its section, a lane (which scrolls when even its
// cards' floors don't fit: dashboard.css) by its class.
const SCROLL_BOXES = ".hub__rows, .hub__lane";
const rowsKey = (box) => box.dataset.section ?? `lane ${box.className}`;
const isEmpty = (section) => !section.rows.length && !section.footer && !section.tabs && !section.card;
const KEYS_OF = { remove: "x", role: "r", answer: "r", done: "Space", edit: "e", delegate: "d", takeBack: "d", history: "t" };

export class HubPanel {
  constructor(section, handlers) {
    this.section = section;
    this.handlers = handlers;
    this.sections = [];
    this.options = []; // [{ id, type: "heading" | "row" | "empty" | "footer", section, row? }]
    this.active = 0;
    // Until the user moves or acts, each draw selects the first task: the tasks may arrive
    // after the first draw, which would otherwise leave the heading selected for good.
    this.touched = false;
    this.fresh = false; // set by reset(): the next draw doesn't keep the old cards' scrolls
    this.list = element("div", "hub__list");
    this.list.setAttribute("role", "listbox");
    this.list.setAttribute("aria-label", "Sections");
    this.list.tabIndex = 0;
    this.list.id = "hub-list";
    section.replaceChildren(this.list);
    this.page = null;
    // The card the Phases row's cursor is on: { owner, index }; a new owner starts on its current card.
    this.cardCursor = null;
    this.list.addEventListener("keydown", (event) => {
      const action = hubAction(event, this.page);
      if (!action) return;
      // Tab past the first or last column leaves the panel, as Tab does anywhere.
      if ((action === "nextColumn" || action === "previousColumn") && this.columnTarget(action === "nextColumn" ? 1 : -1) < 0) return;
      event.preventDefault();
      event.stopPropagation();
      this.perform(action);
    });
    this.list.addEventListener("click", (event) => this.onClick(event));
  }

  draw(layout) {
    const hadFocus = this.hasFocus();
    const before = this.options;
    const was = this.active;
    // Another note's cards share their keys with this one's: its scrolls are not carried over.
    const scrolled = this.fresh ? new Map() : saveRowScrolls(this.list, SCROLL_BOXES, rowsKey);
    this.fresh = false;
    const cards = Array.isArray(layout) ? [] : layout.cards ?? [];
    // Each section a Tab stop of its own: with cards, or asked for (a person's page).
    const whole = cards.length > 0 || (!Array.isArray(layout) && layout.stops === "sections");
    this.page = Array.isArray(layout) ? null : layout.page ?? null;
    const lanes = Array.isArray(layout) ? [{ key: "page", label: "Sections", sections: layout }]
      : [...(layout.wide?.length ? [{ key: "wide", label: "Overview", sections: layout.wide }] : []),
        ...cards.map((section) => ({ key: "card", label: section.label, sections: [section], whole })),
        { key: "act", label: "To act on", sections: layout.act, whole }, { key: "know", label: "To look up", sections: layout.know, whole }];
    this.sections = lanes.flatMap((lane) => lane.sections);
    this.options = [];
    this.stop = -1; // the Tab stop being drawn: a lane, or with cards each section
    this.list.classList.toggle("hub__list--lanes", lanes.length > 1);
    this.list.classList.toggle("hub__list--cards", cards.length > 0);
    // At the foot: the lanes' empty sections share one line under them all.
    this.footEmpties = !Array.isArray(layout) && layout.emptyLine === "foot";
    // Each section its own empty line (a project's, an area's, a phase's).
    this.ownEmpties = !Array.isArray(layout) && layout.emptyLine === "none";
    const nodes = lanes.map((lane, index) => this.lane(lane, index));
    const empty = this.footEmpties ? this.sections.filter(isEmpty) : [];
    if (empty.length) {
      const line = this.empties(empty);
      line.classList.add("hub__empties--foot");
      nodes.push(line);
    }
    // A plain line under the lanes (the Templates area's): words, not an option.
    if (!Array.isArray(layout) && layout.foot) nodes.push(element("p", "hub__foot", layout.foot));
    this.list.replaceChildren(...nodes);
    restoreRowScrolls(this.list, SCROLL_BOXES, rowsKey, scrolled);
    const again = this.againIndex(before, was);
    // Untouched, the panel starts on the first task, the row most likely acted on.
    const first = this.touched ? -1
      : this.options.findIndex((option) => option.row?.task !== undefined && !option.row.addSubtask);
    this.active = Math.max(0, first >= 0 ? first : again);
    this.markActive();
    // Keys pressed while the panel redraws (its data arriving) moved the cursor in the old rows:
    // keep it in view in its card, never by scrolling the page.
    if (hadFocus && this.touched) revealInBox(this.list.querySelectorAll("[role=option]")[this.active], this.list);
    if (hadFocus) this.focus();
  }

  /**
   * The option to select again after a redraw: the same one; else, when its row went (a ticked
   * task leaving an open-tasks list), the next row of its section still there, or the one above
   * (a task's only tasks); else its section's first (a section that gained its first row or lost
   * its last swaps its empty item for a heading). A task ticked where done tasks stay (a Done
   * group) counts as gone: the cursor stays among the open tasks, as where it leaves the list.
   */
  againIndex(before, was) {
    const old = before[was];
    if (!old) return -1;
    const isTask = (option) => option.row?.task !== undefined && !option.row.addSubtask;
    const kin = (index) => before[index].type === "row" && before[index].section.key === old.section.key
      && (!isTask(old) || isTask(before[index]));
    const after = this.options.map((option) => option.id);
    const done = doneRows(this.options);
    const ticked = isTask(old) && !old.row.done && done.has(after.indexOf(old.id));
    const open = ticked ? after.map((id, index) => (done.has(index) ? null : id)) : after;
    const kept = survivorIndex(before.map((option) => option.id), was, open, kin);
    if (kept >= 0) return kept;
    const section = this.options.findIndex((option) => option.section.key === old.section.key);
    if (section >= 0 || !old.section.card) return section;
    // A tabbed card that switched tabs on its own (its last open question answered) is drawn as
    // another section: stay in the same card, on its first option.
    return this.options.findIndex((option) => option.section.card?.key === old.section.card.key);
  }

  lane(lane, index) {
    const node = element("div", `hub__lane hub__lane--${lane.key}`);
    node.setAttribute("role", "group");
    node.setAttribute("aria-label", lane.label);
    this.laneIndex = index;
    if (!lane.whole) this.stop += 1;
    // Empty, folded or not, a section is only a name on the lane's Nothing yet line (a lane
    // drawn whole keeps each section, with its own empty line).
    const empty = lane.whole || this.ownEmpties ? [] : lane.sections.filter(isEmpty);
    node.append(...lane.sections.filter((section) => !empty.includes(section)).map((section) => this.group(section, lane.whole)));
    if (empty.length && !this.footEmpties) node.append(this.empties(empty));
    return node;
  }

  /** The add button's tooltip, naming a where it presses it: on a person's page only Tasks' and To Raise's. */
  addTitle(section) {
    return this.page === "person" && !personAdds(section) ? section.add : `${section.add} (a)`;
  }

  /** The key a row's button names: on a person's page a topic's Raised is r, as the hint bar says. */
  actionKey(row, key) {
    return this.page === "person" && row.topic !== undefined && key === "done" ? "r" : KEYS_OF[key] ?? "";
  }

  /** "Nothing yet: Open questions + · Files + · Past meetings": the lane's empty sections on one line. */
  empties(sections) {
    const line = element("div", "hub__empties");
    line.append(element("span", "hub__empties-label", "Nothing yet:"));
    sections.forEach((section, index) => {
      // The foot's line: "Nothing yet: + Notes + Files Answered questions", no separators.
      if (index && !this.footEmpties) line.append(element("span", "hub__empties-separator", "·"));
      if (this.footEmpties) {
        const item = this.option(element("span", "hub__empty-item hub__empty-item--foot"), { type: "empty", section });
        item.title = section.empty;
        item.append(element("span", "hub__empty-label", section.add ? `+ ${section.label}` : section.label));
        line.append(item);
        return;
      }
      const item = this.option(element("span", "hub__empty-item"), { type: "empty", section });
      item.title = section.empty;
      item.append(element("span", "hub__empty-label", section.label));
      if (section.add) item.append(button("hub__empty-add", "+", this.addTitle(section), "add"));
      if (section.menu) item.append(menuButton("hub__empty-add", section));
      line.append(item);
    });
    return line;
  }

  group(section, whole = false) {
    // With cards, each section is a Tab stop; one a row unfolds goes with the row's.
    if (whole && !(section.reveal && this.stop >= 0)) this.stop += 1;
    if (section.strip && section.rows[0]?.cards) return this.strip(section);
    const group = element("div", `hub__section hub__section--${section.key}`);
    if (section.card) group.classList.add("hub__section--card", `hub__section--${section.card.key}`);
    if (section.main) group.classList.add("hub__section--main");
    if (section.folded) group.classList.add("hub__section--folded");
    group.setAttribute("role", "group");
    const heading = this.option(element("div", "hub__heading"), { type: "heading", section });
    heading.setAttribute("aria-expanded", String(!section.folded));
    heading.append(element("span", "hub__twisty", section.folded ? "▸" : "▾"));
    if (section.card) {
      // The tab row stands where a card's label and count sit; each tab carries its count.
      group.setAttribute("aria-label", section.card.tabs.find((tab) => tab.key === section.card.chosen)?.label ?? section.label);
      heading.append(taskTabs({ chosen: section.card.chosen, tabs: section.card.tabs,
        counts: Object.fromEntries(section.card.tabs.map((tab) => [tab.key, tab.count])),
        label: section.card.tabs.map((tab) => tab.label).join(", "), onChoose: (key) => this.chooseTab(section, key) }));
    } else {
      const label = element("span", "hub__label", section.label);
      label.id = `hub-heading-${section.key}`;
      group.setAttribute("aria-labelledby", label.id);
      heading.append(label, element("span", "hub__count", section.detail));
    }
    this.headingButtons(heading, section);
    group.append(heading);
    if (section.folded) return group;
    if (section.tabs) {
      group.append(taskTabs({ ...section.tabs, label: `${section.label}: task groups`, onChoose: (key) => this.chooseTab(section, key) }));
    }
    if (!section.rows.length && section.empty) {
      group.classList.add("hub__section--empty");
      const empty = element("div", "hub__empty", section.empty);
      group.append(empty);
    }
    if (section.columns && section.rows.length) group.classList.add("hub__section--table");
    if (section.columns && section.rows.length) {
      const head = element("div", "hub__columns");
      head.setAttribute("aria-hidden", "true");
      head.append(element("span", "hub__column hub__column--title", "Name"),
        ...section.columns.map((name) => element("span", "hub__column", name)));
      group.append(head);
    }
    // The rows alone scroll (a card on a dashboard): the heading, tabs, columns and footer stay.
    if (section.rows.length) {
      const rows = element("div", "hub__rows");
      rows.dataset.section = section.key;
      for (const row of section.rows) rows.append(row.subheading !== undefined ? subheading(row) : this.row(section, row));
      group.append(rows);
    }
    if (section.caption && section.rows.length) group.append(element("div", "hub__caption", section.caption));
    if (section.footer) {
      const foot = this.option(element("div", "hub__footer"), { type: "footer", section });
      const link = element("span", "hub__footer-link", "History ↗");
      link.dataset.action = "history";
      foot.append(element("span", "hub__footer-text", section.footer.text), link);
      group.append(foot);
    }
    return group;
  }

  /** A heading's buttons: its add, its "···" menu and its tools. */
  headingButtons(node, section) {
    if (section.add) node.append(button("hub__add", section.addPlain ? section.add : `+ ${section.add}`, this.addTitle(section), "add"));
    if (section.menu) node.append(menuButton("hub__add hub__menu", section));
    for (const tool of section.tools ?? []) {
      node.append(button(`hub__add hub__tool${tool.end ? " hub__tool--end" : ""}`, tool.label, tool.title, tool.action));
    }
  }

  /** A strip (a project's Phases): one option on one line, its label, its row's pills (h l
   * cross them), then its buttons on the right. No heading of its own, so nothing folds it. */
  strip(section) {
    const group = element("div", `hub__section hub__section--${section.key} hub__section--strip`);
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", section.label);
    const row = section.rows[0];
    const node = this.option(element("div", "hub__row hub__row--cards hub__strip"), { type: "row", section, row });
    node.append(element("span", "hub__label hub__strip-label", section.label), phaseCardsNode(row.cards, this.cardIndex(row)));
    const buttons = element("span", "hub__strip-buttons");
    this.headingButtons(buttons, section);
    node.append(buttons);
    group.append(node);
    return group;
  }

  row(section, row) {
    const classes = ["hub__row", `hub__row--depth-${Math.min(row.depth ?? 0, MAX_DEPTH)}`, row.muted && "hub__row--muted",
      row.late && "hub__row--late", row.addSubtask && "hub__row--add", row.date && "hub__row--dated", row.box && "hub__row--box",
      row.health && `hub__row--health health--${row.health}`, row.statusHistory && "hub__row--add", row.bar && "hub__row--bar",
      row.pre !== undefined && "hub__row--pre",
      (row.task !== undefined || row.addSubtask !== undefined) && "hub__row--task"];
    const node = this.option(element("div", classes.filter(Boolean).join(" ")), { type: "row", section, row });
    if (row.tip) node.title = row.tip;
    if (row.cards !== undefined) {
      node.classList.add("hub__row--cards");
      node.append(phaseCardsNode(row.cards, this.cardIndex(row)));
      return node;
    }
    if (row.doc !== undefined) {
      node.classList.add("hub__row--doc");
      const doc = element("div", "hub__doc md-doc");
      doc.innerHTML = this.handlers.renderSnippet?.(row.doc) ?? "";
      for (const link of doc.querySelectorAll("a")) link.tabIndex = -1;
      node.append(doc);
      return node;
    }
    const line = element("div", "hub__line");
    if (row.task !== undefined && row.depth === 0 && !row.addSubtask) {
      const twisty = element("span", "hub__twisty hub__twisty--task", row.expanded ? "▾" : "▸");
      if (row.expanded !== undefined) {
        twisty.dataset.action = "expand";
        twisty.title = row.expanded ? "Close it (z)" : "Its notes and subtasks here (z)";
      }
      line.append(twisty);
    }
    if (row.task !== undefined && !row.addSubtask) line.append(element("span", "hub__box", row.done ? "☑" : "☐"));
    if (row.bullet) line.append(element("span", "hub__box hub__bullet", row.bullet));
    if (row.pre !== undefined) {
      node.append(element("pre", "hub__pre", row.pre));
      return node;
    }
    // An empty lead keeps the column, so a card's titles line up under Next and Last.
    if (row.lead !== undefined) line.append(element("span", "hub__lead", row.lead));
    if (row.avatar !== undefined) line.append(element("span", "hub__avatar", row.avatar));
    if (row.chip?.lead) line.append(chip(row.chip.text, row.chip.tone));
    line.append(element("span", "hub__title", row.title));
    if (row.chip && !row.chip.lead) line.append(chip(row.chip.text, row.chip.tone));
    if (row.chips?.length) {
      const chips = element("span", "hub__chips");
      chips.append(...row.chips.map(({ text, tone }) => chip(text, tone)));
      line.append(chips);
    }
    if (row.bar) line.append(barOf(row.bar));
    if (section.columns && row.cells) {
      line.append(...row.cells.map((cell, index) => element("span", `hub__cell ${row.cellClasses?.[index] ?? ""}`.trim(), cell)));
    } else line.append(element("span", "hub__detail", row.detail ?? ""));
    // The date sits in a column of its own at the end, so a section's dates line up.
    if (!section.columns) line.append(element("span", "hub__date", row.date ?? ""));
    if (row.actions?.length) {
      const box = element("span", "hub__row-actions");
      for (const { key, label } of row.actions) box.append(button("hub__row-action", label, `${label} (${this.actionKey(row, key)})`, key));
      line.append(box);
    }
    node.append(line);
    if (row.meta) node.append(element("div", "hub__meta", row.meta));
    if (row.context) node.append(element("div", "hub__context", row.context));
    if (row.under?.text) node.append(element("div", `hub__under${row.under.mono ? " hub__under--mono" : ""}`, row.under.text));
    if (row.snippet) {
      const snippet = element("div", "hub__snippet md-doc");
      snippet.innerHTML = this.handlers.renderSnippet?.(row.snippet) ?? "";
      for (const link of snippet.querySelectorAll("a")) link.tabIndex = -1;
      node.append(snippet);
    }
    return node;
  }

  option(node, option) {
    const index = this.options.length;
    const rowId = option.row ? `${option.row.id}:${option.row.at?.line ?? ""}:${option.row.task ?? option.row.file ?? (option.row.folder !== undefined ? `folder${option.row.folder}` : undefined) ?? option.row.template ?? option.row.addSubtask ?? ""}${option.row.reveal ? ":reveal" : ""}${option.row.inert ? ":inert" : ""}` : "";
    this.options.push({ ...option, lane: this.laneIndex ?? 0, stop: Math.max(0, this.stop ?? 0), id: `${option.type}:${option.section.key}:${rowId}` });
    node.id = `hub-option-${index}`;
    node.dataset.index = String(index);
    node.setAttribute("role", "option");
    return node;
  }

  onClick(event) {
    const node = event.target.closest?.("[role=option]");
    if (!node) return;
    this.touched = true;
    // A link inside a snippet opens the row, like a click anywhere on it.
    if (event.target.closest("a")) event.preventDefault();
    const index = Number(node.dataset.index);
    this.active = index;
    this.markActive({ reveal: true });
    this.focus();
    const actionNode = event.target.closest("[data-action]");
    const action = actionNode?.dataset.action;
    const option = this.options[index];
    const card = event.target.closest("[data-card]");
    if (card && option.row?.cards) {
      this.moveCard(option.row, Number(card.dataset.card));
      return this.activate(option);
    }
    if (action === "add") return this.handlers.onAdd(option.section);
    if (action === "menu") return this.handlers.onMenu?.(option.section, actionNode);
    if (action === "expand") return this.handlers.onExpand?.(option.section, option.row);
    if (action === "history" && option.type === "footer") return this.handlers.onHistory?.(option.section.footer.tab);
    if (action && (option.type === "heading" || option.section.strip) && (option.section.tools ?? []).some((tool) => tool.action === action)) {
      return this.handlers.onCommand?.(action);
    }
    if (action) return this.handlers.onRowAction(option.section, option.row, action);
    return this.activate(option);
  }

  activate(option) {
    if (!option) return undefined;
    if (option.type === "heading") return this.handlers.onToggle(option.section);
    if (option.type === "empty" && option.section.history) return this.handlers.onHistory?.(option.section.history);
    if (option.type === "empty") return option.section.add ? this.handlers.onAdd(option.section) : undefined;
    if (option.type === "footer") return this.handlers.onHistory?.(option.section.footer.tab);
    if (option.row?.cards) {
      const card = option.row.cards[this.cardIndex(option.row)];
      return card ? this.handlers.onRow(option.section, { id: card.id, title: card.title, depth: 0 }) : undefined;
    }
    return this.handlers.onRow(option.section, option.row);
  }

  /** The card the cursor is on in a row of cards: the one last moved to, else the current one. */
  cardIndex(row) {
    if (this.cardCursor?.owner !== row.id) this.cardCursor = { owner: row.id, index: Math.max(0, row.cards.findIndex((card) => card.current)) };
    return Math.min(this.cardCursor.index, Math.max(0, row.cards.length - 1));
  }

  /** The cursor on another card of the row; false past either end (h and l then cross the lanes). */
  moveCard(row, index) {
    if (index < 0 || index >= row.cards.length) return false;
    this.cardCursor = { owner: row.id, index };
    const node = this.list.querySelector(`#hub-option-${this.active} .phase-cards`);
    if (node) markCardCursor(node, index);
    node?.querySelector(".phase-card--cursor")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    return true;
  }

  perform(action) {
    this.touched = true;
    const option = this.options[this.active];
    const last = this.options.length - 1;
    switch (action) {
      case "next": return this.moveTo(Math.min(this.active + 1, last));
      case "previous": return this.moveTo(Math.max(this.active - 1, 0));
      case "first": return this.moveTo(0);
      case "last": return this.moveTo(last);
      case "nextSection": return this.moveTo(this.headingIndex(1));
      case "previousSection": return this.moveTo(this.headingIndex(-1));
      case "nextLane":
        if (option?.row?.cards && this.moveCard(option.row, this.cardIndex(option.row) + 1)) return undefined;
        return this.moveTo(this.laneTarget(1));
      case "previousLane": {
        if (option?.row?.cards && this.moveCard(option.row, this.cardIndex(option.row) - 1)) return undefined;
        // No lane on the left (the leftmost, or one lane): h does nothing.
        const to = this.laneTarget(-1);
        return to === this.active ? undefined : this.moveTo(to);
      }
      case "open":
      case "openRow": return this.activate(option);
      case "nextColumn": return this.moveTo(this.columnTarget(1));
      case "previousColumn": return this.moveTo(this.columnTarget(-1));
      case "oneOnOne": return this.handlers.onCommand?.(action);
      // z on a person's task: snoozed to tomorrow; anywhere else there, z as everywhere.
      case "snooze": return option?.type === "row" && option.row.task !== undefined
        ? this.handlers.onRowAction(option.section, option.row, "snooze") : this.fold(option);
      // r on the person page: a topic is raised; any other row's second button (a hub's Role…).
      case "raised": return option?.row?.topic !== undefined ? this.rowAction(option, ["done"])
        : this.rowAction(option, ["role", "answer"]);
      case "nextTab":
      case "previousTab": {
        // A folded section draws no rows: a change there would be unseen, yet kept.
        if (!option || option.section.folded) return undefined;
        const step = action === "nextTab" ? 1 : -1;
        // Task tabs first (a Tasks section); else a tabbed card's tabs.
        if (option.section.tabs) return this.chooseTab(option.section, stepTab(option.section.tabs.chosen, step, option.section.tabs.tabs));
        const { card } = option.section;
        return card ? this.chooseTab(option.section, stepTab(card.chosen, step, card.tabs)) : undefined;
      }
      case "fold": return this.fold(option);
      // On a person's page: + Delegate on Tasks, a topic on To Raise, nothing on the tabbed card.
      case "add": return option?.section.add && (this.page !== "person" || personAdds(option.section))
        ? this.handlers.onAdd(option.section) : undefined;
      case "menu": return this.openMenu(option);
      case "remove": return this.rowAction(option, ["remove"]);
      case "second": return this.rowAction(option, ["role", "answer"]);
      case "toggle": return this.rowAction(option, ["done"]);
      // e edits the row (a task); anywhere else on a project's or a phase's page, its Outcome
      // (a line in the head, spec 075).
      case "edit": return this.editRowOrOutcome(option);
      case "delegate": return this.rowAction(option, ["delegate", "takeBack"]);
      case "history": return this.rowAction(option, ["history"]);
      case "logStatus":
      case "phaseDone":
      case "previousPhase":
      case "nextPhase":
      case "newTask":
      case "projectHistory":
      case "plan": return this.handlers.onCommand?.(action);
      case "editor": return this.handlers.onLeave();
      default: return undefined;
    }
  }

  /** A task tab chosen (a click, < >): the page redraws the section with that group, and the
   * cursor goes to its first row (its heading when it has none). */
  chooseTab(section, key) {
    this.touched = true;
    this.handlers.onTab?.(section, key);
    // A tabbed card is drawn again as its new tab's section: found by the card's key.
    const same = (option) => (section.card ? option.section.card?.key === section.card.key : option.section.key === section.key);
    const first = this.options.findIndex((option) => same(option) && option.type === "row");
    this.moveTo(first >= 0 ? first : this.options.findIndex(same));
    this.focus();
  }

  /** m: the section's "···" menu, opened under its button (the heading's, or the empty item's). */
  openMenu(option) {
    if (!option?.section.menu) return undefined;
    const anchor = [...this.list.querySelectorAll("[data-action=menu]")].find((node) => node.dataset.section === option.section.key);
    return anchor ? this.handlers.onMenu?.(option.section, anchor) : undefined;
  }

  /** z: a task row that opens in place opens or closes; anywhere else, the section folds. */
  fold(option) {
    if (!option || option.type === "empty" || option.section.strip) return undefined;
    if (option.type === "row" && option.row.expanded !== undefined) return this.handlers.onExpand?.(option.section, option.row);
    return this.handlers.onToggle(option.section);
  }

  editRowOrOutcome(option) {
    if (option?.row?.actions?.some((each) => each.key === "edit")) return this.rowAction(option, ["edit"]);
    return this.page === "project" || this.page === "phase" ? this.handlers.onCommand?.("editOutcome") : undefined;
  }

  rowAction(option, keys) {
    const action = option?.row?.actions?.find((each) => keys.includes(each.key));
    if (action) this.handlers.onRowAction(option.section, option.row, action.key);
  }

  /** The next (1) or previous (-1) heading; going back from inside a section first goes to
   * its own heading, as { does in Vim. */
  headingIndex(direction) {
    const headings = this.options.map((option, index) => (option.type === "heading" ? index : -1)).filter((index) => index >= 0);
    if (direction > 0) return headings.find((index) => index > this.active) ?? this.active;
    return headings.filter((index) => index < this.active).pop() ?? this.active;
  }

  /** Tab: the first row of the next (1) or previous (-1) stop, a lane or with cards a section
   * (its heading when it has none); -1 past the first or last. */
  columnTarget(direction) {
    const from = this.options[this.active];
    if (!from) return -1;
    const stop = from.stop + direction;
    const row = this.options.findIndex((option) => option.stop === stop && option.type === "row");
    return row >= 0 ? row : this.options.findIndex((option) => option.stop === stop);
  }

  /** h l, ← →: the option in the lane beside on screen, right (1) or left (-1), with any,
   * nearest the active one's height. */
  laneTarget(direction) {
    const nodes = [...this.list.querySelectorAll("[role=option]")];
    if (!nodes[this.active]) return this.active;
    const boxOf = this.boxOf();
    const boxes = [...new Set(nodes.map(boxOf))];
    const columns = laneColumns(boxes.map((box) => box.getBoundingClientRect()), boxes.indexOf(boxOf(nodes[this.active])));
    const rows = nodes.map((node) => ({ column: columns[boxes.indexOf(boxOf(node))], top: node.getBoundingClientRect().top }));
    return columnTarget(rows, this.active, direction);
  }

  /** What h and l cross: a dashboard's lanes; in one lane (the note window, a phase's page:
   * Tasks and Milestones side by side), its sections. A Nothing yet line outside them (a
   * project's, under both lanes) is a box of its own, beside nothing. */
  boxOf() {
    const lanes = this.list.querySelectorAll(":scope > .hub__lane").length > 1;
    return (node) => node.closest(lanes ? ".hub__lane" : ".hub__section") ?? node.closest(".hub__empties") ?? node;
  }

  moveTo(index, { reveal = true } = {}) {
    if (index < 0) return;
    this.active = index;
    this.markActive({ reveal });
  }

  /** Puts the cursor on a note's row in the Notes section, if it is listed there (open). */
  selectNote(id) {
    const index = this.options.findIndex((option) => option.type === "row" && option.section.key === "notes" && option.row.id === id);
    if (index < 0) return false;
    // Touched: the next draw keeps this row rather than going back to the first task.
    this.touched = true;
    // Not by a key or a click: the page opened with it stays at its top (spec 047).
    this.moveTo(index, { reveal: false });
    return true;
  }

  /** Only a move by a key or a click scrolls the row into view: a page's first draw or a redraw
   * leaves the page's scroll be (spec 047). */
  markActive({ reveal = false } = {}) {
    const nodes = this.list.querySelectorAll("[role=option]");
    nodes.forEach((node, index) => node.setAttribute("aria-selected", String(index === this.active)));
    const node = nodes[this.active];
    if (node) {
      this.list.setAttribute("aria-activedescendant", node.id);
      if (reveal) {
        node.scrollIntoView?.({ block: "nearest" });
        // On a card's first row, its rows go back to the top (what sits over that row shows).
        revealInBox(node, this.list);
      }
    } else {
      this.list.removeAttribute("aria-activedescendant");
    }
  }

  focus() {
    // The list sits below the page head; a plain focus() would scroll the head out of view.
    this.list.focus({ preventScroll: true });
  }

  reset() {
    this.touched = false;
    this.fresh = true;
    this.options = [];
    this.active = 0;
  }

  hasFocus() {
    return this.section.contains(document.activeElement);
  }
}

/** A Portfolio bar: where the project's plan sits in the span of them all, and today. */
function barOf({ left, width, today }) {
  const track = element("span", "hub__bar");
  const fill = element("span", "hub__bar-fill");
  // Inline style="" is refused by the CSP; CSSOM properties are not.
  fill.style.setProperty("--left", String(left));
  fill.style.setProperty("--width", String(width));
  track.append(fill);
  if (today !== undefined && today >= 0 && today <= 1) {
    const now = element("span", "hub__bar-today");
    now.style.setProperty("--at", String(today));
    track.append(now);
  }
  return track;
}

/** A task group's subheading: its name and count, outside the listbox's options. */
function subheading(row) {
  const node = element("div", `hub__subheading hub__subheading--${row.subheading}`);
  node.setAttribute("role", "presentation");
  node.append(element("span", "hub__subheading-label", row.title), element("span", "hub__subheading-count", String(row.count ?? "")));
  return node;
}

/** Whether a adds on this section of a person's page (spec 088): Tasks and To Raise. */
function personAdds(section) {
  return !section.card && (section.key === "personTasks" || section.key === "raise");
}

function button(className, text, title, action) {
  const node = element("button", className, text);
  Object.assign(node, { type: "button", tabIndex: -1, title });
  node.dataset.action = action;
  return node;
}

/** A heading's "···" button: a menu of the section's less used actions (also m). */
function menuButton(className, section) {
  const node = button(className, "···", `${section.menu} (m)`, "menu");
  node.dataset.section = section.key;
  node.setAttribute("aria-label", section.menu);
  node.setAttribute("aria-haspopup", "menu");
  return node;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * The options that sit in a Done group: a done top-level task's row and the rows under it (its
 * subtasks, done or not, and its "+ Add Subtask"), as indexes into options.
 */
export function doneRows(options) {
  const out = new Set();
  let inDone = false;
  options.forEach((option, index) => {
    const row = option.row;
    const task = row?.task !== undefined || row?.addSubtask !== undefined;
    if (task && row.depth === 0 && !row.addSubtask) inDone = Boolean(row.done);
    else if (!task) inDone = false;
    if (task && inDone) out.add(index);
  });
  return out;
}
