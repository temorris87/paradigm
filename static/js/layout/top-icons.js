// The main window's top bar icons (spec 054), in three groups (spec 064): Today and Week; Inbox,
// Projects, Areas, Resources and Archive; then People, Templates, Trash and Settings. They took
// the sidebar's place. The page shown lights its icon; a dashboard lights its group's (a project
// lights Projects). Today carries the overdue count, the Inbox the notes not filed yet.
//
//   TOP_ICONS                          [{ key, label, keyAction?, part }] in the bar's order;
//                                      keyAction: the MAIN_KEYS action whose key the tooltip
//                                      names; part: "days", "para" or "tools" (the bar's
//                                      groups in index.html, a divider between each)
//   litIcon({ view, tree, noteId, templatesAreaId })   the key of the icon to light, or null
//                                      (pure): view is the PageViews key shown, or null for a
//                                      dashboard; Templates on the Templates area (spec 060)
//                                      and on a plan template's page
//   iconBadges({ tree, overdue })      { today?, inbox? }: { count, tone } for each badge shown;
//                                      none at 0 (pure)
//   iconTitle(icon, badge)             the tooltip: "Today  g t", "Today · 4 overdue  g t" (pure)
//   iconLabel(icon, badge)             the accessible name: "Today, 4 overdue" (pure)
//   drawTopIcons(bar, { lit, badges }) the icons in bar (index.html's [data-icon] buttons): lit,
//                                      badges, tooltips
//   openIcon(notes, key)               a click on one: its page (notes: the NotesApp); Templates
//                                      is the Templates area's dashboard (showView, spec 060)
import { groupOf } from "../notes/hub-groups.js";
import { linkCounts } from "../pages/landing-model.js";
import { capOf } from "../ui/key-hints.js";
import { MAIN_KEYS } from "./main-keys.js";

export const TOP_ICONS = [
  { key: "today", label: "Today", keyAction: "today", part: "days" },
  { key: "week", label: "Week", keyAction: "week", part: "days" },
  { key: "inbox", label: "Inbox", part: "para" },
  { key: "projects", label: "Projects", part: "para" },
  { key: "areas", label: "Areas", part: "para" },
  { key: "resources", label: "Resources", part: "para" },
  { key: "archive", label: "Archive", part: "para" },
  { key: "people", label: "People", part: "tools" },
  { key: "templates", label: "Templates", part: "tools" },
  { key: "trash", label: "Trash", part: "tools" },
  { key: "settings", label: "Settings", keyAction: "settings", part: "tools" },
];

const ICON_KEYS = new Set(TOP_ICONS.map((icon) => icon.key));
// Pages whose key is not their icon's: Today is &home; a folder's page is in Resources.
const VIEW_ICONS = { home: "today", folder: "resources" };
// Pages over a dashboard: the dashboard's group stays lit.
const OVER_DASHBOARD = new Set(["task", "history", "plan"]);

export function litIcon({ view = null, tree, noteId = null, templatesAreaId = null }) {
  if (view === "template") return "templates";
  if (!view && noteId !== null && noteId === templatesAreaId) return "templates";
  if (view) {
    const key = VIEW_ICONS[view] ?? view;
    if (ICON_KEYS.has(key)) return key;
    if (!OVER_DASHBOARD.has(view)) return null;
  }
  if (noteId === null || !tree?.has(noteId)) return null;
  const landing = groupOf(tree, noteId)?.landing ?? null;
  return ICON_KEYS.has(landing) ? landing : null;
}

export function iconBadges({ tree, overdue = 0 }) {
  const badges = {};
  if (overdue > 0) badges.today = { count: overdue, tone: "danger" };
  const inbox = tree ? linkCounts({ tree }).inbox : 0;
  if (inbox > 0) badges.inbox = { count: inbox, tone: "info" };
  return badges;
}

// What a badge's number means, in words.
const BADGE_WORDS = { today: "overdue", inbox: "to file" };

function badgeWords(icon, badge) {
  return badge ? `${badge.count} ${BADGE_WORDS[icon.key] ?? ""}`.trim() : "";
}

function keyText(icon) {
  const entry = icon.keyAction ? MAIN_KEYS.find((each) => each.action === icon.keyAction) : null;
  return entry ? capOf(entry) : "";
}

export function iconTitle(icon, badge = null) {
  const words = badgeWords(icon, badge);
  const name = words ? `${icon.label} · ${words}` : icon.label;
  const key = keyText(icon);
  return key ? `${name}  ${key}` : name;
}

export function iconLabel(icon, badge = null) {
  const words = badgeWords(icon, badge);
  return words ? `${icon.label}, ${words}` : icon.label;
}

export function drawTopIcons(bar, { lit = null, badges = {} }) {
  for (const icon of TOP_ICONS) {
    const button = bar.querySelector(`[data-icon="${icon.key}"]`);
    if (!button) continue;
    const badge = badges[icon.key] ?? null;
    if (icon.key === lit) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
    button.title = iconTitle(icon, badge);
    button.setAttribute("aria-label", iconLabel(icon, badge));
    let mark = button.querySelector(".topbar__badge");
    if (!badge) {
      mark?.remove();
      continue;
    }
    if (!mark) {
      mark = document.createElement("span");
      mark.setAttribute("aria-hidden", "true");
      button.append(mark);
    }
    // The shared count badge (ui.css .badge), placed by topbar.css.
    mark.className = `badge badge--${badge.tone} topbar__badge`;
    mark.textContent = String(badge.count);
  }
}

export function openIcon(notes, key) {
  if (key === "today") notes.showView("home", "push");
  else if (key === "week") notes.calendarCommand();
  else notes.showView(key, "push");
}
