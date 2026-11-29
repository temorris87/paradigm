// A list page drawn in place of the note (People, Meetings, the landing pages): a heading with a count, filter
// dropdowns, a search box and the list. It draws what its page tells it and reports which
// row to open; the app shows and hides it.
//
//   const page = new ListPage(section, {
//     name: "people",                      class list-page--people on the section
//     heading: "People",
//     filters: [{ key, label, any: "any" }],  dropdowns; values are strings, "" is any
//                                          (any: null: no "any"; the first option is the default;
//                                          fit: true: never narrower than its longest option, for
//                                          a short fixed list such as Sort; inline: true:
//                                          one line, "Hub: any ▾", the label inside the
//                                          control as each option's prefix, not over it)
//     search: { key, label, placeholder?, cap?, inline? },  the text box ("/" reaches it; cap: a
//                                          key cap after its label; inline: true: one line, the
//                                          label as the box's name and placeholder, the cap
//                                          inside the box at its right, as in the top bar)
//     options(ctx) -> { [filter key]: [[value, text]] }
//     rows(ctx, filters) -> [{ id, ... }]   what matches, in the order shown
//     cells(row, ctx) -> [[className, text | Node | [Node]]]
//     columns: ["Name", ...]               optional: a heading over each cell's column
//     empty: "No one matches",
//     add: { label: "New person", run(), key? },  optional: a button in the bar (and the a key;
//                                          key: the one its tooltip names)
//     pills: { key, choices(ctx) -> [[value, text]] }   optional: quick filters as pills, one
//                                          on (the first unless chosen); the value is in filters
//     groupOf(row) -> { key, label, className? }   optional: rows under day (or other)
//                                          headings; } and { jump between them
//     onAction(action, filters, row) -> true    optional: a page key the list doesn't know (the
//                                          Meetings page's p; row: the cursor's); true: draw
//                                          again (it may change filters, the pills' value too)
//     footnote(ctx, filters, rows) -> text  optional: a quiet line under the list
//     onOpen(id), onLeave() });
//   page.show(ctx)    draw (again) with the filters as they are; the cursor stays on its row,
//                     or, that row gone (restored from the Archive), on the one now in its place
//   page.enter({ back, step })  it came into view (page-views.js) at history step step: the
//                     list, its own scroller, at its top with the cursor on the first row; on
//                     Back, where the list was left at that step (the cursor where it was)
//   page.focus()      the list
//   page.say(text)    a line under the bar, since the editor's status line is hidden here
//                     (cleared on the next draw)
//
// The list is one focus stop (a listbox with aria-activedescendant, as on the hub panel);
// the filters are ordinary form fields, so Tab goes through them like on any web page.
import { pageAction } from "./page-keys.js";
import { chip } from "../ui/chip.js";
import { keyCap } from "../ui/key-hints.js";

export class ListPage {
  constructor(section, spec) {
    this.section = section;
    this.spec = spec;
    this.ctx = null;
    this.values = Object.fromEntries([...spec.filters.map((f) => [f.key, ""]), [spec.search.key, ""],
      ...(spec.pills ? [[spec.pills.key, ""]] : [])]);
    this.rows = [];
    this.active = 0;
    section.classList.add("list-page", `list-page--${spec.name}`);
    this.count = element("span", "list-page__count");
    const heading = element("h2", "list-page__heading", `${spec.heading} `);
    heading.append(this.count);
    this.selects = new Map(spec.filters.map((filter) => [filter.key, this.select(filter)]));
    this.searchBox = element("input", "list-page__search");
    Object.assign(this.searchBox, { type: "search", placeholder: spec.search.placeholder ?? "", autocomplete: "off" });
    this.searchBox.addEventListener("input", () => this.setFilter(spec.search.key, this.searchBox.value));
    this.searchBox.addEventListener("keydown", (event) => this.onSearchKey(event));
    const filters = element("div", "list-page__filters");
    const searchLabel = this.searchField(spec.search);
    filters.append(...[...this.selects.values()].map((s) => s.closest("label")), searchLabel);
    this.list = element("ul", "list-page__list");
    this.list.id = `${spec.name}-list`;
    this.list.tabIndex = 0;
    this.list.setAttribute("role", "listbox");
    this.list.setAttribute("aria-label", spec.heading);
    this.list.addEventListener("keydown", (event) => this.onListKey(event));
    // The main window's history keeps only its own scroller's place: this list keeps its own,
    // per history step, for Back to return to (spec 047).
    this.step = null;
    this.tops = new Map();
    this.placing = null; // the scrollTop the next draw sets, or "reveal" (the cursor's row)
    this.list.addEventListener("scroll", () => {
      if (this.step !== null && !this.section.hidden) this.tops.set(this.step, this.list.scrollTop);
    });
    this.list.addEventListener("click", (event) => {
      const row = event.target.closest?.("[role=option]");
      if (row) this.openRow(Number(row.dataset.index));
    });
    const bar = element("div", "list-page__bar");
    bar.append(heading);
    if (spec.pills) {
      this.pills = element("div", "list-page__pills");
      this.pills.setAttribute("role", "group");
      this.pills.setAttribute("aria-label", "Show");
      bar.append(this.pills);
    }
    bar.append(filters);
    if (spec.add) {
      const add = element("button", "list-page__add", `+ ${spec.add.label}`);
      add.type = "button";
      add.title = `${spec.add.label} (${spec.add.key ?? "a"})`;
      // The list takes the focus first, so a dialog the add opens gives it back to the list (its
      // keys), not to this button, when it closes.
      add.addEventListener("click", () => {
        this.focus();
        spec.add.run();
      });
      bar.append(add);
    }
    this.message = element("p", "list-page__message");
    this.message.setAttribute("role", "status");
    this.message.hidden = true;
    // The column headings: the same grid as the rows, outside the listbox (the keys skip it).
    const head = spec.columns ? element("div", "list-page__row list-page__head") : null;
    if (head) {
      head.setAttribute("aria-hidden", "true");
      head.append(...spec.columns.map((text, index) => element("span", "list-page__cell", text)));
    }
    this.foot = spec.footnote ? element("p", "list-page__foot") : null;
    section.replaceChildren(...[bar, this.message, head, this.list, this.foot].filter(Boolean));
  }

  say(text) {
    this.message.textContent = text;
    this.message.hidden = !text;
  }

  // Inline, the box names itself (its placeholder) and holds its key cap, so a bar with three
  // dropdowns, the pills and the New button still fits on one line.
  searchField({ label, cap, inline = false }) {
    if (inline) {
      this.searchBox.setAttribute("aria-label", label);
      this.searchBox.placeholder = label;
    }
    const wrap = labelled(inline ? null : label, this.searchBox);
    wrap.classList.toggle("list-page__label--search-inline", inline);
    if (cap && inline) wrap.append(keyCap(cap));
    else if (cap) wrap.querySelector(".list-page__label-text").append(" ", keyCap(cap));
    return wrap;
  }

  select({ key, label, fit = false, inline = false }) {
    const select = element("select", "list-page__filter");
    select.dataset.filter = key;
    // A choice made with the mouse hands the focus back to the list, so its keys work again
    // without a click on it; one made with the keys stays, so the arrows can step on.
    let pointed = false;
    select.addEventListener("pointerdown", () => { pointed = true; });
    select.addEventListener("keydown", () => { pointed = false; });
    select.addEventListener("change", () => {
      this.setFilter(key, select.value);
      if (pointed) this.focus();
      pointed = false;
    });
    // Inline: the options say what the field is, so the label element only wraps it.
    if (inline) select.setAttribute("aria-label", label);
    const wrap = labelled(inline ? null : label, select);
    wrap.classList.toggle("list-page__label--fit", fit);
    wrap.classList.toggle("list-page__label--inline", inline);
    return select;
  }

  /** The list scrolls in its own box, so the main window's scroll (spec 047) never reaches it:
   * gone to, it opens at its top with the cursor there too; on Back, where it was left (or, not
   * known, with the cursor's row in view). The redraw after it places the scroll. */
  enter({ back = false, step = null } = {}) {
    this.step = step;
    if (back) {
      this.placing = this.tops.get(step) ?? "reveal";
      return;
    }
    this.tops.delete(step);
    this.active = 0;
    this.placing = 0;
    this.list.scrollTop = 0;
  }

  show(ctx) {
    this.ctx = ctx;
    this.say("");
    const activeId = this.rows[this.active]?.id;
    this.fillOptions();
    this.drawPills();
    this.rows = this.spec.rows(ctx, this.values);
    const found = this.rows.findIndex((row) => row.id === activeId);
    this.active = found >= 0 ? found : Math.max(0, Math.min(this.active, this.rows.length - 1));
    this.draw();
  }

  fillOptions() {
    const choices = this.spec.options(this.ctx);
    for (const { key, label, any = "any", inline = false } of this.spec.filters) {
      const select = this.selects.get(key);
      const options = [...(any === null ? [] : [["", any]]), ...(choices[key] ?? [])];
      // A value no one has any more (a role renamed in another tab): back to "any".
      if (!options.some(([value]) => value === this.values[key])) this.values[key] = options[0]?.[0] ?? "";
      select.replaceChildren(...options.map(([value, text]) => {
        const option = element("option", "", inline ? `${label}: ${text}` : text);
        option.value = value;
        return option;
      }));
      select.value = this.values[key];
    }
  }

  drawPills() {
    if (!this.spec.pills) return;
    const { key, choices } = this.spec.pills;
    const list = choices(this.ctx, this.values);
    if (!list.some(([value]) => value === this.values[key])) this.values[key] = list[0]?.[0] ?? "";
    this.pills.replaceChildren(...list.map(([value, text]) => {
      // A filter pill is a chip you press: the one on is info, the others neutral.
      const on = value === this.values[key];
      const pill = chip(text, on ? "info" : "neutral", { tag: "button" });
      pill.setAttribute("aria-pressed", String(on));
      // Drawn again, the pressed pill is gone: the list takes the focus, not the page body.
      pill.addEventListener("click", () => {
        this.setFilter(key, value);
        this.drawPills();
        this.focus();
      });
      return pill;
    }));
  }

  setFilter(key, value) {
    if (key) this.values[key] = value;
    this.rows = this.spec.rows(this.ctx, this.values);
    this.active = 0;
    // A filter moved the cursor to the first row: it comes into view.
    this.draw({ reveal: true });
  }

  draw({ reveal = false } = {}) {
    const total = this.rows.length;
    this.count.textContent = `· ${total}`;
    const nodes = [];
    let group = null;
    this.rows.forEach((row, index) => {
      const heading = this.spec.groupOf?.(row);
      if (heading && heading.key !== group) {
        group = heading.key;
        const li = element("li", `list-page__group ${heading.className ?? ""}`.trim(), heading.label);
        li.setAttribute("role", "presentation");
        nodes.push(li);
      }
      nodes.push(this.row(row, index));
    });
    this.list.replaceChildren(...(total ? nodes : [element("li", "list-page__empty", this.spec.empty)]));
    if (this.foot) {
      this.foot.textContent = this.spec.footnote(this.ctx, this.values, this.rows) ?? "";
      this.foot.hidden = !this.foot.textContent;
    }
    this.markActive({ reveal: reveal || this.placing === "reveal" });
    if (typeof this.placing === "number") this.list.scrollTop = this.placing;
    this.placing = null;
  }

  row(row, index) {
    const li = element("li", "list-page__row");
    li.id = `${this.spec.name}-row-${index}`;
    li.dataset.index = String(index);
    li.setAttribute("role", "option");
    li.append(...this.spec.cells(row, this.ctx).map(([className, content]) => {
      if (typeof content === "string") return element("span", `list-page__cell ${className}`, content);
      const cell = element("span", `list-page__cell ${className}`);
      cell.append(...[content].flat());
      return cell;
    }));
    return li;
  }

  /** Only a move by a key (or a filter) scrolls the row into view: the page's first draw or a
   * redraw leaves its scroll be (spec 047). */
  markActive({ reveal = false } = {}) {
    const rows = this.list.querySelectorAll("[role=option]");
    rows.forEach((row, index) => row.setAttribute("aria-selected", String(index === this.active)));
    const row = rows[this.active];
    if (row) {
      this.list.setAttribute("aria-activedescendant", row.id);
      if (reveal) row.scrollIntoView?.({ block: "nearest" });
    } else {
      this.list.removeAttribute("aria-activedescendant");
    }
  }

  onListKey(event) {
    const action = pageAction(event, "list", this.spec.name);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    const last = this.rows.length - 1;
    switch (action) {
      case "next": return this.moveTo(Math.min(this.active + 1, last));
      case "previous": return this.moveTo(Math.max(this.active - 1, 0));
      case "first": return this.moveTo(0);
      case "last": return this.moveTo(last);
      case "open": return this.openRow(this.active);
      case "search": return this.searchBox.focus();
      case "add":
      case "new": return this.spec.add?.run();
      case "leave": return this.spec.onLeave();
      case "nextGroup": return this.moveTo(this.groupStart(1));
      case "previousGroup": return this.moveTo(this.groupStart(-1));
      case "pending": return undefined;
      default:
        if (this.spec.onAction?.(action, this.values, this.rows[this.active])) {
          this.drawPills();
          this.setFilter("", undefined);
        }
        return undefined;
    }
  }

  /** The first row of the next (1) or previous (-1) group; its own group's first going back. */
  groupStart(direction) {
    if (!this.spec.groupOf) return this.active;
    const keys = this.rows.map((row) => this.spec.groupOf(row).key);
    const starts = keys.map((key, index) => index).filter((index) => index === 0 || keys[index - 1] !== keys[index]);
    if (direction > 0) return starts.find((index) => index > this.active) ?? this.active;
    return starts.filter((index) => index < this.active).pop() ?? this.active;
  }

  onSearchKey(event) {
    if (pageAction(event, "search", this.spec.name) !== "list") return;
    event.preventDefault();
    event.stopPropagation();
    this.focus();
  }

  moveTo(index) {
    if (index < 0) return;
    this.active = index;
    this.markActive({ reveal: true });
  }

  openRow(index) {
    const row = this.rows[index];
    if (row) this.spec.onOpen(row.id);
  }

  focus() {
    this.list.focus({ preventScroll: true });
  }
}

/** A field in its label; text null: no words over it (the field names itself). */
function labelled(text, field) {
  const label = element("label", "list-page__label");
  if (text !== null) label.append(element("span", "list-page__label-text", text));
  label.append(field);
  return label;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
