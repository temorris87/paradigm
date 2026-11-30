// A chip picker: the chosen options as chips with ×, then Add…, which opens a filtered list
// (ui/picker.js) of the options not chosen yet. It knows nothing about notes; formDialog draws it
// for a field of type "chips" (Edit Story's Waits For).
//
//   const group = chipPicker({ label: "Waits For", value: ["3"], options: [["3", "US3 Search"]],
//     empty: "No other stories yet", pickTitle: "Add to Waits For", tone: "success" });
//   group.value     the chosen options' values, in the order they were chosen
//   group.focus()   the first chip's ×, else Add…
//
// A change (a chip added or removed) fires a bubbling "input" event, so the form works its live
// line and submit label out again. A value not among the options has no chip and is not in value.
import { chip } from "./chip.js";
import { element } from "./dom.js";
import { pickFrom } from "./picker.js";

/** The options not chosen yet, in their own order (pure). */
export function remainingOptions(options, chosen) {
  const taken = new Set(chosen.map(String));
  return options.filter(([value]) => !taken.has(String(value)));
}

export function chipPicker({ label = "", value = [], options = [], empty = "", pickTitle = "", tone = "success" }) {
  const group = element("div", "chip-picker");
  group.setAttribute("role", "group");
  if (label) group.setAttribute("aria-label", label);
  const known = new Set(options.map(([option]) => String(option)));
  let chosen = [...new Set(value.map(String))].filter((option) => known.has(option));
  const add = element("button", "chip-picker__add", "Add…");
  add.type = "button";
  const textOf = (option) => options.find(([each]) => String(each) === option)?.[1] ?? option;

  const remove = (option) => {
    const at = chosen.indexOf(option);
    chosen = chosen.filter((each) => each !== option);
    // The focus goes to the next chip's ×, the one before it, or Add….
    const buttons = () => [...group.querySelectorAll(".chip-picker__remove")];
    draw();
    group.dispatchEvent(new Event("input", { bubbles: true }));
    (buttons()[at] ?? buttons()[at - 1] ?? add).focus();
  };
  add.addEventListener("click", async () => {
    const left = remainingOptions(options, chosen);
    if (!left.length) return;
    const picked = await pickFrom({ title: pickTitle || `Add to ${label}`, placeholder: "type to filter",
      items: left.map(([option, text]) => ({ id: String(option), title: text })), returnFocus: add });
    if (!picked?.item) return;
    chosen = [...chosen, picked.item.id];
    draw();
    group.dispatchEvent(new Event("input", { bubbles: true }));
    // Add… again, or the new chip's × once nothing is left to add.
    (add.disabled ? [...group.querySelectorAll(".chip-picker__remove")].at(-1) : add)?.focus();
  });

  function draw() {
    const chips = chosen.map((option) => {
      const node = chip(textOf(option), tone);
      node.classList.add("chip-picker__chip");
      const x = element("button", "chip-picker__remove", "×");
      x.type = "button";
      x.title = `Remove ${textOf(option)}`;
      x.setAttribute("aria-label", `Remove ${textOf(option)}`);
      x.addEventListener("click", () => remove(option));
      node.append(x);
      return node;
    });
    if (!options.length) {
      group.replaceChildren(element("p", "chip-picker__empty", empty));
      return;
    }
    add.disabled = !remainingOptions(options, chosen).length;
    add.title = add.disabled ? "Every other one is chosen already" : "";
    group.replaceChildren(...chips, add);
  }
  draw();
  Object.defineProperty(group, "value", { get: () => [...chosen] });
  group.focus = () => (group.querySelector(".chip-picker__remove") ?? (add.disabled ? null : add))?.focus();
  return group;
}
