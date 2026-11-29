// The row of tabs over a grouped task list (spec 065, icons since spec 074): Late Tasks, Follow
// Up, Due This Week, Later, No Due Date (Today's Up Next adds Questions), each an icon
// (ui/icons.js) with its count in a badge (ui.css .badge). A tab with no tasks has a faint icon
// and no badge, and can still be chosen. The tooltip and accessible name say the group and its
// count. Drawn the same on a page's Tasks (hubs/hub-panel.js), Today's Up next and the Week
// tray; each caller keeps the chosen tab.
//
//   taskTabs({ chosen, counts, label, tabs, onChoose(key) })   a role="tablist" <div class="task-tabs">;
//                                   counts: task-groups.js tabCounts; label: the list's name
//                                   (the tablist's accessible name); tabs: TASK_TABS by default.
//                                   The tabs are for the mouse (tabIndex -1): < > choose them
//                                   from the keyboard.
//   badgeTone(key)                  "danger" (Late Tasks), "info" (Follow Up, Questions), else "neutral"
//   tabName(tab, count)             the tab's tooltip and accessible name: "Follow Up · 1"
import { TASK_TABS } from "./task-groups.js";
import { icon } from "../ui/icons.js";

export function badgeTone(key) {
  if (key === "late") return "danger";
  if (key === "follow" || key === "questions") return "info";
  return "neutral";
}

export function tabName(tab, count) {
  return `${tab.label} · ${count}`;
}

export function taskTabs({ chosen, counts, label = "Task groups", tabs = TASK_TABS, onChoose = () => {} }) {
  const row = element("div", "task-tabs");
  row.setAttribute("role", "tablist");
  row.setAttribute("aria-label", label);
  for (const tab of tabs) {
    const count = counts[tab.key] ?? 0;
    const node = element("button", `task-tabs__tab task-tabs__tab--${tab.key}${count ? "" : " task-tabs__tab--empty"}`);
    Object.assign(node, { type: "button", tabIndex: -1, title: tabName(tab, count) });
    node.dataset.tab = tab.key;
    node.setAttribute("role", "tab");
    node.setAttribute("aria-selected", String(tab.key === chosen));
    node.setAttribute("aria-label", tabName(tab, count));
    const glyph = icon(tab.icon);
    if (glyph) node.append(glyph);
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
