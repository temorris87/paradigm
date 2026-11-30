// The Week page's tray: the open tasks to plan, grouped (Late Tasks, Follow Up, Due This Week,
// Later, No Due Date, each with its count: week/tray-model.js), each with where it is, when it is due, how much of it is
// placed and its estimate, to drag onto the week (or s: the first free slot); and the
// imported events waiting for a hub (To file). Under the tasks, Days Off: a Time Off and a Sick
// chip, dragged onto the week as a task is (onOffDown). It draws what it is given and reports what was
// done; CalendarPage decides the rest.
//
//   const side = new TaskSidebar(element, { onTaskDown(entry, event), onToggle(entry), onOpen(entry),
//                                           onFile(ids, hubId, after), onIgnore(ids, after), onFilter(),
//                                           onOffDown?(kind, event) });   kind: "time_off" | "sick"
//     after: the focus keys to land on once the rows are gone (side.focusPending(after))
//   side.draw({ tree, tasks, sessions, pending, hubs, today, monday, plan? })   hubs: the live hubs;
//     plan: for a story step's chip after its title ("US1 · Build")
//   Over the tasks, the task tabs (spec 065, 074, tasks/task-tabs.js): Late Tasks, Follow Up, ...
//   as icons with their counts; a group's tab shows its tasks alone, under no subheading. The
//   chosen tab is remembered in localStorage (TAB_STORE); a tab gone empty stays chosen; with
//   none remembered (or a stored "all" from before), the first group with tasks.
//   side.stepTab(step) -> the tab step (1, -1) away chosen (< >), wrapping round
//   side.filter -> { hubId, text }; side.show("tasks" | "file")
//     hubId: a hub's id, OTHER_NOTES or null (all); remembered in localStorage (HUB_STORE), the
//     search box isn't
//   side.focusedTask() -> task id of the tray row with the focus, or null
//   side.focusPending(keys) -> the focus to the first of keys in To file, else the list
//   side.focusRow(step) -> whether a row took the focus (0: the focused one, else the first;
//                          1 / -1: the next / previous)
import { whenText } from "../meetings/meeting-days.js";
import { groupForKind } from "../notes/hub-groups.js";
import { hubChoices } from "../tasks/tasks-model.js";
import { chip } from "../ui/chip.js";
import { focusFirstKey, keysAfterRemoving } from "../ui/dom.js";
import { OTHER_NOTES, trayCounts, trayGroups, trayTab, weekEnd } from "../week/tray-model.js";
import { OFF_KINDS } from "../week/time-off-model.js";
import { isTab, openingTab, stepTab } from "../tasks/task-groups.js";
import { taskTabs } from "../tasks/task-tabs.js";

export const HUB_STORE = "paradigm.week.trayHub";
export const TAB_STORE = "paradigm.week.trayTab";

export class TaskSidebar {
  constructor(root, handlers) {
    this.root = root;
    this.handlers = handlers;
    this.tab = "tasks";
    this.filter = { hubId: savedHub(), text: "" };
    // The tab remembered (null: none yet); groupTab is the one shown, worked out at each draw.
    this.savedGroupTab = savedTab();
    this.groupTab = this.savedGroupTab ?? "late";
    this.last = null; // the last draw's { data, today, monday }, to draw the tasks again on a tab
    this.tabs = element("div", "cal-side__tabs");
    this.tabs.setAttribute("role", "tablist");
    this.tasksTab = tabButton("To Plan", () => this.show("tasks"));
    this.fileTab = tabButton("To File", () => this.show("file"));
    this.tabs.append(this.tasksTab, this.fileTab);
    this.hubSelect = element("select", "cal-side__hub");
    this.hubSelect.setAttribute("aria-label", "Project or area");
    this.hubSelect.addEventListener("change", () => {
      this.filter.hubId = hubOfValue(this.hubSelect.value);
      saveHub(this.filter.hubId);
      this.handlers.onFilter();
    });
    this.search = element("input", "cal-side__search");
    Object.assign(this.search, { type: "search", placeholder: "Find a task" });
    this.search.setAttribute("aria-label", "Find a task");
    this.search.addEventListener("input", () => {
      this.filter.text = this.search.value;
      this.handlers.onFilter();
    });
    this.filters = element("div", "cal-side__filters");
    this.filters.append(this.hubSelect, this.search);
    this.groupTabs = element("div", "cal-side__group-tabs");
    this.list = element("ul", "cal-side__list");
    this.list.setAttribute("aria-label", "Tasks to plan");
    this.fileList = element("ul", "cal-side__list cal-side__list--file");
    this.fileList.setAttribute("aria-label", "Imported meetings waiting for a hub");
    this.daysOff = this.makeDaysOff();
    root.replaceChildren(this.tabs, this.filters, this.groupTabs, this.list, this.fileList, this.daysOff);
    this.show("tasks");
  }

  show(tab) {
    this.tab = tab;
    this.tasksTab.setAttribute("aria-selected", String(tab === "tasks"));
    this.fileTab.setAttribute("aria-selected", String(tab === "file"));
    this.filters.hidden = tab !== "tasks";
    this.daysOff.hidden = tab !== "tasks";
    this.groupTabs.hidden = tab !== "tasks";
    this.list.hidden = tab !== "tasks";
    this.fileList.hidden = tab !== "file";
  }

  makeDaysOff() {
    const foot = element("div", "cal-daysoff");
    const chips = element("div", "cal-daysoff__chips");
    chips.append(...OFF_KINDS.map(([kind, name]) => {
      const chip = element("div", `cal-offchip cal-offchip--${kind}`);
      chip.dataset.kind = kind;
      chip.title = `Drag onto a day's head for a whole day of ${name}, or onto a time for the rest of that day`;
      chip.append(element("span", "cal-offchip__grip"), element("span", "cal-offchip__name", name));
      chip.addEventListener("pointerdown", (event) => {
        if (event.button === 0) this.handlers.onOffDown?.(kind, event);
      });
      return chip;
    }));
    foot.append(element("h3", "cal-daysoff__label", "Days Off"), chips);
    return foot;
  }

  draw({ tree, tasks, sessions = [], pending, hubs, today, monday, plan = null }) {
    this.drawHubFilter({ tree, tasks, sessions }, today, monday);
    const count = this.drawTasks({ tree, tasks, sessions, plan }, today, monday);
    this.drawPending(pending, hubs);
    this.tasksTab.textContent = `To Plan · ${count}`;
    this.fileTab.textContent = `To File · ${pending.length}`;
  }

  /** < >: the tab step (1, -1) away; a click on a tab: that one. With the focus in the tray,
   * it goes to the first task shown. */
  stepTab(step) {
    this.chooseTab(stepTab(this.groupTab, step));
  }

  chooseTab(key, { focus = this.root.contains(document.activeElement) } = {}) {
    this.groupTab = key;
    this.savedGroupTab = key;
    saveTab(key);
    if (this.last) this.drawTasks(this.last.data, this.last.today, this.last.monday);
    if (!focus) return;
    if (this.tab !== "tasks") this.show("tasks");
    const first = this.list.querySelector(".cal-task");
    if (first) first.focus();
    else this.groupTabs.querySelector(`[data-tab="${key}"]`)?.focus();
  }

  focusedTask() {
    const row = document.activeElement?.closest?.(".cal-task");
    return row && this.list.contains(row) ? Number(row.dataset.task) : null;
  }

  /** j / k (step 1 / -1) from the row with the focus, or gt (0): it, else the first. On To file,
   * gt shows To plan first. Whether a row took the focus. */
  focusRow(step) {
    if (step === 0 && this.tab !== "tasks") this.show("tasks");
    const rows = [...this.list.querySelectorAll(".cal-task")];
    if (!rows.length) return false;
    const at = rows.indexOf(document.activeElement?.closest?.(".cal-task"));
    const row = rows[at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + step))];
    row.focus();
    return true;
  }

  drawHubFilter(data, today, monday) {
    const choices = hubChoices(data.tree, data.tasks, { until: weekEnd(monday) });
    const other = trayGroups(data, today, monday, { hubId: OTHER_NOTES }).length > 0;
    const offered = this.filter.hubId === OTHER_NOTES ? other : choices.some((hub) => hub.id === this.filter.hubId);
    // A saved hub with nothing left to plan (done, archived, on hold) falls back to All.
    if (this.filter.hubId !== null && !offered) {
      this.filter.hubId = null;
      saveHub(null);
    }
    this.hubSelect.replaceChildren(option("", "All projects and areas"),
      ...choices.map((hub) => option(String(hub.id), `${hub.title} (${groupForKind(hub.kind).label})`)),
      ...(other ? [option(OTHER_NOTES, "Other Notes")] : []));
    this.hubSelect.value = this.filter.hubId === null ? "" : String(this.filter.hubId);
  }

  drawTasks(data, today, monday) {
    this.last = { data, today, monday };
    const every = trayGroups(data, today, monday, this.filter);
    const counts = trayCounts(every);
    this.groupTab = openingTab(this.savedGroupTab, counts);
    const groups = trayTab(every, this.groupTab);
    this.groupTabs.replaceChildren(taskTabs({ chosen: this.groupTab, counts, label: "Tasks to plan: task groups",
      onChoose: (key) => this.chooseTab(key, { focus: true }) }));
    const count = every.reduce((sum, group) => sum + group.items.length, 0);
    if (!groups.length) {
      // With no task at all, why; with tasks under the other tabs, just this one empty.
      const empty = count ? "Nothing here" : this.filter.text || this.filter.hubId !== null
        ? "No open task matches" : "Nothing to plan: every task is done or delegated.";
      this.list.replaceChildren(element("li", "cal-side__empty", empty));
      return count;
    }
    const focused = this.focusedTask();
    this.list.replaceChildren(...groups.map((group) => {
      const item = element("li", `cal-group cal-group--${group.key}`);
      // A group's own tab shows its tasks under no subheading: the tab names them.
      const rows = element("ul", "cal-group__rows");
      rows.append(...group.items.map(({ entry, meta, estimate, chip: step }) => {
        const row = element("li", "cal-task");
        row.tabIndex = 0;
        row.dataset.task = String(entry.task.id);
        const grip = element("div", "cal-task__grip");
        const line = element("span", "cal-task__meta");
        meta.forEach(([text, tone], index) => {
          if (index) line.append(" · ");
          line.append(tone ? element("span", `cal-task__tone cal-task__tone--${tone}`, text) : text);
        });
        const head = element("span", "cal-task__head");
        head.append(element("span", "cal-task__title", entry.task.title || "(no text)"));
        // A story's step ("US1 · Build"): two steps of one story share its title.
        if (step) head.append(chip(step.text, step.tone));
        grip.append(head, line);
        grip.title = "Open its note";
        grip.addEventListener("pointerdown", (event) => {
          if (event.button === 0) this.handlers.onTaskDown(entry, event);
        });
        row.append(grip, element("span", `cal-task__estimate${estimate ? "" : " cal-task__estimate--none"}`, estimate || "est?"));
        return row;
      }));
      item.append(rows);
      return item;
    }));
    if (focused !== null) this.list.querySelector(`[data-task="${focused}"]`)?.focus();
    return count;
  }

  drawPending(pending, hubs) {
    if (!pending.length) {
      this.fileList.replaceChildren(element("li", "cal-side__empty", "Nothing to file: every imported meeting is in a hub."));
      return;
    }
    const sameTitle = (event) => pending.filter((each) => each.title.toLowerCase() === event.title.toLowerCase());
    this.fileList.replaceChildren(...pending.map((event, index) => {
      const row = element("li", "cal-file");
      const when = whenText({ day: event.day, time: event.time, end_time: event.end_time });
      row.append(element("span", "cal-file__title", event.title),
        element("span", "cal-file__meta", [when, event.recurring ? "recurring" : "", event.location].filter(Boolean).join(" · ")));
      const select = element("select", "cal-file__hub");
      select.setAttribute("aria-label", `Hub for ${event.title}`);
      select.append(option("", "Choose a hub…"), ...hubs.map((hub) => option(String(hub.id), `${hub.title} (${groupForKind(hub.kind).label})`)));
      if (event.hub_guess !== null && hubs.some((hub) => hub.id === event.hub_guess)) select.value = String(event.hub_guess);
      const twins = sameTitle(event);
      // Filed or ignored, the row goes with its button: the next row left (else the one before,
      // else the list) takes the focus, on the same button.
      const after = (ids, kind) => keysAfterGoing(pending, index, ids, kind);
      const file = button("File", "Make it a meeting in that hub", () => this.fileWith(select, [event.id], after([event.id], "file")));
      file.dataset.focusKey = `file-file-${event.id}`;
      const actions = element("div", "cal-file__actions");
      actions.append(select, file);
      if (twins.length > 1) {
        actions.append(button(`File All ${twins.length}`, `Every waiting "${event.title}" into that hub`,
          () => this.fileWith(select, twins.map((each) => each.id), after(twins.map((each) => each.id), "file"))));
      }
      const ignore = button("Don't Import", "Leave it out; later exports won't bring it back",
        () => this.handlers.onIgnore([event.id], after([event.id], "ignore")));
      ignore.dataset.focusKey = `file-ignore-${event.id}`;
      actions.append(ignore);
      row.append(actions);
      return row;
    }));
  }

  /** After a To file row went: the first of keys still there, else the list itself. */
  focusPending(keys) {
    if (focusFirstKey(this.fileList, keys)) return;
    this.fileList.tabIndex = -1;
    this.fileList.focus();
  }

  fileWith(select, ids, after) {
    if (!select.value) {
      select.focus();
      select.classList.add("is-missing");
      return;
    }
    this.handlers.onFile(ids, Number(select.value), after);
  }
}

// Rows going at once (File all) count as one: its neighbours are the nearest rows left.
function keysAfterGoing(pending, index, ids, kind) {
  const left = pending.filter((event, at) => at === index || !ids.includes(event.id));
  return keysAfterRemoving(left.map((event) => `file-${kind}-${event.id}`), left.indexOf(pending[index]));
}

function hubOfValue(value) {
  if (value === OTHER_NOTES) return OTHER_NOTES;
  return value && Number.isInteger(Number(value)) ? Number(value) : null;
}

// localStorage may be off (a private window): then the choice lasts only this page.
function savedHub() {
  try {
    return hubOfValue(localStorage.getItem(HUB_STORE) ?? "");
  } catch {
    return null;
  }
}

function saveHub(hubId) {
  try {
    if (hubId === null) localStorage.removeItem(HUB_STORE);
    else localStorage.setItem(HUB_STORE, String(hubId));
  } catch {
    // Not remembered; the filter still works.
  }
}

function savedTab() {
  try {
    const key = localStorage.getItem(TAB_STORE);
    return isTab(key) ? key : null;
  } catch {
    return null;
  }
}

function saveTab(key) {
  try {
    localStorage.setItem(TAB_STORE, key);
  } catch {
    // Not remembered; the tab still shows.
  }
}

function tabButton(text, onClick) {
  const node = element("button", "cal-side__tab", text);
  node.type = "button";
  node.setAttribute("role", "tab");
  node.addEventListener("click", onClick);
  return node;
}

function button(text, title, onClick) {
  const node = element("button", "cal-button", text);
  Object.assign(node, { type: "button", title });
  node.addEventListener("click", onClick);
  return node;
}

function option(value, text) {
  const node = element("option", "", text);
  node.value = value;
  return node;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
