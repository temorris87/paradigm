// The main window's sidebar: a list of links, each to its landing page (nothing folds). Today
// ("2 overdue") and Week ("24 h free"), a gap, Inbox, Projects, Areas, Resources and Archive
// with their counts, and Trash at the foot. The link of the page shown is lit; on a dashboard,
// its group's (a project lights Projects). The note window keeps the tree (notes/tree-view.js).
//
//   SIDEBAR_LINKS                        [{ key, label, title, part }] in order; part: "pages",
//                                        "groups" or "foot"
//   litLink({ view, tree, noteId })      the key of the link to light, or null (pure): view is
//                                        the PageViews key shown, or null for a dashboard
//   linkDetails({ tree, trash, overdue, freeMin })   { [key]: { text, tone } } (pure)
//   const links = new SidebarLinks(root, { onOpen(key), onBack(returnTo), onLeave() });
//   links.draw({ lit, details })         draw (again); the focus stays on the link it was on
//   links.focus()                        the lit link (else the first); remembers where it came from
//   openLink(notes, key)                 Enter or a click on a link: its page (notes: the NotesApp)
//   backFromSidebar(notes, to, page)     l: the focus back on to (the row it had) when it is still
//                                        on page (the main window's .app__note), else the page shown
//
// One focus stop: the links are buttons with a roving tabindex. j k move, Enter opens, l goes back
// to where the focus came from (onBack(element)), Escape leaves (layout/sidebar-keys.js).
import { hoursText } from "../week/capacity.js";
import { groupOf } from "../notes/hub-groups.js";
import { linkCounts } from "../pages/landing-model.js";
import { sidebarAction } from "./sidebar-keys.js";

export const SIDEBAR_LINKS = [
  { key: "today", label: "Today", title: "Now, the day, Up next, projects, the Inbox (g t)", part: "pages" },
  { key: "week", label: "Week", title: "Plan the week; the timesheet; on call (g w)", part: "pages" },
  { key: "inbox", label: "Inbox", title: "Notes not filed yet", part: "groups" },
  { key: "projects", label: "Projects", title: "Every project, most at risk first", part: "groups" },
  { key: "areas", label: "Areas", title: "Every area, most at risk first", part: "groups" },
  { key: "resources", label: "Resources", title: "Resources' folders and notes", part: "groups" },
  { key: "archive", label: "Archive", title: "Archived projects, areas, resources and people", part: "groups" },
  { key: "trash", label: "Trash", title: "Notes trashed in the last week: restore them from here", part: "foot" },
];

// Pages with a link of their own; a folder's page is in Resources.
const VIEW_LINKS = { home: "today", week: "week", inbox: "inbox", projects: "projects", areas: "areas", resources: "resources",
  archive: "archive", trash: "trash", folder: "resources" };
// Pages over a dashboard: the dashboard's group stays lit.
const OVER_DASHBOARD = new Set(["task", "history", "plan"]);
const LINK_KEYS = new Set(SIDEBAR_LINKS.map((link) => link.key));

export function litLink({ view = null, tree, noteId = null }) {
  if (view && VIEW_LINKS[view]) return VIEW_LINKS[view];
  if (view && !OVER_DASHBOARD.has(view)) return null;
  if (noteId === null || !tree?.has(noteId)) return null;
  const landing = groupOf(tree, noteId)?.landing ?? null;
  return LINK_KEYS.has(landing) ? landing : null;
}

export function linkDetails({ tree, trash = null, overdue = 0, freeMin = 0 }) {
  const counts = linkCounts({ tree });
  const count = (n) => ({ text: n ? String(n) : "", tone: "" });
  const trashed = trash?.entries?.length ?? 0;
  return {
    today: overdue ? { text: `${overdue} overdue`, tone: "late" } : { text: "", tone: "" },
    week: { text: `${hoursText(freeMin)} free`, tone: "" },
    inbox: count(counts.inbox),
    projects: count(counts.projects),
    areas: count(counts.areas),
    resources: count(counts.resources),
    archive: count(counts.archive),
    trash: count(trashed),
  };
}

export class SidebarLinks {
  constructor(root, { onOpen, onBack, onLeave }) {
    this.root = root;
    this.onOpen = onOpen;
    this.onBack = onBack;
    this.onLeave = onLeave;
    this.lit = null;
    this.returnTo = null;
    root.addEventListener("keydown", (event) => this.onKey(event));
    root.addEventListener("click", (event) => {
      const link = event.target.closest?.("[data-link]");
      if (link) this.onOpen(link.dataset.link);
    });
    // Where the focus came from (h, :nav, Tab, a click): l goes back there.
    root.addEventListener("focusin", (event) => {
      const from = event.relatedTarget;
      if (from instanceof Element && !root.contains(from)) this.returnTo = from;
    });
  }

  draw({ lit = null, details = {} }) {
    const focused = this.root.contains(document.activeElement) ? document.activeElement.dataset.link : null;
    this.lit = lit;
    const parts = new Map();
    for (const link of SIDEBAR_LINKS) {
      if (!parts.has(link.part)) {
        const part = document.createElement("div");
        part.className = `navigator__part navigator__part--${link.part}`;
        parts.set(link.part, part);
      }
      parts.get(link.part).append(this.link(link, details[link.key] ?? { text: "", tone: "" }));
    }
    this.root.replaceChildren(...parts.values());
    this.rove(focused ?? this.lit);
    if (focused) this.button(focused)?.focus();
  }

  link({ key, label, title }, { text, tone }) {
    const node = document.createElement("button");
    node.type = "button";
    node.dataset.link = key;
    node.className = `navigator__link${key === this.lit ? " navigator__link--lit" : ""}`;
    node.title = title;
    if (key === this.lit) node.setAttribute("aria-current", "page");
    const name = document.createElement("span");
    name.className = "navigator__link-name";
    name.textContent = label;
    const detail = document.createElement("span");
    detail.className = `navigator__link-detail${tone ? ` navigator__link-detail--${tone}` : ""}`;
    detail.textContent = text;
    node.append(name, detail);
    return node;
  }

  buttons() {
    return [...this.root.querySelectorAll("[data-link]")];
  }

  button(key) {
    return this.buttons().find((node) => node.dataset.link === key) ?? null;
  }

  /** One tab stop: the link key (else the first). */
  rove(key) {
    const buttons = this.buttons();
    const stop = buttons.find((node) => node.dataset.link === key) ?? buttons[0];
    for (const node of buttons) node.tabIndex = node === stop ? 0 : -1;
    return stop;
  }

  focus() {
    // From inside the page, before the focus moves: where l goes back to.
    const from = document.activeElement;
    if (from instanceof Element && from !== document.body && !this.root.contains(from)) this.returnTo = from;
    this.rove(this.lit)?.focus();
  }

  moveTo(index) {
    const buttons = this.buttons();
    const node = buttons[Math.max(0, Math.min(index, buttons.length - 1))];
    if (!node) return;
    this.rove(node.dataset.link);
    node.focus();
  }

  onKey(event) {
    const action = sidebarAction(event);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    const buttons = this.buttons();
    const at = buttons.indexOf(document.activeElement);
    switch (action) {
      case "next": return this.moveTo(at + 1);
      case "previous": return this.moveTo(Math.max(at - 1, 0));
      case "first": return this.moveTo(0);
      case "last": return this.moveTo(buttons.length - 1);
      case "open": return at >= 0 ? this.onOpen(buttons[at].dataset.link) : undefined;
      case "back": return this.onBack(this.returnTo);
      case "leave": return this.onLeave();
      default: return undefined;
    }
  }
}

export function openLink(notes, key) {
  notes.navigator.hide({ refocus: false });
  if (key === "today") notes.showView("home", "push");
  else if (key === "week") notes.calendarCommand();
  else notes.showView(key, "push");
}

/** A drawer closes again. A part drawn away or hidden since (another page shown) can't take
 * the focus back: the navigator gives it to the page shown. */
export function backFromSidebar(notes, to, page) {
  const usable = to instanceof Element && to.isConnected && page.contains(to) && !to.closest("[hidden], .topbar");
  if (!usable) {
    notes.navigator.hide();
    return;
  }
  notes.navigator.hide({ refocus: false });
  to.focus();
}
