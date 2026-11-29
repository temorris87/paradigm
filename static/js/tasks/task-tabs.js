// The row of tabs over a grouped task list (spec 065): All, Late Tasks, Follow Up, Due This
// Week, Later, No Due Date, each with its count in a badge (ui.css .badge). A tab with no
// tasks has no badge and is dimmed, and can still be chosen. Drawn the same on a page's Tasks
// (hubs/hub-panel.js), Today's Up next and the Week tray; each caller keeps the chosen tab.
//
//   taskTabs({ chosen, counts, label, onChoose(key) })   a role="tablist" <div class="task-tabs">;
//                                   counts: task-groups.js tabCounts; label: the list's name
//                                   (the tablist's accessible name). The tabs are for the mouse
//                                   (tabIndex -1): < > choose them from the keyboard.
//   badgeTone(key)                  "danger" (Late Tasks), "info" (Follow Up), else "neutral"
//   tabName(tab, count)             the tab's accessible name: "Late Tasks, 2"
import { TASK_TABS } from "./task-groups.js";

export function badgeTone(key) {
  if (key === "late") return "danger";
  if (key === "follow") return "info";
  return "neutral";
}

export function tabName(tab, count) {
  return `${tab.label}, ${count}`;
}

export function taskTabs({ chosen = "all", counts, label = "Task groups", onChoose = () => {} }) {
  const row = element("div", "task-tabs");
  row.setAttribute("role", "tablist");
  row.setAttribute("aria-label", label);
  for (const tab of TASK_TABS) {
    const count = counts[tab.key] ?? 0;
    const node = element("button", `task-tabs__tab${count ? "" : " task-tabs__tab--empty"}`);
    Object.assign(node, { type: "button", tabIndex: -1 });
    node.dataset.tab = tab.key;
    node.setAttribute("role", "tab");
    node.setAttribute("aria-selected", String(tab.key === chosen));
    node.setAttribute("aria-label", tabName(tab, count));
    node.append(element("span", "task-tabs__label", tab.label));
    if (count) node.append(element("span", `badge badge--${badgeTone(tab.key)}`, String(count)));
    row.append(node);
  }
  row.addEventListener("click", (event) => {
    const tab = event.target.closest?.("[data-tab]");
    if (!tab) return;
    // The list around the row is the focus stop; its own click handler must not take this one.
    event.stopPropagation();
    onChoose(tab.dataset.tab);
  });
  return row;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
