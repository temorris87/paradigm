// A plan template's page, in the main window (&template=ID; Figma 66:2093): its head (+ Phase,
// + Milestone, + Block, + Task, Apply to a project…), its Gantt chart in working days from the
// start (drag a bar or a diamond to move it) and, on the right, a card per item: a phase's or
// milestone's Kind, Start, Length, Note from template and Standard tasks; a block's At day,
// Open the template ↗ and Remove. A block's own phases show under it on the chart, faint and
// read-only. Every change is saved at once. Buttons only: no keys of its own past the chart's
// (a on the chart is + Task). A standard task can be scheduled (spec 061): a length in working
// days, Who (You or a role name, never a person) and After another task: "· 3 d · Dev 1 · after Fix".
//
//   const page = new TemplatePage(section, { app: () => notesApp, onLeave() });
//   page.show(ctx)      ctx.planTemplates, ctx.templateId, ctx.tree, ctx.plan
//   page.focus()
import { GanttView } from "../gantt/gantt-view.js";
import { confirmDialog, formDialog } from "../ui/dialog.js";
import { focusFirstKey, focusedKey } from "../ui/dom.js";
import { templateRows } from "./plan-rows.js";
import { addBlockDialog, applyToProjectDialog } from "./plan-commands.js";
import { LOOP_MESSAGE, templateAfterChoices, templateRoleNames, templateSchedule, templateTaskFacts, templateWouldLoop } from "./plan-tasks-model.js";
import { blockInUseRefusal, noteChoiceText, templateCounts, textTemplatesIn, usageText } from "../templates/templates-model.js";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export class TemplatePage {
  constructor(section, { app, onLeave }) {
    this.section = section;
    this.app = app;
    this.template = null;
    this.templates = [];
    section.classList.add("plan-template");
    section.tabIndex = -1;
    this.head = element("header", "plan-template__head");
    this.chartBox = element("div", "plan-template__chart");
    this.items = element("div", "plan-template__items");
    this.items.setAttribute("aria-label", "Its items");
    const body = element("div", "plan-template__body");
    body.append(this.chartBox, this.items);
    section.replaceChildren(this.head, body);
    this.chart = new GanttView(this.chartBox, {
      label: "Template plan",
      onOpen: (row, mark) => this.run(() => this.openRow(row, mark)),
      onDrop: (row, mark, span) => this.run(() => this.moved(mark ? mark.id : row.id, mark ? { start: span.start } : span)),
      onAction: (action, row) => this.onAction(action, row),
    });
    section.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.target.closest("dialog")) {
        event.preventDefault();
        onLeave();
      }
    });
  }

  show(ctx) {
    // A save draws the page again: the control that had the focus (a Note from template select,
    // Apply to a project…) takes it back, not the page's body.
    const kept = focusedKey(this.section);
    this.draw(ctx);
    if (kept) focusFirstKey(this.section, [kept]);
  }

  draw(ctx) {
    this.templates = ctx.planTemplates ?? [];
    this.template = this.templates.find((each) => each.id === ctx.templateId) ?? null;
    const template = this.template;
    if (!template) {
      this.head.replaceChildren(element("h2", "plan-template__title", "That plan template is gone"));
      this.chartBox.hidden = true;
      this.items.replaceChildren();
      return;
    }
    const area = ctx.tree.get(template.area_id);
    const back = button("‹ " + (area?.title ?? "Templates"), "Back to the Templates dashboard", () => this.run(() => this.app().open(template.area_id)));
    const apply = button("Apply to a Project…", "Make its phases, milestones and tasks in a project",
      () => this.run(() => applyToProjectDialog(this.app(), template, { returnFocus: apply, fallbackFocus: () => this.focusApply() })));
    apply.classList.add("plan-template__button--primary");
    apply.dataset.focusKey = "apply";
    const titles = element("div", "plan-template__titles");
    titles.append(element("h2", "plan-template__title", template.title),
      element("p", "plan-template__summary", summary(template, this.templates, ctx.plan)));
    const tools = element("div", "plan-template__tools");
    tools.append(
      button("+ Phase", "A phase of the template (p on the chart)", () => this.run(() => this.addItem("phase"))),
      button("+ Milestone", "A milestone of the template (m on the chart)", () => this.run(() => this.addItem("milestone"))),
      button("+ Block", "Another plan template, placed at a working day", () => this.run(() => this.addBlock())),
      button("+ Task", "A standard task of one of its phases or milestones", () => this.run(() => this.addTaskTo())),
      apply,
      button("Rename…", "Rename the template", () => this.run(() => this.rename())),
      button("Delete…", "Delete the template (projects made from it keep their plans)", () => this.run(() => this.remove())));
    this.head.replaceChildren(back, titles, tools,
      element("span", "plan-template__note", "Days are working days from the start: weekends and the timesheet's holidays are skipped when it is applied."));
    // Each head button can take the focus back after a redraw (show()), not only Apply.
    for (const node of this.head.querySelectorAll("button:not([data-focus-key])")) node.dataset.focusKey = `head:${node.textContent}`;
    this.chartBox.hidden = false;
    this.chart.draw({ rows: templateRows(template, this.templates), mode: "offsets", tools: [],
      empty: "Nothing in it yet: + Phase, or + Block" });
    const notes = textTemplatesIn(ctx.tree);
    this.items.replaceChildren(...template.items.map((item) => (item.kind === "block" ? this.blockCard(item)
      : this.itemCard(template, item, notes))));
  }

  itemCard(template, item, notes) {
    const node = element("section", `plan-template__item plan-template__item--${item.kind}`);
    const phase = template.items.find((each) => each.id === item.phase_id);
    const head = element("div", "plan-template__item-head");
    head.append(element("span", "plan-template__kind", item.kind === "phase" ? "Phase" : "◆ Milestone"),
      element("span", "plan-template__item-title", item.title),
      button("Edit…", "Its name and days", () => this.run(() => this.editItem(item.id))),
      button("Remove", "Take it out of the template", () => this.run(() => this.removeItem(item))));
    const facts = element("dl", "plan-template__facts");
    fact(facts, "Kind", item.kind === "phase" ? "Phase" : `Milestone${phase ? ` in ${phase.title}` : ""}`);
    fact(facts, "Start", `day ${item.start}`);
    fact(facts, "Length", item.kind === "phase" ? plural(item.end - item.start + 1, "working day") : "—");
    fact(facts, "Note from Template", this.noteChoice(item, notes));
    node.append(head, facts, this.tasksList(item));
    return node;
  }

  /** Note from template ▾: the text template its note is filled from when applied, or none. */
  noteChoice(item, notes) {
    const select = element("select", "plan-template__select");
    select.setAttribute("aria-label", `Note from template for "${item.title}"`);
    select.title = "When the plan is applied, its note is this text template, filled in";
    select.dataset.focusKey = `note-template-${item.id}`;
    const options = [["", "None"], ...notes.map((note) => [String(note.id), `📄 ${note.title}`])];
    // One gone from the tree (in the Trash) still says what it was; it is skipped on apply.
    if (item.note_template_id && !notes.some((note) => note.id === item.note_template_id)) {
      options.push([String(item.note_template_id), `📄 ${item.note_template_title ?? "A template"} (in the Trash)`]);
    }
    for (const [value, text] of options) {
      const option = element("option", "", text);
      option.value = value;
      select.append(option);
    }
    select.value = item.note_template_id ? String(item.note_template_id) : "";
    select.addEventListener("change", () => this.run(() => this.setNoteTemplate(item, select.value ? Number(select.value) : null)));
    return select;
  }

  tasksList(item) {
    const box = element("div", "plan-template__standard");
    const head = element("div", "plan-template__standard-head");
    head.append(element("span", "plan-template__label", "Standard Tasks"),
      button("+ Task", "A task it brings to every project", () => this.run(() => this.addTask(item))));
    box.append(head);
    const tops = item.tasks.filter((task) => task.parent_id === null);
    const all = this.template.items.flatMap((each) => each.tasks ?? []);
    if (!tops.length) {
      box.append(element("p", "plan-template__empty", "None yet"));
      return box;
    }
    const list = element("ul", "plan-template__tasks");
    for (const task of tops) {
      const li = element("li", "plan-template__task");
      const facts = templateTaskFacts(task, all);
      // The words wrap in what room is left; the buttons stay together on the task's row.
      const words = element("span", "plan-template__task-text", `☐ ${task.title}`);
      if (facts) words.append(element("span", "plan-template__task-facts", `· ${facts}`));
      const tools = element("span", "plan-template__task-tools");
      tools.append(button("Edit…", "Its name, length, who and after", () => this.run(() => this.editTask(task))),
        button("+ Subtask", "A subtask of it", () => this.run(() => this.addTask(item, task))),
        button("×", `Take "${task.title}" out`, () => this.run(() => this.removeTask(task))));
      li.append(words, tools);
      const subs = item.tasks.filter((each) => each.parent_id === task.id);
      if (subs.length) {
        const inner = element("ul", "plan-template__tasks plan-template__tasks--sub");
        for (const sub of subs) {
          const subLi = element("li", "plan-template__task");
          const subTools = element("span", "plan-template__task-tools");
          subTools.append(button("×", `Take "${sub.title}" out`, () => this.run(() => this.removeTask(sub))));
          subLi.append(element("span", "plan-template__task-text", `☐ ${sub.title}`), subTools);
          inner.append(subLi);
        }
        li.append(inner);
      }
      list.append(li);
    }
    box.append(list);
    return box;
  }

  blockCard(item) {
    const node = element("section", "plan-template__item plan-template__item--block");
    const inner = this.templates.find((each) => each.id === item.block_template_id) ?? null;
    const title = blockTitle(item, inner);
    const head = element("div", "plan-template__item-head");
    head.append(element("span", "plan-template__kind", "Block"), element("span", "plan-template__item-title", title));
    const facts = element("dl", "plan-template__facts");
    fact(facts, "Kind", "Block");
    fact(facts, "At Day", button(`day ${item.start}`, "The working day it starts on", () => this.run(() => this.editBlock(item))));
    fact(facts, "Length", plural(inner ? templateCounts(inner, this.templates).days : item.end - item.start + 1, "working day"));
    const actions = element("div", "plan-template__item-actions");
    const open = button("Open the Template ↗", "Its own page: change it there", () => this.app().showTemplate(item.block_template_id));
    open.disabled = !inner;
    actions.append(open, button("Remove", "Take the block out of this template", () => this.run(() => this.removeItem(item, title))));
    node.append(head, facts, actions);
    return node;
  }

  // ---- changes ----

  async changed(text) {
    await this.app().refreshTree();
    if (text) this.app().say(text);
  }

  addItem(kind) {
    const template = this.template;
    const phases = template.items.filter((item) => item.kind === "phase");
    const end = templateCounts(template, this.templates).days;
    return formDialog({
      title: kind === "phase" ? `New Phase in "${template.title}"` : `New Milestone in "${template.title}"`,
      fields: [
        { key: "title", label: kind === "phase" ? "Phase" : "Milestone" },
        { key: "start", label: kind === "phase" ? "Starts on Working Day" : "On Working Day", type: "number", value: String(kind === "phase" ? end : Math.max(end - 1, 0)) },
        ...(kind === "phase" ? [{ key: "length", label: "How Many Working Days", type: "number", value: "10" }] : []),
        ...(kind === "milestone" && phases.length ? [{ key: "phase", label: "In", type: "select", value: "",
          options: [["", "The project"], ...phases.map((phase) => [String(phase.id), phase.title])] }] : []),
      ],
      submit: "Add",
      run: async ({ title, start, length = "1", phase = "" }) => {
        const from = wholeDay(start);
        await this.app().planTemplatesApi.addItem(template.id, { kind, title: title.trim(), start: from,
          end: kind === "phase" ? from + Math.max(wholeDay(length), 1) - 1 : from, phaseId: phase ? Number(phase) : null });
        await this.changed(`${kind === "phase" ? "Phase" : "Milestone"} "${title.trim()}" added`);
      },
      fallbackFocus: () => this.focus(),
    });
  }

  addBlock() {
    return addBlockDialog(this.app(), this.template, { fallbackFocus: () => this.focus() });
  }

  /** The head's + Task: which phase or milestone it goes in, and the task. */
  addTaskTo() {
    const items = this.template.items.filter((item) => item.kind !== "block");
    if (!items.length) throw new Error("E: add a phase or a milestone first: standard tasks belong to one");
    return formDialog({
      title: `New Task in "${this.template.title}"`,
      fields: [
        { key: "item", label: "In", type: "select", options: items.map((item) => [String(item.id), `${item.title} (${item.kind})`]) },
        { key: "title", label: "Task" },
        ...this.scheduleFields(null),
      ],
      submit: "Add",
      run: async ({ item, title, ...values }) => {
        await this.app().planTemplatesApi.addTask(Number(item), title.trim(), null, templateSchedule(values));
        await this.changed("");
      },
      fallbackFocus: () => this.focus(),
    });
  }

  /** A row (or a diamond) opened on the chart: its own edit dialog; a block's rows are read-only. */
  openRow(row, mark) {
    if (row.readOnly) {
      this.app().say("Part of a block: Open the Template ↗ on the block's card to change it");
      return undefined;
    }
    return this.editItem(mark?.id ?? row.id);
  }

  editItem(itemId) {
    const item = this.template?.items.find((each) => each.id === itemId);
    if (!item) return undefined;
    if (item.kind === "block") return this.editBlock(item);
    return formDialog({
      title: `"${item.title}"`,
      fields: [
        { key: "title", label: item.kind === "phase" ? "Phase" : "Milestone", value: item.title },
        { key: "start", label: item.kind === "phase" ? "Starts on Working Day" : "On Working Day", type: "number", value: String(item.start) },
        ...(item.kind === "phase" ? [{ key: "end", label: "Ends on Working Day", type: "number", value: String(item.end) }] : []),
      ],
      submit: "Save",
      run: async ({ title, start, end }) => {
        const values = { title: title.trim(), start: wholeDay(start) };
        if (item.kind === "phase") values.end = wholeDay(end);
        await this.app().planTemplatesApi.updateItem(item.id, values);
        await this.changed(`"${values.title}" saved`);
      },
      fallbackFocus: () => this.focus(),
    });
  }

  editBlock(item) {
    const title = blockTitle(item, this.templates.find((each) => each.id === item.block_template_id));
    return formDialog({
      title: `The "${title}" Block`,
      fields: [{ key: "start", label: "At Day (working days from 0)", type: "number", value: String(item.start) }],
      submit: "Save",
      run: async ({ start }) => {
        const day = wholeDay(start);
        await this.app().planTemplatesApi.updateItem(item.id, { start: day });
        await this.changed(`"${title}" starts on day ${day}`);
      },
      fallbackFocus: () => this.focus(),
    });
  }

  async setNoteTemplate(item, noteId) {
    await this.app().planTemplatesApi.updateItem(item.id, { note_template_id: noteId });
    const name = this.app().tree.get(noteId)?.title ?? "the template";
    await this.changed(noteChoiceText(item.title, noteId ? name : null));
  }

  async moved(itemId, span) {
    const item = this.template?.items.find((each) => each.id === itemId);
    if (!item) return;
    // A block moves by its start only: its length is its template's.
    const values = item.kind === "phase" ? { start: Math.max(span.start, 0), end: Math.max(span.end, 0) } : { start: Math.max(span.start, 0) };
    if (item.kind === "block" && values.start === item.start) {
      this.app().redraw();
      return;
    }
    await this.app().planTemplatesApi.updateItem(itemId, values);
    await this.changed("");
  }

  removeItem(item, title = item.title) {
    return confirmDialog({
      title: "Remove from the Template",
      text: `Take "${title}" out of "${this.template.title}"${item.tasks?.length ? `, with its ${item.tasks.length} tasks` : ""}?`,
      confirm: "Remove",
      danger: true,
      run: async () => {
        await this.app().planTemplatesApi.removeItem(item.id);
        await this.changed(`"${title}" taken out`);
      },
      fallbackFocus: () => this.focus(),
    });
  }

  addTask(item, parent = null) {
    return formDialog({
      title: parent ? `New Subtask of "${parent.title}"` : `New Task in "${item.title}"`,
      // Only a top-level task goes on the chart when applied: a subtask has no length.
      fields: [{ key: "title", label: parent ? "Subtask" : "Task" }, ...(parent ? [] : this.scheduleFields(null))],
      submit: "Add",
      run: async ({ title, ...values }) => {
        await this.app().planTemplatesApi.addTask(item.id, title.trim(), parent?.id ?? null, parent ? {} : templateSchedule(values));
        await this.changed("");
      },
      fallbackFocus: () => this.focus(),
    });
  }

  editTask(task) {
    const top = task.parent_id === null;
    return formDialog({
      title: `"${task.title}"`,
      fields: [{ key: "title", label: top ? "Task" : "Subtask", value: task.title }, ...(top ? this.scheduleFields(task) : [])],
      submit: "Save",
      run: async ({ title, ...values }) => {
        const schedule = top ? templateSchedule(values) : {};
        if (templateWouldLoop(this.template, task.id, schedule.after_task_id)) throw new Error(LOOP_MESSAGE);
        await this.app().planTemplatesApi.updateTask(task.id, { title: title.trim(), ...schedule });
        await this.changed(`"${title.trim()}" saved`);
      },
      fallbackFocus: () => this.focus(),
    });
  }

  /** A template task's Length, Who (You or a role name) and After: blank length, not on the chart. */
  scheduleFields(task) {
    return [
      { key: "days", label: "Length in Working Days (blank: not on the chart)", type: "number", optional: true,
        value: task?.plan_days ? String(task.plan_days) : "", placeholder: "1–260" },
      { key: "who", label: "Who", optional: true, value: task?.role_name || "You", placeholder: "You, or a role such as Dev 1",
        suggestions: ["You", ...templateRoleNames(this.template)] },
      { key: "after", label: "After", type: "select", value: task?.after_task_id ? String(task.after_task_id) : "",
        options: templateAfterChoices(this.template, task?.id ?? null) },
    ];
  }

  async removeTask(task) {
    await this.app().planTemplatesApi.removeTask(task.id);
    await this.changed(`"${task.title}" taken out`);
  }

  rename() {
    const template = this.template;
    return formDialog({
      title: `Rename "${template.title}"`,
      fields: [{ key: "title", label: "Template Name", value: template.title }],
      submit: "Rename",
      run: async ({ title }) => {
        await this.app().planTemplatesApi.rename(template.id, title.trim());
        await this.changed("");
      },
      fallbackFocus: () => this.focus(),
    });
  }

  remove() {
    const template = this.template;
    // Refused before asking (the server refuses it too, in a race): focus stays on the page.
    const refused = blockInUseRefusal(this.templates, template.id);
    if (refused) {
      this.focus();
      throw new Error(refused);
    }
    return confirmDialog({
      title: "Delete Plan Template",
      text: `Delete "${template.title}"? Projects already made from it keep their plans.`,
      confirm: "Delete",
      danger: true,
      // One used as a block in another is refused ("Used as a block in …"): the dialog says so.
      run: async () => {
        await this.app().planTemplatesApi.remove(template.id);
        await this.app().open(template.area_id);
        await this.changed(`Plan template "${template.title}" deleted`);
      },
      fallbackFocus: () => this.focus(),
    });
  }

  onAction(action, row) {
    if (action === "newPhase") return this.run(() => this.addItem("phase"));
    if (action === "newMilestone") return this.run(() => this.addItem("milestone"));
    if (action === "addStory") return this.run(() => this.addTaskTo());
    if (action === "edit" && row && !row.readOnly) {
      return this.run(() => this.editItem(row.kind === "phase" || row.kind === "block" ? row.id : row.marks?.[0]?.id));
    }
    return undefined;
  }

  /** work: a function that opens a dialog or saves; a throw or a rejection goes to the status line. */
  run(work) {
    try {
      Promise.resolve(work()).catch((error) => this.app().fail(error));
    } catch (error) {
      this.app().fail(error);
    }
  }

  /** Back on Apply to a project… after its dialog, even when the head was drawn again meanwhile. */
  focusApply() {
    const apply = this.head.querySelector('[data-focus-key="apply"]');
    if (apply) apply.focus();
    else this.focus();
  }

  focus() {
    if (this.template) this.chart.focus();
    else this.section.focus({ preventScroll: true });
  }
}

function blockTitle(item, inner) {
  return item.block_title ?? inner?.title ?? "A missing template";
}

function wholeDay(text) {
  const value = Number(text);
  if (!Number.isInteger(value) || value < 0) throw new Error("Days are whole numbers from 0");
  return value;
}

function fact(list, label, value) {
  const box = element("div", "plan-template__fact");
  const body = element("dd", "plan-template__fact-value");
  if (value instanceof Node) body.append(value);
  else body.textContent = value;
  box.append(element("dt", "plan-template__label", label), body);
  list.append(box);
}

function button(text, title, onClick) {
  const node = element("button", "plan-template__button", text);
  node.type = "button";
  node.title = title;
  node.addEventListener("click", onClick);
  return node;
}

/** "Plan template · 6 working days · 3 phases · 1 block · used by 2 projects" */
function summary(template, templates, plan) {
  const counts = templateCounts(template, templates);
  return ["Plan template", plural(counts.days, "working day"), plural(counts.phases, "phase"), plural(counts.blocks, "block"),
    usageText(template, plan)].join(" · ");
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
