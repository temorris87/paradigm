// Modal dialogs on the native <dialog> element (it keeps the focus inside and draws a
// backdrop). They know nothing about notes: they ask, then run what they were given.
//
//   const result = await formDialog({
//     title: "Rename",
//     text: "optional words under the title",
//     lines: ["a list under the words"],  // optional (a date history...)
//     fields: [
//       { key: "title", label: "Title", value: "Kickoff" },                 // text (default)
//       { key: "day", label: "Date", type: "date", value: "2026-11-24" },
//       { key: "time", label: "Time", type: "time", value: "", optional: true },
//       { key: "hub", label: "Hub", type: "select", options: [["3", "Acme"]] },
//       { key: "name", label: "Person", suggestions: ["Jane Doe"] },          // a <datalist>
//       { key: "answer", label: "Answer", type: "textarea" },                  // several lines
//       { key: "health", label: "Health", type: "choice", value: "at_risk",   // buttons, one on;
//         options: [["on_track", "On Track", "1"], ...] },                     // the key picks it
//       { key: "text", type: "textarea", add: { label: "Since last log:", lines: ["..."] } },
//       { key: "hours", label: "Hours", type: "number", min: "0", max: "24", step: "0.25" },
//       { key: "capacity", label: "Capacity", type: "number", suffix: "%" },  // words after the box
//       { key: "kind", label: "", ariaLabel: "Kind", type: "choice", tabEach: true,
//         options: [...] },             // no label shown; Tab stops on each choice, not only the one on
//       { key: "note", label: "Note", shown: (values) => values.kind !== "meeting" },
//       { key: "waits", label: "Waits For", type: "chips", value: ["3"], options: [["3", "US3 Search"]],
//         empty: "No other stories yet", pickTitle: "Add to Waits For" },  // chips with ×, then Add…
//                                               // (a filtered list); its value the chosen ones' values
//                                               // (ui/chip-picker.js)
//       { key: "days:0", label: "", ariaLabel: "Build Days", type: "number", row: "step:0",
//         rowLabel: "Build", heading: "Steps", suffix: "d" },  // fields sharing a row sit side by
//                                               // side after the row's label (no rowLabel: each
//                                               // with its label over it); heading: a label over
//                                               // the field (or row); suffix: a word after the box
//       { key: "code", label: "ID", row: "head", width: "narrow" },  // width "narrow" | "wide" in a row
//       { key: "who:0", ..., after: "Mon 7 – Thu 10 Dec", below: "A dim line under the row" },
//                                               // after: dim words at the row's right end;
//                                               // below: a dim line after the field (or its row)
//       { key: "story", type: "textarea", rows: 1, grow: 3 },  // grows with its text, up to 3 lines
//     ],                                // add: lines a click puts in the text box; shown: the
//                                       // field shows only while true (a hidden one isn't
//                                       // required), worked out again as the fields change
//     submit: "Rename",                 // or (values) => "Add new person": the label follows the fields;
//                                       // or (values) => { text, blocked: true }: Enter and the
//                                       // button do nothing until the fields change ("2 people
//                                       // match: type more")
//     danger: false,                    // a red submit button (trash); implies safeFocus
//     safeFocus: false,                 // opens on Cancel, so a reflex Enter changes nothing
//                                       // (every red confirm; Tab, a click or Ctrl-Enter confirms)
//     cancel: "Cancel",                 // the safe button's label ("Keep the Meeting")
//     anchor: null,                     // an element to open under (an On call cell), not centred
//     extra: { text, title, run },      // a third button, on the left (Edit Task's Remove): run()
//                                       // closes it with what it returned (null: stays closed
//                                       // too); a throw shows here and keeps it open;
//                                       // disabled: true greys it out (title says why)
//     live: (values) => "...",          // a line under the fields, worked out again as they
//                                       // change (Edit dates' knock-on effect), in red; or
//                                       // { text, plain: true }: dim, not a warning (a preview)
//     preview: (values) => [{ text, plain }] or a Promise of them,  // lines under the live one,
//                                       // asked on opening and again previewWait ms (300) after
//                                       // the fields stop changing (a dry run on the server);
//                                       // only the newest ask's answer shows, a throw in red
//     run: async (values) => ...,       // throws: its message shows here and the dialog stays
//     subtitle: "",                     // a dim line under the title (Edit Story's priority)
//     wide: false,                      // a wider dialog (Edit Story's form)
//   });                                 // -> what run returned, or null when cancelled
//
// extra.run may return KEEP_OPEN: the dialog stays open as it is (Delete Story's confirm,
// cancelled, goes back to the form with its edits).
//
//   await confirmDialog({ title, text, confirm: "Move to Trash", danger: true, run })
//
// Escape (ui-keys.js) or Cancel closes it with nothing changed; Enter submits, as on any form,
// and Ctrl-Enter too (from a text box with several lines).
// Text fields are required unless optional. Afterwards the focus goes back to returnFocus, or
// where it was; when that element is gone (or was the page itself), fallbackFocus() decides.
import { chipPicker } from "./chip-picker.js";
import { element, openModal, restoreFocus, uniqueId } from "./dom.js";
import { uiAction } from "./ui-keys.js";

// How long the fields must stay still before a preview is asked for again.
const PREVIEW_WAIT_MS = 300;

export const KEEP_OPEN = Symbol("keep the dialog open");

export function formDialog({ title, text = "", lines = [], fields = [], submit = "OK", danger = false, run = async (values) => values,
  returnFocus = null, fallbackFocus = () => {}, live = null, safeFocus = false, cancel: cancelLabel = "Cancel",
  anchor = null, extra = null, preview = null, previewWait = PREVIEW_WAIT_MS, subtitle = "", wide = false }) {
  return new Promise((resolve) => {
    const before = document.activeElement;
    const dialog = element("dialog", `dialog${wide ? " dialog--wide" : ""}`);
    const form = element("form", "dialog__form");
    form.method = "dialog";
    const heading = element("h2", "dialog__title", title);
    heading.id = uniqueId("dialog-title");
    dialog.setAttribute("aria-labelledby", heading.id);
    form.append(heading);
    if (subtitle) form.append(element("p", "dialog__subtitle", subtitle));
    if (text) form.append(element("p", "dialog__text", text));
    if (lines.length) {
      const list = element("ul", "dialog__lines");
      for (const line of lines) list.append(element("li", "dialog__line", line));
      form.append(list);
    }
    const inputs = new Map(fields.map((field) => [field.key, fieldInput(field)]));
    const boxes = new Map(fields.map((field) => [field.key, labelled(field, inputs.get(field.key))]));
    const rows = new Map();
    for (const field of fields) {
      const box = boxes.get(field.key);
      if (!field.row) {
        if (field.heading) form.append(element("span", "dialog__label dialog__heading", field.heading));
        form.append(box);
        if (field.below) form.append(element("p", "dialog__below", field.below));
        continue;
      }
      if (!rows.has(field.row)) {
        if (field.heading) form.append(element("span", "dialog__label dialog__heading", field.heading));
        const row = element("div", `dialog__row${field.rowLabel ? "" : " dialog__row--labelled"}`);
        if (field.rowLabel) row.append(element("span", "dialog__row-label", field.rowLabel));
        rows.set(field.row, row);
        form.append(row);
      }
      rows.get(field.row).append(box);
      if (field.after !== undefined) rows.get(field.row).append(element("span", "dialog__row-note", field.after));
      if (field.below) form.append(element("p", "dialog__below", field.below));
    }
    const hidden = (field) => boxes.get(field.key).hidden;
    const liveLine = live ? element("p", "dialog__live") : null;
    if (liveLine) form.append(liveLine);
    const previewBox = preview ? element("div", "dialog__preview") : null;
    if (previewBox) form.append(previewBox);
    const error = element("p", "dialog__error");
    error.setAttribute("role", "alert");
    error.hidden = true;
    const ok = element("button", `dialog__button dialog__button--ok${danger ? " dialog__button--danger" : ""}`);
    ok.type = "submit";
    const cancel = element("button", "dialog__button", cancelLabel);
    cancel.type = "button";
    const buttons = element("div", "dialog__buttons");
    const other = extra ? element("button", "dialog__button dialog__button--extra", extra.text) : null;
    if (other) {
      other.type = "button";
      if (extra.title) other.title = extra.title;
      other.disabled = Boolean(extra.disabled);
      buttons.append(other);
    }
    buttons.append(cancel, ok);
    form.append(error, buttons);
    dialog.append(form);
    document.body.append(dialog);

    const values = () => Object.fromEntries([...inputs].map(([key, input]) => [key, input.value]));
    let blocked = false;
    const label = () => {
      for (const field of fields) if (field.shown) boxes.get(field.key).hidden = !field.shown(values());
      const button = typeof submit === "function" ? submit(values()) : submit;
      ok.textContent = typeof button === "string" ? button : button.text ?? "";
      blocked = typeof button !== "string" && Boolean(button.blocked);
      ok.disabled = blocked;
      if (liveLine) {
        const said = live(values()) ?? "";
        liveLine.textContent = typeof said === "string" ? said : said.text ?? "";
        liveLine.classList.toggle("dialog__live--plain", typeof said !== "string" && Boolean(said.plain));
        liveLine.hidden = !liveLine.textContent;
      }
    };
    label();
    let done = false;
    // Each ask is numbered: an answer that comes back after a newer ask was made is dropped.
    let asked = 0;
    let timer = null;
    const showPreview = (said) => previewBox.replaceChildren(...(said ?? []).filter((line) => line?.text).map((line) =>
      element("p", `dialog__live${line.plain ? " dialog__live--plain" : ""}`, line.text)));
    const ask = async () => {
      const mine = ++asked;
      try {
        const said = await preview(values());
        if (mine === asked && !done) showPreview(said);
      } catch (failure) {
        if (mine === asked && !done) showPreview([{ text: failure?.message ?? String(failure) }]);
      }
    };
    form.addEventListener("input", () => {
      label();
      error.hidden = true;
      if (!preview) return;
      clearTimeout(timer);
      timer = setTimeout(ask, previewWait);
    });
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      dialog.close();
      dialog.remove();
      restoreFocus(returnFocus ?? before, fallbackFocus);
      resolve(result);
    };
    cancel.addEventListener("click", () => finish(null));
    other?.addEventListener("click", async () => {
      try {
        const result = await extra.run();
        if (result !== KEEP_OPEN) finish(result);
      } catch (failure) {
        show(error, failure?.message ?? String(failure));
      }
    });
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish(null);
    });
    dialog.addEventListener("keydown", (event) => {
      const action = uiAction(event, "dialog");
      if (action === "submit") {
        event.preventDefault();
        form.requestSubmit();
        return;
      }
      if (action !== "close") return;
      event.preventDefault();
      event.stopPropagation();
      finish(null);
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (blocked || ok.disabled) return;
      const missing = fields.find((field) => field.type !== "select" && field.type !== "chips" && !field.optional && !hidden(field)
        && !String(inputs.get(field.key).value).trim());
      if (missing) {
        show(error, `${missing.label} is needed`);
        inputs.get(missing.key).focus();
        return;
      }
      ok.disabled = true;
      try {
        const result = await run(values());
        finish(result ?? true);
      } catch (failure) {
        show(error, failure?.message ?? String(failure));
        label();
        // The disabled submit button dropped the focus to the page: put it back inside, on the
        // first field to correct, or on Cancel when there is nothing to change (a refusal).
        if (!dialog.contains(document.activeElement)) (inputs.values().next().value ?? cancel).focus();
      }
    });
    // A red confirm destroys something, so a reflex Enter must land on the safe button.
    const first = inputs.values().next().value ?? (safeFocus || danger ? cancel : ok);
    if (anchor) dialog.classList.add("dialog--anchored");
    openModal(dialog, first);
    for (const input of inputs.values()) input.fit$?.();
    if (preview) ask();
    if (anchor) placeUnder(dialog, anchor);
    // Typing replaces what a text or number field opened with ("4" -> "5", not "45").
    if (first.select && (first.type === "text" || first.type === "number")) first.select();
  });
}

/** Puts an open dialog just under anchor, kept inside the window (above it when no room below). */
function placeUnder(dialog, anchor) {
  const box = anchor.getBoundingClientRect();
  const width = dialog.offsetWidth;
  const height = dialog.offsetHeight;
  const left = Math.max(4, Math.min(box.left, window.innerWidth - width - 8));
  const below = box.bottom + 4;
  const top = below + height > window.innerHeight - 4 ? Math.max(4, box.top - height - 4) : below;
  // CSSOM, not a style="" attribute: the CSP allows this one.
  dialog.style.setProperty("left", `${left}px`);
  dialog.style.setProperty("top", `${top}px`);
}

export function confirmDialog({ title, text, lines = [], confirm = "OK", danger = false, run = async () => true, ...rest }) {
  return formDialog({ title, text, lines, submit: confirm, danger, run, ...rest });
}

function fieldInput(field) {
  const input = plainInput(field);
  if (field.ariaLabel && field.type !== "choice" && field.type !== "chips") input.setAttribute("aria-label", field.ariaLabel);
  return input;
}

function plainInput(field) {
  if (field.type === "choice") return choiceInput(field);
  if (field.type === "chips") return chipPicker({ label: field.ariaLabel ?? field.label, value: field.value ?? [],
    options: field.options ?? [], empty: field.empty ?? "", pickTitle: field.pickTitle ?? "" });
  if (field.type === "textarea") return textArea(field);
  if (field.type === "select") {
    const select = element("select", "dialog__input");
    for (const [value, text] of field.options ?? []) {
      const option = element("option", "", text);
      option.value = value;
      select.append(option);
    }
    if (field.value !== undefined) select.value = field.value;
    return select;
  }
  const input = element("input", "dialog__input");
  input.type = field.type ?? "text";
  input.autocomplete = "off";
  input.value = field.value ?? "";
  if (field.placeholder) input.placeholder = field.placeholder;
  for (const limit of ["min", "max", "step"]) if (field[limit] !== undefined) input[limit] = field[limit];
  if (field.suggestions?.length) {
    const list = element("datalist");
    list.id = uniqueId("dialog-list");
    for (const suggestion of field.suggestions) {
      const option = element("option");
      option.value = suggestion;
      list.append(option);
    }
    input.setAttribute("list", list.id);
    input.list$ = list;
  }
  return input;
}

/** A row of buttons of which one is on (role radio), standing in for an input: value, focus. */
function choiceInput(field) {
  const group = element("div", "dialog__choices");
  group.setAttribute("role", "radiogroup");
  if (field.ariaLabel) group.setAttribute("aria-label", field.ariaLabel);
  let value = field.value ?? field.options?.[0]?.[0] ?? "";
  const buttons = (field.options ?? []).map(([option, text, key]) => {
    const button = element("button", `dialog__choice dialog__choice--${option}`);
    button.type = "button";
    button.setAttribute("role", "radio");
    button.dataset.value = option;
    button.append(text);
    if (key) button.dataset.key = key; // still picks it; the label carries no cap
    button.addEventListener("click", () => pick(option));
    return button;
  });
  const pick = (option) => {
    value = option;
    for (const button of buttons) {
      const on = button.dataset.value === option;
      button.setAttribute("aria-checked", String(on));
      button.tabIndex = on || field.tabEach ? 0 : -1;
    }
    group.dispatchEvent(new Event("input", { bubbles: true }));
  };
  // A choice's key picks it while the focus isn't in a text box (typing "1" stays text).
  group.addEventListener("keydown", (event) => {
    const button = buttons.find((each) => each.dataset.key === event.key);
    if (!button || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    pick(button.dataset.value);
    button.focus();
  });
  group.append(...buttons);
  Object.defineProperty(group, "value", { get: () => value });
  group.focus = () => (buttons.find((button) => button.dataset.value === value) ?? buttons[0])?.focus();
  pick(value);
  return group;
}

/** A text box of several lines; with grow, it starts at rows and grows with its text up to grow
 * lines (fit$ is called again once the dialog shows, when it can be measured). */
function textArea(field) {
  const area = element("textarea", `dialog__input dialog__input--area${field.grow ? " dialog__input--grow" : ""}`);
  area.rows = field.rows ?? 4;
  area.value = field.value ?? "";
  if (field.placeholder) area.placeholder = field.placeholder;
  if (!field.grow) return area;
  area.fit$ = () => {
    area.rows = field.rows ?? 1;
    while (area.rows < field.grow && area.scrollHeight > area.clientHeight) area.rows += 1;
  };
  area.addEventListener("input", area.fit$);
  return area;
}

function labelled(field, input) {
  const width = field.width ? ` dialog__field--${field.width}` : "";
  const label = element(field.type === "choice" || field.type === "chips" ? "div" : "label", `dialog__field${width}`);
  if (field.label) label.append(element("span", "dialog__label", field.label));
  if (field.suffix) {
    const box = element("span", "dialog__suffixed");
    box.append(input, element("span", "dialog__suffix", field.suffix));
    label.append(box);
  } else label.append(input);
  if (input.list$) label.append(input.list$);
  if (field.add?.lines?.length) label.append(addLines(field.add, input));
  return label;
}

/** "Since last log — click to add:" and its lines: a click adds one to the text box. */
function addLines({ label, lines }, input) {
  const box = element("div", "dialog__adds");
  box.append(element("p", "dialog__adds-label", label));
  for (const line of lines) {
    const button = element("button", "dialog__add", `+ ${line}`);
    button.type = "button";
    button.addEventListener("click", () => {
      const text = input.value.replace(/\s+$/, "");
      input.value = text ? `${text}\n${line}` : line;
      button.disabled = true;
      input.focus();
    });
    box.append(button);
  }
  return box;
}

function show(node, text) {
  node.textContent = text;
  node.hidden = false;
}
