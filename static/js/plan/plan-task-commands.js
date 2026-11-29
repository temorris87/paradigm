// The scheduled tasks' dialogs on a project's Gantt (spec 061; Figma 77:2675, 77:2701): Add Task
// (and Edit Task, with Remove), Roles (add, rename, remove, fill) and Fill Role. The server works
// the dates out after each save; the chart is drawn again from /api/plan. Each takes the NotesApp
// (static/js/notes/app.js); errors are thrown for the app (or the dialog) to show.
//
//   taskDialog(app, project, { phaseId, task })   Add Task to {phase} / Edit Task
//   rolesDialog(app, project)                     the project's roles, each with Fill… Rename… Remove
//   fillRoleDialog(app, roleId)                   Fill Dev 1: its tasks move to the person picked
import { formDialog, confirmDialog } from "../ui/dialog.js";
import { element, focusFirstKey, focusedKey, openModal, restoreFocus } from "../ui/dom.js";
import { uiAction } from "../ui/ui-keys.js";
import { allPeople, matchPerson } from "../people/people-model.js";
import { removeTaskDialog } from "../tasks/task-commands.js";
import { phasesOf } from "./plan-model.js";
import { LOOP_MESSAGE, afterChoices, fillText, planDays, resolveWho, roleText, whoChoices, whoFields, whoLine, whoOf, whoSuggestions, whoUpdate, withAssignee, wouldLoop } from "./plan-tasks-model.js";

async function changed(app) {
  app.changes.send({ type: "changed", what: ["plan", "tasks"] });
  await app.refreshTree();
}

const REMOVE = "remove";

export async function taskDialog(app, project, { phaseId = null, task = null } = {}) {
  const phases = phasesOf(app.tree, app.plan, project.id);
  if (!phases.length) throw new Error("E: add a phase first: a task on the chart belongs to one");
  const inPhase = task?.phase_id ?? phaseId;
  const phase = phases.find(({ note }) => note.id === inPhase)?.note ?? phases[0].note;
  const choices = withAssignee(whoChoices(app.tree, app.people, project, app.plan), task);
  const result = await formDialog({
    title: task ? "Edit Task" : `Add Task to ${phase.title}`,
    fields: [
      { key: "title", label: "Task", value: task?.title ?? "", placeholder: "Request form UI, API contract…" },
      { key: "days", label: "Length in Working Days", type: "number", value: task ? String(task.plan_days) : "",
        placeholder: "1–260" },
      { key: "who", label: "Who", value: task ? whoOf(task) : "You", optional: true,
        placeholder: "You, a person, or a role such as Dev 1", suggestions: whoSuggestions(choices) },
      { key: "after", label: "After", type: "select", value: task?.after_id ? String(task.after_id) : "",
        options: afterChoices(app.plan, project.id, task?.id ?? null) },
    ],
    submit: task ? "Save" : "Add Task",
    live: ({ who }) => ({ text: whoLine(resolveWho(who, choices)), plain: true }),
    ...(task ? { extra: { text: "Remove", title: "Delete the task, the usual way", run: () => REMOVE } } : {}),
    run: async ({ title, days, who, after }) => {
      const picked = resolveWho(who, choices);
      const fields = { title: title.trim(), plan_days: planDays(days),
        ...(task ? whoUpdate(task, picked) : whoFields(picked)), after_id: after ? Number(after) : null };
      if (task && wouldLoop(app.plan, task.id, fields.after_id)) throw new Error(LOOP_MESSAGE);
      if (task) await app.planApi.updateTask(task.id, fields);
      else await app.planApi.createTask(phase.id, fields);
      await changed(app);
      app.say(task ? `"${fields.title}" saved` : `"${fields.title}" added to ${phase.title}`);
    },
    fallbackFocus: () => app.focusNote(),
  });
  if (result === REMOVE) return removeTaskDialog(app, task.id);
  return result;
}

export function fillRoleDialog(app, roleId, { fallbackFocus = () => app.focusNote() } = {}) {
  const role = app.plan.role(roleId);
  if (!role) throw new Error("E: that role is gone");
  return formDialog({
    title: `Fill ${role.name}`,
    text: fillText(role),
    fields: [{ key: "person", label: "Person", value: role.person_title ?? "", placeholder: "a person's name",
      suggestions: allPeople(app.tree).map((person) => person.title) }],
    submit: ({ person }) => {
      if (!person.trim()) return { text: "Fill", blocked: false };
      const { person: found, matches } = matchPerson(app.tree, person);
      if (found) return { text: `Fill with ${found.title}`, blocked: false };
      return { text: matches.length > 1 ? `${matches.length} people match: type more` : "No one by that name", blocked: true };
    },
    run: async ({ person }) => {
      const found = matchPerson(app.tree, person).person;
      if (!found) throw new Error("No one by that name");
      const { moved } = await app.planApi.fillRole(role.id, found.id);
      await changed(app);
      app.say(`${role.name} → ${found.title}${moved ? ` (${moved} task${moved === 1 ? "" : "s"} moved)` : ""}`);
    },
    fallbackFocus,
  });
}

/** The project's roles in a dialog of their own: a row each, an Add box, Close. Esc closes it. */
export function rolesDialog(app, project) {
  return new Promise((resolve) => {
    const before = document.activeElement;
    const dialog = element("dialog", "dialog plan-roles");
    const heading = element("h2", "dialog__title", `Roles in ${project.title}`);
    heading.id = `plan-roles-${project.id}`;
    dialog.setAttribute("aria-labelledby", heading.id);
    const text = element("p", "dialog__text", "Placeholders such as Dev 1 or QA: give them tasks now, and fill them with real people later.");
    const list = element("ul", "plan-roles__list");
    const form = element("form", "plan-roles__add");
    const box = element("input", "dialog__input");
    Object.assign(box, { type: "text", autocomplete: "off", placeholder: "New role: Dev 3, QA…" });
    box.setAttribute("aria-label", "New role");
    const add = element("button", "dialog__button", "Add Role");
    add.type = "submit";
    form.append(box, add);
    const error = element("p", "dialog__error");
    error.setAttribute("role", "alert");
    error.hidden = true;
    const close = element("button", "dialog__button dialog__button--ok", "Close");
    close.type = "button";
    const buttons = element("div", "dialog__buttons");
    buttons.append(close);
    dialog.append(heading, text, list, form, error, buttons);
    document.body.append(dialog);

    let done = false;
    // Each change: saved, the plan read again, the list drawn from it; a refusal shows here.
    // from: the row button's key that opened it. Drawn again, that button is found by its key,
    // so Esc in Rename… lands on Rename… (even when a click never gave the button the focus,
    // as on a Mac); with its row gone (Remove), the Add box takes the focus.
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
      if (!focusFirstKey(list, [key]) && !dialog.contains(document.activeElement)) box.focus();
    };
    const draw = () => {
      const roles = app.plan.rolesOf(project.id);
      if (!roles.length) {
        list.replaceChildren(element("li", "plan-roles__empty", "No roles yet"));
        return;
      }
      list.replaceChildren(...roles.map((role) => {
        const row = element("li", "plan-roles__row");
        const name = element("span", `plan-roles__name${role.person_id ? "" : " plan-roles__name--unfilled"}`, roleText(role).replace(" · Fill…", ""));
        const count = element("span", "plan-roles__count", `${role.tasks} task${role.tasks === 1 ? "" : "s"}`);
        row.append(name, count,
          rowButton(`fill:${role.id}`, role.person_id ? "Fill Again…" : "Fill…", `Give ${role.name}'s tasks to a person`,
            (key) => attempt(() => fillRoleDialog(app, role.id, { fallbackFocus: () => box.focus() }), key)),
          rowButton(`rename:${role.id}`, "Rename…", `Rename ${role.name}`, (key) => attempt(() => renameRole(app, role), key)),
          rowButton(`remove:${role.id}`, "Remove", `Remove ${role.name}: its tasks become yours`, (key) => attempt(() => removeRole(app, role), key)));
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
        await app.planApi.createRole(project.id, name);
        await changed(app);
        box.value = "";
        app.say(`Role "${name}" added`);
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

function renameRole(app, role) {
  return formDialog({
    title: `Rename ${role.name}`,
    fields: [{ key: "name", label: "Role", value: role.name }],
    submit: "Rename",
    run: async ({ name }) => {
      await app.planApi.renameRole(role.id, name.trim());
      await changed(app);
      app.say(`${role.name} is ${name.trim()} now`);
    },
  });
}

function removeRole(app, role) {
  return confirmDialog({
    title: `Remove ${role.name}`,
    text: role.tasks ? `Its ${role.tasks === 1 ? "task becomes" : `${role.tasks} tasks become`} yours.` : "It has no tasks.",
    confirm: "Remove",
    danger: true,
    run: async () => {
      await app.planApi.removeRole(role.id);
      await changed(app);
      app.say(`Role ${role.name} removed`);
    },
  });
}

function rowButton(key, text, title, onClick) {
  const node = element("button", "plan-roles__button", text);
  node.type = "button";
  node.dataset.focusKey = key;
  node.title = title;
  node.addEventListener("click", () => onClick(key));
  return node;
}
