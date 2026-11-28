// The landing pages the sidebar links to, each a ListPage (pages/list-page.js) in place of the
// dashboard, as People and Meetings: a title, a filter where it has one, "Filter by name /",
// its New button, the table and a footnote. What each lists is pages/landing-model.js.
//
//   const page = landingPage(key, sectionElement, { app, today? })   key: "projects" | "areas" |
//                "resources" | "inbox" | "archive" | "templates"; app() -> the NotesApp
//   page.show(ctx); page.focus(); page.opened() (PageViews, on a push: the first segment)
//
// Enter opens the row: a hub's dashboard, a folder's page, a note or a template in the note
// window (app.open sends those there). a is the page's New; F on the Inbox is File all….
import { ListPage } from "./list-page.js";
import { HUB_GROUPS } from "../notes/hub-groups.js";
import { newTemplateDialog } from "../templates/template-commands.js";
import { triageInbox } from "../triage/triage.js";
import { chip } from "../ui/chip.js";
import { toneOf } from "../ui/chip-tones.js";
import { dayText } from "../ui/dates.js";
import { areaRows, archiveRows, firstLine, inboxRows, projectCounts, projectRows, resourceRows, templateRows } from "./landing-model.js";

const EMPTY = "Nothing here yet";
const [INBOX, PROJECTS, AREAS, RESOURCES] = HUB_GROUPS;

const dash = (text) => (text === "" || text === null || text === undefined ? "—" : String(text));

function textCell(className, title, under = "") {
  const node = document.createElement("span");
  node.className = "landing__name";
  const main = document.createElement("span");
  main.className = "landing__title";
  main.textContent = title;
  node.append(main);
  if (under) {
    const sub = document.createElement("span");
    sub.className = "landing__under";
    sub.textContent = under;
    node.append(sub);
  }
  return [className, node];
}

const healthCell = (health) => ["landing__health", health.label ? chip(health.label, health.tone) : "—"];
const dayCell = (className, day, today) => [className, day ? dayText(day, { today }) : "—"];

/** Each page: its heading, columns, rows, cells, New and footnote. */
function pageSpecs(app, today) {
  const day = () => today();
  return {
    projects: {
      heading: "Projects",
      pills: { key: "view", choices: ({ tree }) => {
        const counts = projectCounts(tree);
        return [["active", `Active · ${counts.active}`], ["archived", `Archived · ${counts.archived}`]];
      } },
      rows: (ctx, values) => projectRows(ctx, values, day()),
      columns: ["Name", "Health", "Next due", "Open tasks", "Last status", "Area"],
      cells: (row) => [
        textCell("landing__cell-name", row.title, row.phase),
        healthCell(row.health),
        dayCell("landing__due", row.next, day()),
        ["landing__count", String(row.open)],
        textCell("landing__status", dash(row.status), row.logged ? `logged ${row.logged}` : ""),
        ["landing__dim", dash(row.area)],
      ],
      add: { label: "New project", run: () => app().newInGroup(PROJECTS) },
      footnote: (ctx, values) => (values.view === "archived" ? "Archived projects, by name: :restore on one brings it back"
        : "Most at risk first, then by name"),
    },
    areas: {
      heading: "Areas",
      rows: (ctx, values) => areaRows(ctx, values, day()),
      columns: ["Name", "Health", "Projects", "Open tasks", "Last status"],
      cells: (row) => [
        textCell("landing__cell-name", row.title),
        healthCell(row.health),
        ["landing__count", String(row.projects)],
        ["landing__count", String(row.open)],
        textCell("landing__status", dash(row.status), row.logged ? `logged ${row.logged}` : ""),
      ],
      add: { label: "New area", run: () => app().newInGroup(AREAS) },
      footnote: () => "Most at risk first, then by name. Open tasks count its projects' too",
    },
    resources: {
      heading: "Resources",
      rows: (ctx, values) => resourceRows(ctx, values),
      columns: ["Name", "Notes", "Linked folder"],
      cells: (row) => [
        row.folderId !== undefined ? folderName(row.title) : textCell("landing__cell-name", row.title),
        ["landing__count", String(row.notes)],
        ["landing__dim", dash(row.linked)],
      ],
      // Resources makes a note or a folder: the menu under the button. Escape or a choice gives
      // the focus back to the list, so the dialog it opens returns there too.
      add: { label: "New resource", run: (anchor, back) => app().newInGroup(RESOURCES, anchor, { back }) },
      footnote: () => "Folders first, then the resources in no folder, by name",
    },
    inbox: {
      heading: "Inbox",
      rows: (ctx, values) => inboxRows(ctx, values),
      columns: ["Note", "Created", "Links to"],
      cells: (row) => [
        textCell("landing__cell-name", row.title),
        dayCell("landing__dim", row.created, day()),
        ["landing__dim", dash(row.linksTo)],
      ],
      add: { label: "New note", run: () => app().newInGroup(INBOX) },
      footnote: (ctx, values, rows) => (rows.length ? "Newest first. F: File all…, one note at a time" : ""),
      onAction: (action) => {
        if (action === "fileAll") app().guard(triageInbox(app()));
        return false;
      },
    },
    archive: {
      heading: "Archive",
      rows: (ctx, values) => archiveRows(ctx, values),
      columns: ["Name", "Kind", "Archived on"],
      cells: (row) => [
        textCell("landing__cell-name", row.title),
        ["landing__kind", chip(row.kind, toneOf(row.kind))],
        dayCell("landing__dim", row.archived, day()),
      ],
      footnote: () => "By name. :restore on its page brings one back to its group",
    },
    templates: {
      heading: "Templates",
      rows: null, // templatesPage: the first lines load as it shows
      columns: ["Name", "First line"],
      cells: (row) => [textCell("landing__cell-name", row.title), ["landing__dim", dash(row.first)]],
      add: { label: "New template", run: () => app().guard(newTemplateDialog(app())) },
      footnote: () => "Put one into a note with :template in the note window",
    },
  };
}

function folderName(title) {
  const node = document.createElement("span");
  node.className = "landing__name landing__name--folder";
  // A folder drawn by its CSS (landing.css): no SVG namespace, no image.
  const glyph = document.createElement("span");
  glyph.className = "landing__folder";
  glyph.setAttribute("aria-hidden", "true");
  const main = document.createElement("span");
  main.className = "landing__title";
  main.textContent = title;
  node.append(glyph, main);
  return ["landing__cell-name", [node]];
}

export function landingPage(key, section, { app, today = () => new Date() }) {
  const spec = pageSpecs(app, today)[key];
  if (!spec) throw new Error(`no landing page "${key}"`);
  const lines = key === "templates" ? templateLines(app, () => page) : null;
  const add = spec.add ? { ...spec.add, run: () => spec.add.run(section.querySelector(".list-page__add"), () => page.focus()) } : undefined;
  const page = new ListPage(section, {
    name: key,
    heading: spec.heading,
    pills: spec.pills,
    filters: [],
    search: { key: "name", label: "Filter by name", cap: "/", inline: true },
    options: () => ({}),
    rows: spec.rows ?? ((ctx, values) => templateRows(ctx.tree, values, lines.load(ctx.tree))),
    columns: spec.columns,
    cells: spec.cells,
    empty: EMPTY,
    add,
    footnote: spec.footnote,
    onAction: spec.onAction,
    onOpen: (id) => openRow(app(), id),
    onLeave: () => app().leaveView(),
  });
  section.classList.add("landing");
  // Opened from its link, :projects or the palette, a page with a segmented filter starts on
  // its first segment (Projects: Active, Tyson 2026-11-28); Back keeps the one it had.
  if (spec.pills) page.opened = () => { page.values[spec.pills.key] = ""; };
  return page;
}

/** Enter on a row: a folder's page, else the note (a dashboard here; any other note opens in
 * the note window). */
function openRow(app, id) {
  if (typeof id === "string" && id.startsWith("folder:")) {
    app.navigator.hide({ refocus: false });
    app.showFolder(Number(id.slice("folder:".length)));
    return;
  }
  app.guard(app.open(id));
}

/** The templates' first lines: the tree has no text, so each template's is read once (again
 * when its version changes), and the page drawn again when they are in. */
function templateLines(app, page) {
  const lines = new Map();
  const loaded = new Map();
  let loading = false;
  return {
    load(tree) {
      const wanted = tree.children(null).filter((note) => note.kind === "template" && loaded.get(note.id) !== note.version);
      if (wanted.length && !loading) {
        loading = true;
        // Marked first: one that fails to load isn't asked for again on every draw.
        for (const note of wanted) loaded.set(note.id, note.version);
        Promise.all(wanted.map(async (note) => {
          const full = await app().api.get(note.id);
          lines.set(note.id, firstLine(full.body));
        })).catch(() => {}).finally(() => {
          loading = false;
          // Drawn even while hidden: making one opens it in the note window, which puts Live
          // over this page, and its row must be right when Back or Escape shows it again.
          const shown = page();
          if (shown?.ctx) shown.show(shown.ctx);
        });
      }
      return lines;
    },
  };
}
