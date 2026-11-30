// Plan Settings on a project's Gantt (spec 076; Figma 85:2919, its steps part only): the project's
// step list, a row each with ↑ ↓ Rename… Remove, and an Add box. Each change is saved at once
// (as in Roles), the plan read again and the list drawn from it; a refusal (a step stories use)
// shows in the dialog. Esc or Close closes it. Takes the NotesApp (static/js/notes/app.js).
//
//   planSettingsDialog(app, project)
import { formDialog } from "../ui/dialog.js";
import { element, focusFirstKey, focusedKey, openModal, restoreFocus } from "../ui/dom.js";
import { uiAction } from "../ui/ui-keys.js";
import { checkSteps, moved, stepUsers, usedText } from "./plan-stories-model.js";

async function save(app, project, steps, rename = null) {
  await app.planApi.setSteps(project.id, checkSteps(steps), rename);
  app.changes.send({ type: "changed", what: ["plan", "tasks"] });
  await app.refreshTree();
}

export function planSettingsDialog(app, project) {
  return new Promise((resolve) => {
    const before = document.activeElement;
    const dialog = element("dialog", "dialog plan-roles plan-settings");
    const heading = element("h2", "dialog__title", "Plan Settings");
    heading.id = `plan-settings-${project.id}`;
    dialog.setAttribute("aria-labelledby", heading.id);
    const label = element("span", "dialog__label dialog__heading", "Steps");
    const text = element("p", "dialog__text", "Every story's steps, in this order. A step a story gives 0 days is skipped.");
    const list = element("ol", "plan-roles__list");
    const form = element("form", "plan-roles__add");
    const box = element("input", "dialog__input");
    Object.assign(box, { type: "text", autocomplete: "off", placeholder: "New step: Design, Review…" });
    box.setAttribute("aria-label", "New step");
    const add = element("button", "dialog__button", "Add Step");
    add.type = "submit";
    form.append(box, add);
    const error = element("p", "dialog__error");
    error.setAttribute("role", "alert");
    error.hidden = true;
    const close = element("button", "dialog__button dialog__button--ok", "Close");
    close.type = "button";
    const buttons = element("div", "dialog__buttons");
    buttons.append(close);
    dialog.append(heading, label, text, list, form, error, buttons);
    document.body.append(dialog);

    let done = false;
    const steps = () => app.plan.stepsOf(project.id);
    // from: the row button's key that started it, found again once the list is drawn again.
    const attempt = async (work, from = "") => {
      error.hidden = true;
      try {
        await work();
      } catch (failure) {
        error.textContent = failure?.message ?? String(failure);
        error.hidden = false;
      }
      if (done) return;
      const key = from || focusedKey(list);
      draw();
      if (!focusFirstKey(list, rowKeys(key)) && !dialog.contains(document.activeElement)) box.focus();
    };
    const draw = () => {
      const all = steps();
      list.replaceChildren(...all.map((step, index) => {
        const row = element("li", "plan-roles__row");
        row.append(element("span", "plan-roles__name", step),
          rowButton(`up:${step}`, "↑", `Move ${step} earlier`, index === 0,
            (key) => attempt(() => save(app, project, moved(all, index, -1)), key)),
          rowButton(`down:${step}`, "↓", `Move ${step} later`, index === all.length - 1,
            (key) => attempt(() => save(app, project, moved(all, index, 1)), key)),
          rowButton(`rename:${step}`, "Rename…", `Rename ${step} on every story`, false,
            (key) => attempt(() => renameStep(app, project, all, index, () => box.focus()), key)),
          rowButton(`remove:${step}`, "Remove", `Remove ${step} from the list`, all.length === 1,
            (key) => attempt(() => removeStep(app, project, all, index), key)));
        return row;
      }));
    };
    const finish = () => {
      if (done) return;
      done = true;
      dialog.close();
      dialog.remove();
      restoreFocus(before, () => app.focusNote());
      resolve(true);
    };
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = box.value.trim();
      if (!name) return;
      attempt(async () => {
        await save(app, project, [...steps(), name]);
        box.value = "";
        app.say(`Step "${name}" added`);
      });
    });
    close.addEventListener("click", finish);
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish();
    });
    dialog.addEventListener("keydown", (event) => {
      if (event.target.closest("dialog") !== dialog || uiAction(event, "dialog") !== "close") return;
      event.preventDefault();
      event.stopPropagation();
      finish();
    });
    draw();
    openModal(dialog, box);
  });
}

function renameStep(app, project, steps, index, fallbackFocus) {
  const from = steps[index];
  return formDialog({
    title: `Rename ${from}`,
    text: "Every story's step by this name is renamed too.",
    fields: [{ key: "name", label: "Step", value: from }],
    submit: "Rename",
    run: async ({ name }) => {
      const to = name.trim();
      if (to === from) return;
      await save(app, project, steps.map((step, at) => (at === index ? to : step)), { from, to });
      app.say(`${from} is ${to} now`);
    },
    fallbackFocus,
  });
}

/** Refused here when a story has days on it, so the server's 409 never reaches the console. */
async function removeStep(app, project, steps, index) {
  const step = steps[index];
  const users = stepUsers(app.plan, project.id, step);
  if (users.length) throw new Error(usedText(users));
  await save(app, project, steps.filter((_, at) => at !== index));
  app.say(`Step ${step} removed`);
}

/** Where the focus goes back to after a row's button: the button itself, or (a step moved to
 * the top or bottom, its ↑ or ↓ now disabled) the step's other move button, then its Rename. */
function rowKeys(key) {
  const [kind, ...rest] = String(key).split(":");
  const step = rest.join(":");
  if (kind !== "up" && kind !== "down") return [key];
  return [key, `${kind === "up" ? "down" : "up"}:${step}`, `rename:${step}`];
}

function rowButton(key, text, title, disabled, onClick) {
  const node = element("button", "plan-roles__button", text);
  node.type = "button";
  node.dataset.focusKey = key;
  node.title = title;
  node.disabled = disabled;
  node.addEventListener("click", () => onClick(key));
  return node;
}
