// The row of tabs over a grouped task list (spec 065, icons since spec 074): Late Tasks, Follow
// Up, Due This Week, Later, No Due Date (Today's Up Next adds Questions), each an icon
// (ui/icons.js) with its count in a badge (ui.css .badge). A tab with no tasks has a faint icon
// and no badge, and can still be chosen. The tooltip and accessible name say the group and its
// count. Drawn the same on a page's Tasks (hubs/hub-panel.js), Today's Up next and the Week
// tray; each caller keeps the chosen tab. A dashboard's tabbed card (spec 078) draws its tabs
// with it too: any list of tabs { key, label, icon, tone? }, and a count of null (Status,
// Portfolio) draws the icon alone, never faint.
//
//   taskTabs({ chosen, counts, label, tabs, onChoose(key) })   a role="tablist" <div class="task-tabs">;
//                                   counts: task-groups.js tabCounts, or { key: n | null }; label:
//                                   the list's name (the tablist's accessible name); tabs:
//                                   TASK_TABS by default. The tabs are for the mouse (tabIndex
//                                   -1): < > choose them from the keyboard.
//   badgeTone(key, tab?)            the tab's own tone when it has one; else "danger" (Late
//                                   Tasks), "info" (Follow Up, Questions), else "neutral"
//   tabName(tab, count)             the tab's tooltip and accessible name: "Follow Up · 1";
//                                   with a null count just its name ("Status")
import { TASK_TABS } from "./task-groups.js";
import { icon } from "../ui/icons.js";

export function badgeTone(key, tab = null) {
  if (tab?.tone) return tab.tone;
  if (key === "late") return "danger";
  if (key === "follow" || key === "questions") return "info";
  return "neutral";
}

export function tabName(tab, count) {
  return count === null ? tab.label : `${tab.label} · ${count}`;
}

export function taskTabs({ chosen, counts, label = "Task groups", tabs = TASK_TABS, onChoose = () => {} }) {
  const row = element("div", "task-tabs");
  row.setAttribute("role", "tablist");
  row.setAttribute("aria-label", label);
  for (const tab of tabs) {
    // null: a tab with no count (Status, Portfolio): its icon alone, never faint.
    const count = counts[tab.key] === null ? null : counts[tab.key] ?? 0;
    const node = element("button", `task-tabs__tab task-tabs__tab--${tab.key}${count === 0 ? " task-tabs__tab--empty" : ""}`);
    Object.assign(node, { type: "button", tabIndex: -1, title: tabName(tab, count) });
    node.dataset.tab = tab.key;
    node.setAttribute("role", "tab");
    node.setAttribute("aria-selected", String(tab.key === chosen));
    node.setAttribute("aria-label", tabName(tab, count));
    const glyph = icon(tab.icon);
    if (glyph) node.append(glyph);
    if (count) node.append(element("span", `badge badge--${badgeTone(tab.key, tab)}`, String(count)));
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
