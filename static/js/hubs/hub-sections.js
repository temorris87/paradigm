// THE table of the sections on a page: which sections each kind of note has, in order, and
// the rows each one lists. New record types become new rows here, and their key goes in
// SECTION_ORDER. Decisions, questions and templates have none; a plain note has Tasks and
// Files. Pure.
//
// Roll-up: a task, question or decision shows on the project (or note) it belongs to, and on
// nothing above it: an area lists its own, and one line per project with that project's
// counts (the Projects section).
//
//   sectionsFor(note)          the sections for a hub, person or meeting note, in page order
//   dashboardFor(note, ctx)    the main window's lanes { wide: [...], cards: [...], act: [...],
//                              know: [...], emptyLine, foot, main }, or null; each lane's entries
//                              a section, or a tabbed card { key, card: true, tabs: [sections] }
//                              (spec 078: one card, its sections behind a row of tabs, only the
//                              chosen one drawn: hub-page.js, tabbed-card.js); emptyLine "none":
//                              every section draws its own empty line; cards: a row of equal cards
//                              over the lanes, each a column of its own (a person's); foot: a
//                              line under the lanes (the Templates area's); main: the key of
//                              the main list card (Tasks, a person's Tasks) or null; stops:
//                              "sections": Tab / Shift+Tab stop at each section and tabbed card,
//                              not each lane (a person's); the Templates area
//                              (ctx.templatesAreaId) has a layout of its own
//   section.rows(ctx, note)    [{ id, title, depth, detail, date?, cells?, muted?, late?, actions?,
//                              snippet?, at?, task?, file?, template?, addSubtask?, next?,
//                              health?, statusEntry?, statusHistory?, box?, bar?, pre?,
//                              cellClasses?, folder?, tip?, chip?, chips?, bullet?, doc?,
//                              reveal?, inert?, meta?, context?, subheading?, count?, group?,
//                              overdue?, under? }]
//                              subheading: a task group's key ("late", ... "done"): a line
//                              heading the rows under it (title, count), not a row the cursor
//                              stops on (tasks/task-groups.js); group: a task row's group;
//                              overdue: a Late Tasks row, or a follow-up whose day is gone by
//                              (the note window's "1 late", with no red dot on the row)
//                              under: { text, mono? } a line under the row, plain text (faint
//                              mono: a text template's first lines)
//                              chips: [{ text, tone }] shared chips before the detail;
//                              bullet: a mark before the title ("○" a topic); doc: Markdown
//                              drawn as the whole row (a person's Notes); reveal: the row
//                              unfolds the sections marked reveal (Together's Archived);
//                              inert: a fact, nothing opens; meta: a line under the title
//                              (kind · hub · day); context: one plain line under that (a
//                              person's Backlinks)
//                              folder: a linked folder's id (the Files section's folder rows);
//                              chip: { text, tone, lead: true } a kind chip before the title (Agreed)
//                              tip: the row's hover text
//                              box: drawn boxed (the newest status); bar: { left, width,
//                              today } in parts of one (Portfolio); pre: text kept as written
//                              (the digest); health: on_track | at_risk | blocked (its colour)
//                              date: its day, in a column of its own at the row's end;
//                              cells: a table row's columns (an area's Projects)
//                              ctx: { tree, people, meetings, records, links, mentions, tasks,
//                              sessions, plan, files, planTemplates, templatesAreaId (the
//                              Templates area's id), templateLines (Map id -> a text template's
//                              first lines), expanded: Set of task ids
//                              shown in place with their subtasks, today, captures: { source,
//                              list }: the open note's captures (notes/capture-actions.js),
//                              body: { id, text }: the open owner's own text (a person's
//                              Notes card), linkTexts: the texts of
//                              the notes linking to a person (notes/link-texts.js), revealed:
//                              a person's Archived unfolded under Together (hub-page.js) }
//                              task: a task's id (Tasks, Waiting on, I owe): Enter opens its
//                              page; expanded (Tasks' top rows): whether it is open in place
//                              (static/js/people/people-model.js, static/js/meetings/
//                              meetings-model.js, static/js/records/records-model.js,
//                              static/js/notes/links.js, static/js/notes/mentions.js)
//                              actions: [{ key, label }]: "role", "remove", "answer", "done",
//                              "edit", "delegate", "takeBack", "history" (hub-actions.js runs
//                              them); snippet: Markdown shown under the row (a mention's
//                              context, a task's notes); at: { field, line } to open it at
//   section.label              its name, or (owner) -> name ("Waiting on Priya")
//   section.detail(rows, ctx, owner)   beside the heading ("3 open")
//   section.empty(note)        what it says when it has no rows
//   section.add                { label } of its add button (hub-actions.js), or null
//   section.menu               { label } of its heading's "···" menu button (hub-actions.js
//                              menu: the Files section's), or none
//   section.folded             folded until opened (remembered per browser: hub-folds.js)
//   section.tabs               a grouped task list (groupedTaskRows): tabs over it choose a group
//                              (tasks/task-tabs.js; the choice remembered in hub-folds.js)
//   section.allTab             an All tab before the groups' (a person's Tasks alone, spec 088),
//                              the tab it opens on: every open task, in the groups' order
//   section.base               the section whose add button and row buttons it shares
//                              ("openQuestions" adds a question), or none
//   section.footer(ctx, owner)  { text, tab, count } of the line under its rows, with History ↗
//                              (a project's now-and-next sections: what the History page holds;
//                              tab: the History tab it opens on; count: History's on that tab).
//                              With no rows but a count, the section stays in its column for it
//   section.history            the History tab an item on the Nothing yet line opens (a
//                              project's Answered questions), for a section with no rows of its own
// A project's page shows now and next, this week on (DASHBOARD_LAYOUT.project): open tasks, and
// one tabbed card of its meetings (Next, Last, then the earlier ones), open questions, its
// decisions, people, notes and files; the rest is on its History page (static/js/history/). Its row fields besides the above: chip: { text, tone,
// lead? } a status chip after the title (lead: before it); lead: a small label first ("Next");
// avatar: initials before the title. Its Outcome is a line in its head (dash-head.js, spec 075;
// e edits it)
//   section.reveal             shown only once its lane's reveal row is opened
//   section.caption(owner, ctx) a quiet line under its rows on the dashboard (a person's
//                              Backlinks, They Owe Me), or none
//   section.icon, section.tone, section.tabLabel, section.count(rows, ctx, owner)   as a tab of a
//                              tabbed card: its icon (ui/icons.js), its badge's tone (Questions:
//                              info), its name there when not its label ("Questions"), its count
//                              (rows.length when none; null: no count, as Status and Portfolio)
//   section.live               nothing is added while its owner is archived (no add button, no tools)
//   section.tools(owner, rows) [{ label, title, action, end? }] more heading buttons (hub-panel.js):
//                              a click runs that command (a project's Phases: Apply Plan Template…, Gantt)
// A project's Phases: one strip, a pill per phase (plan/phase-state.js phaseCards), drawn by
// hubs/phase-cards.js (section.strip: the heading's label and buttons in the row's one line). A phase's dashboard (DASHBOARD_LAYOUT.phase): its Tasks and Milestones,
// then the meetings, decisions, open questions and files under the phase note (its Outcome is a
// line in its head, as a project's).
import { archivedProjectsIn, projectsIn } from "./hub-areas.js";
import { allMeetings, attendeesOf, attendeesText, meetingsOn, meetingsWith, shortTitle } from "../meetings/meetings-model.js";
import { localDay, meetingEnded, whenText } from "../meetings/meeting-days.js";
import { groupForKind, hubOf, inRecordBelow, isArchived, isMeeting, phaseOf } from "../notes/hub-groups.js";
import { Links, linksInto } from "../notes/links.js";
import { mentionsOf } from "../notes/mentions.js";
import { contextLine, kindLabel, linkLine } from "../notes/backlink-context.js";
import { resolveLink } from "../notes/resolve.js";
import { hubLinks, peopleOn, rolesText, workText } from "../people/people-model.js";
import { isOpen, peopleOf, recordsOn } from "../records/records-model.js";
import { openCount, subtaskText, taskTree, tasksOn, waitingOn } from "../tasks/tasks-model.js";
import { dueText as groupDueText, followText, groupTasks, wasDueText } from "../tasks/task-groups.js";
import { Files, fileDir, filesOn, folderSummary, foldersOf } from "../files/files-model.js";
import { Plan, daysBetween, milestonesOf, nextMilestone, phasesOf, shortDay, slipOf, slipText } from "../plan/plan-model.js";
import { phaseCards, phaseTaskEntries, phasesSummary } from "../plan/phase-state.js";
import { initials, projectFactsText, statusText } from "./project-facts.js";
import { dayText, daysAgo } from "../ui/dates.js";
import { StatusLogs, digest, firstSentence, healthLabel, healthOf } from "../status/status-model.js";
import { portfolioBars } from "../plan/plan-rows.js";
import { firstName, lastTogether, meetingsThisMonth, owedTo, soonDay, toRaise } from "../people/one-on-one.js";
import { historyCounts } from "../history/history-model.js";
import { agreedRows } from "../notes/capture-model.js";
import { noteTemplateUses, templateCounts, templateOutline, textTemplatesIn, usageText } from "../templates/templates-model.js";

const REMOVE = Object.freeze({ key: "remove", label: "Remove" });
const ROLE = Object.freeze({ key: "role", label: "Role…" });
const ANSWER = Object.freeze({ key: "answer", label: "Answer…" });
const DONE = Object.freeze({ key: "done", label: "Done" });
const UNDONE = Object.freeze({ key: "done", label: "Reopen" });
const EDIT = Object.freeze({ key: "edit", label: "Edit…" });
const DELEGATE = Object.freeze({ key: "delegate", label: "Delegate…" });
const TAKE_BACK = Object.freeze({ key: "takeBack", label: "Take Back" });
const DELETE = Object.freeze({ key: "remove", label: "Delete" });
const HISTORY = Object.freeze({ key: "history", label: "History" });
const RAISED = Object.freeze({ key: "done", label: "Raised" });

// Which sections each kind shows, top to bottom ("note": a plain note).
export const SECTION_ORDER = {
  project: ["plan", "tasks", "questions", "decisions", "meetings", "files", "notes", "people"],
  area: ["projects", "tasks", "questions", "decisions", "meetings", "files", "notes", "people"],
  // A resource is a plain note (in a folder): its tasks and files, as any note.
  resource: ["tasks", "files"],
  // Agreed: what was captured from it (028), in place of its Questions and Decisions; its
  // Tasks are those on the meeting itself, not the ones captured from it.
  meeting: ["agreed", "tasks", "files"],
  phase: ["tasks", "milestones", "files", "notes"],
  milestone: ["tasks", "files"],
  note: ["tasks", "files"],
  person: ["waiting", "owe", "raise", "active", "archived", "backlinks"],
};

// The main window's dashboard: two lanes under the card, the chart and the text. Act holds
// what needs doing, Know what is looked up; each section keeps its place, full or empty.
// wide: full width over the two lanes (a project's Phases strip, an area's Projects card).
// { card, tabs }: a tabbed card (spec 078), its sections behind a row of tabs, only the chosen
// one drawn; in a lane it takes the lane's height, in wide it keeps --card-cap.
// emptyLine "none": every section and card shows its own empty line (no "Nothing yet:" line).
// main: the lane's main list card, which takes the height its lane's other cards leave (spec
// 077: the dashboard fits the window; every card's rows scroll inside it).
export const DASHBOARD_LAYOUT = {
  // Now and next (Figma 88:2868): its status is in the head, its history on its History page.
  project: {
    // Its phases first, one strip, across both lanes.
    wide: ["phases"],
    act: ["openTasks"],
    know: [{ card: "projectCard", tabs: ["nextMeetings", "projectQuestions", "latestDecisions", "projectPeople", "notes", "files"] }],
    emptyLine: "none",
    main: "openTasks",
  },
  // Figma 90:2964: the Projects table (or the Portfolio) over Tasks and one card of the rest.
  area: {
    wide: [{ card: "areaProjects", tabs: ["projects", "portfolio"] }],
    act: ["tasks"],
    know: [{ card: "areaCard", tabs: ["areaMeetings", "areaStatus", "questions", "decisions", "people", "notes", "files"] }],
    emptyLine: "none",
    main: "tasks",
  },
  // The Templates area (spec 060, Figma 66:1952): used in place of the area's for the one area
  // the server keeps the templates in (ctx.templatesAreaId). foot: a line under both lanes.
  templates: {
    act: ["planTemplates"],
    know: ["textTemplates"],
    foot: "The area can't be trashed while it holds templates.",
  },
  // A phase, like a project (Figma 92:3133): what to do in it, then one card of what is known.
  phase: {
    act: ["phaseTasks", "phaseMilestones"],
    know: [{ card: "phaseCard", tabs: ["phaseMeetings", "phaseDecisions", "phaseQuestions", "phaseFiles"] }],
    emptyLine: "none",
    main: "phaseTasks",
  },
  // A person as 1:1 prep (spec 088, Figma 104:3402): their Tasks, both ways, the main card
  // two-thirds wide; beside it To Raise over one tabbed card of Backlinks, Notes and Together
  // (person-cards.css). Archived unfolds inside Together. Tab stops at each of the three.
  person: {
    act: ["personTasks"],
    know: ["raise", { card: "personCard", tabs: ["personBacklinks", "personNotes", "together"] }],
    emptyLine: "none",
    main: "personTasks",
    stops: "sections",
  },
};

// A project's columns in an area's Projects table ("Open": tasks · questions, "4 · 1?").
export const PROJECT_CELLS = ["Health", "Latest Status", "Updated", "Next Milestone", "Open"];

export const HUB_SECTIONS = [
  {
    key: "where",
    label: "Where I Am",
    // Its status log: the newest entry in full, two older ones on a line each, then History.
    rows: (ctx, hub) => statusRows(ctx, hub),
    detail: () => "status log",
    empty: () => "Nothing logged yet: Log status (S) says where it stands",
    add: { label: "Log Status" },
  },
  {
    key: "portfolio",
    label: "Portfolio",
    // A bar per project across the span of their plans (gp: the full chart).
    rows: (ctx, area) => portfolioBars(ctx.tree, plan(ctx), area.id, localDay(ctx.today ?? new Date())).map((row) => ({
      id: row.id, title: row.label, depth: 0, detail: row.detail || row.badge, bar: { left: row.left, width: row.width, today: row.today },
      late: row.late, muted: row.muted,
    })),
    detail: () => "plans side by side",
    empty: () => "No projects in this area yet",
    add: null,
    icon: "portfolio",
    count: () => null,
  },
  {
    key: "digest",
    label: "Weekly Digest",
    // The week in a few lines from the projects' status logs, to paste in an update.
    rows: (ctx, area) => [{ id: area.id, title: "", depth: 0, pre: digest(ctx, area, ctx.today ?? new Date()), digest: true }],
    detail: () => "from status logs",
    empty: () => "",
    add: { label: "Copy", plain: true },
  },
  {
    key: "projects",
    label: "Projects",
    // Live ones first (on hold ones muted), then archived ones, muted.
    rows: (ctx, area) => [
      ...projectsIn(ctx.tree, area.id).map((project) => ({
        id: project.id, title: project.title, depth: 0,
        detail: [statusText(project), projectCounts(ctx, project), projectFactsText(ctx, project)].filter(Boolean).join(" · "),
        cells: projectCells(ctx, project),
        cellClasses: projectCellClasses(ctx, project),
        muted: project.status === "on_hold",
        late: projectLate(ctx, project),
        actions: [{ key: "remove", label: "Take Out" }],
      })),
      ...archivedProjectsIn(ctx.tree, area.id).map((project) => ({
        id: project.id, title: project.title, depth: 0, detail: "archived",
        cells: ["archived", "", "", "", "", ""], date: shortDay(dayOf(project.archived_at), localDay(ctx.today ?? new Date())), muted: true,
      })),
    ],
    detail: (rows) => counted(rows.filter((row) => !row.muted).length, "live"),
    empty: () => "No projects in this area yet",
    add: { label: "Add Project" },
    columns: PROJECT_CELLS,
    icon: "projects",
    count: (rows) => rows.filter((row) => !row.muted).length,
  },
  {
    key: "questions",
    label: "Questions",
    // Open first, oldest first (they have waited longest); then answered ones, muted.
    rows: (ctx, owner) => questionRows(ctx, owner),
    detail: (rows) => counted(rows.filter((row) => !row.muted).length, "open"),
    empty: (owner) => owner.kind === "meeting"
      ? "No questions from this meeting yet. Select text in the notes and right-click to add one."
      : "No questions yet. Select text in a note and right-click to add one.",
    add: { label: "New Question" },
    icon: "question",
    tone: "info",
    count: (rows) => rows.filter((row) => row.open && !row.muted).length,
  },
  {
    key: "openQuestions",
    label: "Open Questions",
    base: "questions",
    rows: (ctx, owner) => questionRows(ctx, owner).filter((row) => row.open),
    detail: (rows) => String(rows.length),
    empty: () => "No open questions. Select text in a note and right-click to add one.",
    add: { label: "New Question" },
  },
  {
    key: "answeredQuestions",
    label: "Answered Questions",
    base: "questions",
    rows: (ctx, owner) => questionRows(ctx, owner).filter((row) => !row.open),
    detail: (rows) => String(rows.length),
    empty: () => "No answered questions yet",
    add: null,
    folded: true,
  },
  {
    key: "plan",
    label: "Plan",
    // The project's phases by start day, then its milestones by day; the dashboard's Gantt
    // chart shows the same.
    rows: (ctx, project) => planRows(ctx, project),
    detail: (rows) => counted(rows.filter((row) => row.kind === "phase").length, "phases"),
    empty: () => "No phases yet. Add one, or apply a plan template on the dashboard.",
    add: { label: "New Phase" },
  },
  {
    key: "phases",
    label: "Phases",
    live: true,
    // One strip (spec 078): its label, a pill per phase and its buttons on one line; j k reach
    // it, h l cross its pills, Enter opens one.
    strip: true,
    rows: (ctx, project) => [{ id: project.id, title: "Phases", depth: 0, detail: "",
      cards: phaseCards(ctx.tree, plan(ctx), project.id, localDay(ctx.today ?? new Date()), (note) => countedTasks(ctx, note)) }],
    detail: (rows) => phasesSummary(rows[0]?.cards ?? []),
    empty: () => "No phases yet",
    add: { label: "Phase" },
    // No Gantt tool until there is a phase to chart (spec 071 check 17); g p still opens it.
    tools: (project, rows) => [
      ...(project.archived_at ? [] : [{ label: "Apply Plan Template…", title: "Make phases, milestones and tasks from a plan template",
        action: "applyTemplate" }]),
      ...(rows && !rows[0]?.cards?.length ? []
        : [{ label: "Gantt", title: "The full plan: drag phases and milestones (g p)", action: "plan", end: true }]),
    ],
  },
  {
    key: "phaseTasks",
    label: "Tasks",
    base: "tasks",
    // The tasks on the phase note and its milestones (the API's counts' scope), as an area's Tasks lists them.
    // Grouped under the task lists' subheadings (tasks/task-groups.js), done ones last.
    rows: (ctx, phase) => groupedTaskRows(ctx, phase, phaseTaskEntries(ctx.tree, ctx.tasks, plan(ctx), phase.id),
      (entry, key) => taskRows(ctx, phase, entry, { delegate: key !== "follow" })),
    tabs: true,
    detail: (rows) => counted(rows.filter((row) => row.depth === 0 && row.task && !row.done).length, "open"),
    empty: () => "No tasks in this phase yet",
    add: { label: "Task" },
  },
  {
    key: "phaseMilestones",
    label: "Milestones",
    base: "milestones",
    // ◆, its day and "was …" when it moved; Space marks it reached, t shows its date history.
    rows: (ctx, phase) => milestonesOf(ctx.tree, plan(ctx), phase.id).map((entry) => phaseMilestoneRow(ctx, entry)),
    detail: (rows) => counted(rows.filter((row) => !row.done).length, "to come"),
    empty: () => "No milestones in this phase yet",
    add: { label: "Milestone" },
  },
  {
    key: "phaseMeetings",
    label: "Meetings",
    base: "meetings",
    // The meetings under the phase note: Next, Last, the earlier ones, then the rest to come.
    rows: (ctx, phase) => nextAndLast(ctx, phase, meetingsUnder(ctx, phase)),
    detail: (rows) => String(rows.length),
    empty: () => "No meetings in this phase yet",
    add: { label: "Meeting" },
    icon: "meeting",
  },
  {
    key: "phaseDecisions",
    label: "Decisions",
    base: "decisions",
    rows: (ctx, phase) => recordsOn(ctx.tree, ctx.records, phase, "decision").filter((entry) => !entry.archived).map((entry) => ({
      id: entry.note.id, title: entry.note.title, depth: 0, detail: "",
      chip: { text: dayChip(entry.record.day, ctx), tone: "neutral", lead: true },
    })),
    detail: (rows) => String(rows.length),
    empty: () => "No decisions yet",
    add: { label: "Decision" },
    icon: "decision",
  },
  {
    key: "phaseQuestions",
    label: "Open Questions",
    tabLabel: "Questions",
    base: "questions",
    rows: (ctx, phase) => openQuestionRows(ctx, phase),
    detail: (rows) => String(rows.length),
    empty: () => "No open questions",
    add: { label: "Question" },
    icon: "question",
    tone: "info",
  },
  {
    key: "phaseFiles",
    label: "Files",
    base: "files",
    rows: (ctx, phase) => fileRows(ctx, phase),
    detail: (rows) => String(rows.length),
    empty: () => "No files yet",
    add: { label: "File" },
    menu: { label: "More file actions" },
    icon: "files",
  },
  {
    key: "milestones",
    label: "Milestones",
    rows: (ctx, phase) => milestonesOf(ctx.tree, plan(ctx), phase.id).map((entry) => milestoneRow(ctx, entry)),
    detail: (rows) => counted(rows.filter((row) => !row.done).length, "to come"),
    empty: () => "No milestones in this phase yet",
    add: { label: "New Milestone" },
  },
  {
    key: "agreed",
    label: "Agreed in This Meeting",
    // The tasks, questions and decisions captured from it (\t \q \d), in the order made.
    rows: (ctx, owner) => agreedRows(ctx.captures?.source === owner.id ? ctx.captures.list : [], ctx.today ?? new Date()),
    detail: (rows) => String(rows.length),
    empty: () => "Nothing captured yet: \\t \\q \\d on a line of the notes",
    add: null,
  },
  {
    key: "tasks",
    label: "Tasks",
    // Its tasks and those of the notes inside it (never a project's on its area); subtasks
    // show as a count until the row is opened in place (z), then every level under it with
    // + Add subtask. Enter on a task opens its own page (the main window).
    // Grouped under subheadings (Late Tasks, Follow Up, ...: tasks/task-groups.js), done ones last.
    rows: (ctx, owner) => groupedTaskRows(ctx, owner,
      tasksOn(ctx.tree, ctx.tasks, owner).filter((entry) => owner.kind !== "meeting" || entry.task.source_id !== owner.id),
      (entry, key) => taskRows(ctx, owner, entry, { delegate: key !== "follow" })),
    tabs: true,
    detail: (rows) => counted(rows.filter((row) => row.depth === 0 && row.task && !row.done).length, "open"),
    empty: (owner) => owner.kind === "meeting" ? "No action items from this meeting yet" : "No tasks yet",
    add: { label: "New Task" },
  },
  {
    key: "owe",
    label: (person) => `I Owe ${firstName(person)}`,
    // Open tasks of mine done for them, with where each is on the calendar.
    rows: (ctx, person) => owedTo(ctx.tree, ctx.tasks, person.id).map((entry) => {
      const today = localDay(ctx.today ?? new Date());
      return {
        id: entry.note.id, title: entry.task.title, depth: 0, task: entry.task.id, done: false,
        chips: dueChips(entry.task.due, today),
        detail: [entry.hub?.title ?? "", placedText(ctx, entry.task.id)].filter(Boolean).join(" · "),
        actions: [DONE, EDIT, DELEGATE],
      };
    }),
    detail: (rows) => String(rows.length),
    empty: () => "Nothing owed.",
    add: { label: "Task" },
  },
  {
    key: "personTasks",
    label: "Tasks",
    // A person's page (spec 088): the tasks they owe me (delegated to them) and those I owe them,
    // each once, grouped as every task list, under All and the groups' tabs.
    rows: (ctx, person) => personTaskRows(ctx, person),
    tabs: true,
    allTab: true,
    detail: (rows) => counted(rows.filter((row) => row.depth === 0 && row.task !== undefined && !row.done).length, "open"),
    empty: () => "No tasks.",
    add: { label: "Delegate" },
    // + Task: one I owe them (the old I Owe card's button).
    tools: () => [{ label: "+ Task", title: "A task I owe them", action: "oweTask" }],
  },
  {
    key: "raise",
    label: "To Raise Next 1:1",
    // Topics not raised yet ("@Name ?" lines, or + Add), then open questions they are on.
    rows: (ctx, person) => toRaise(ctx, person.id).map((item) => ({
      id: item.id, title: item.title, depth: 0, detail: item.detail, topic: item.topic, bullet: "○",
      actions: item.topic !== undefined ? [RAISED, REMOVE] : [],
    })),
    detail: (rows) => String(rows.length),
    empty: () => "Nothing to raise. a adds a topic.",
    add: { label: "Topic" },
  },
  {
    key: "waiting",
    label: (person) => (person?.kind === "person" ? "They Owe Me" : "Waiting On"),
    // What they are doing for me: open tasks delegated to them, soonest follow-up first.
    rows: (ctx, person) => waitingOn(ctx.tree, ctx.tasks, person.id).map((entry) => {
      const today = localDay(ctx.today ?? new Date());
      return { ...waitingRow(ctx, entry, false), chips: followChips(entry.task.follow_up, today),
        detail: [entry.hub?.title, placedText(ctx, entry.task.id)].filter(Boolean).join(" · "), late: false };
    }),
    detail: (rows) => String(rows.length),
    empty: () => "Delegate any task with d; it lands here.",
    // With rows too, as a quiet line at its foot (Figma 91:3070).
    caption: () => "Delegate any task with d; it lands here.",
    add: { label: "Delegate" },
  },
  {
    key: "personNotes",
    label: "Notes",
    // The person's own text, rendered; Edit ↗ (or Enter) writes it in the note window.
    rows: (ctx, person) => (personNotes(ctx, person).trim() ? [{ id: person.id, title: "Notes", depth: 0, doc: personNotes(ctx, person) }] : []),
    detail: () => "",
    empty: () => "No notes. Edit ↗ to add some.",
    add: { label: "Edit ↗", plain: true },
    icon: "notes",
    count: () => null,
  },
  {
    key: "together",
    base: "active",
    label: "Together",
    // The live hubs they are on, when we last met, how often this month, and the line that
    // unfolds their Archived under it.
    rows: (ctx, person) => togetherRows(ctx, person),
    detail: () => "",
    empty: () => "",
    add: { label: "Add to a Hub" },
    icon: "people",
    count: () => null,
  },
  {
    key: "files",
    label: "Files",
    // The folders linked to this hub first (only on the hub itself), then the OneDrive files on
    // it (and on the notes inside it). Enter opens a file on this computer, or a folder's files
    // in the Add file picker.
    rows: (ctx, owner) => [...folderRows(ctx.files ?? new Files(), owner), ...fileRows(ctx, owner)],
    detail: (rows) => String(rows.filter((row) => row.folder === undefined).length),
    empty: () => "No files yet. Link a OneDrive folder, then add its files here.",
    add: { label: "Add File" },
    // Search linked files…, Link a folder…, Unlink a folder…
    menu: { label: "More file actions" },
    icon: "files",
    count: (rows) => rows.filter((row) => row.folder === undefined).length,
  },
  {
    key: "planTemplates",
    label: "Plan Templates",
    // Plans to start a project from: phases, milestones, tasks and blocks, in working days.
    // Enter opens its page.
    rows: (ctx, area) => [...(ctx.planTemplates ?? [])].sort((a, b) => a.title.localeCompare(b.title)).map((template) => {
      const counts = templateCounts(template, ctx.planTemplates);
      return {
        id: area.id, title: template.title, depth: 0, template: template.id,
        detail: [plural(counts.days, "working day"), plural(counts.phases, "phase"), plural(counts.blocks, "block"),
          usageText(template, plan(ctx))].join(" · "),
        under: { text: templateOutline(template, ctx.planTemplates) },
      };
    }),
    detail: (rows) => String(rows.length),
    empty: () => "No plan templates yet. + Plan template, or save a project's plan as one.",
    add: { label: "Plan Template" },
  },
  {
    key: "textTemplates",
    label: "Text Templates",
    // Text to put into other notes (:template), or to fill a plan's phase notes. Enter opens
    // it in the note window; its first lines show as written, faint.
    rows: (ctx) => textTemplatesIn(ctx.tree).map((note) => {
      const uses = noteTemplateUses(ctx.planTemplates ?? [], note.id);
      return {
        id: note.id, title: note.title, depth: 0, detail: uses ? `used by ${uses} plan item${uses === 1 ? "" : "s"}` : "",
        under: { text: ctx.templateLines?.get(note.id) ?? "", mono: true },
      };
    }),
    detail: (rows) => String(rows.length),
    empty: () => "No text templates yet. + Text template makes one to write.",
    add: { label: "Text Template" },
  },
  {
    key: "decisions",
    label: "Decisions",
    // Newest first.
    rows: (ctx, owner) => recordsOn(ctx.tree, ctx.records, owner, "decision").map((entry) => ({
      id: entry.note.id,
      title: entry.note.title,
      depth: 0,
      detail: whereText(ctx, owner, entry).filter(Boolean).join(" · "),
      date: shortDay(entry.record.day, localDay(ctx.today ?? new Date())),
      muted: entry.archived,
    })),
    detail: (rows) => String(rows.length),
    empty: (owner) => owner.kind === "meeting"
      ? "No decisions from this meeting yet. Select text in the notes and right-click to add one."
      : "No decisions yet. Select text in a note and right-click to add one.",
    add: { label: "New Decision" },
    icon: "decision",
  },
  {
    key: "notes",
    label: "Notes",
    // The whole subtree, nested; meetings and records have their own sections, and so do a
    // project's phases (the Plan) with the notes in them.
    rows: ({ tree }, hub) => tree.inOrder(hub.id).filter((note) => !inRecordBelow(tree, note.id, hub.id)
      && !(hub.kind === "project" && phaseOf(tree, note.id))).map((note) => ({
      id: note.id,
      title: note.title,
      depth: tree.ancestors(note.id).length - 1,
      detail: "",
      date: changedDay(note.updated_at),
    })),
    detail: (rows) => String(rows.length),
    empty: (hub) => `No notes in this ${hub.kind} yet`,
    add: { label: "New Note" },
    icon: "notes",
  },
  {
    key: "meetings",
    label: "Meetings",
    // Upcoming first (soonest first), then past ones (newest first); an area's include its
    // projects' ("on Pilot"). Meetings in archived hubs come last, muted.
    rows: (ctx, owner) => meetingRows(ctx, owner, upcomingFirst(meetingsOn(ctx.tree, ctx.meetings, owner), ctx.today)),
    detail: (rows) => String(rows.length),
    empty: (owner) => `No meetings in this ${owner.kind} yet`,
    add: { label: "New Meeting" },
  },
  {
    key: "areaMeetings",
    label: "Meetings",
    base: "meetings",
    // An area's card (spec 078): its meetings and its projects' ("on Pilot"), as a project's card
    // lists them: Next, Last, the earlier ones, then the rest to come. No footer: no History page.
    rows: (ctx, owner) => nextAndLast(ctx, owner, meetingsOn(ctx.tree, ctx.meetings, owner)),
    detail: (rows) => String(rows.length),
    empty: (owner) => `No meetings in this ${owner.kind} yet`,
    add: { label: "New Meeting" },
    icon: "meeting",
  },
  {
    key: "areaStatus",
    label: "Status",
    base: "where",
    // Where I am (the newest status boxed, two older, History (n)), then the Weekly Digest's
    // text under its subheading; Enter on the digest copies it.
    rows: (ctx, area) => [
      ...(statusRows(ctx, area).length ? statusRows(ctx, area)
        : [{ id: area.id, title: "Nothing logged yet", depth: 0, detail: "", subheading: "quiet", count: "" }]),
      { id: area.id, title: "Weekly Digest", depth: 0, detail: "", subheading: "digest", count: "" },
      { id: area.id, title: "", depth: 0, pre: digest(ctx, area, ctx.today ?? new Date()), digest: true },
    ],
    detail: () => "",
    empty: () => "Nothing logged yet",
    add: { label: "Log Status" },
    icon: "status",
    count: () => null,
  },
  {
    key: "upcomingMeetings",
    label: "Upcoming Meetings",
    base: "meetings",
    // Soonest first, from today on.
    rows: (ctx, owner) => meetingRows(ctx, owner, upcomingOnly(meetingsOn(ctx.tree, ctx.meetings, owner), ctx.today)),
    detail: (rows) => String(rows.length),
    empty: () => "No meetings coming up",
    add: { label: "New Meeting" },
  },
  {
    key: "pastMeetings",
    label: "Past Meetings",
    base: "meetings",
    // Newest first; archived hubs' last, muted.
    rows: (ctx, owner) => meetingRows(ctx, owner, pastOnly(meetingsOn(ctx.tree, ctx.meetings, owner), ctx.today)),
    detail: (rows) => String(rows.length),
    empty: () => "No past meetings",
    add: null,
    folded: true,
  },
  {
    key: "openTasks",
    label: "Tasks",
    base: "tasks",
    // Open tasks only, grouped as every task list (no estimates: spec 057); done ones are on History.
    rows: (ctx, owner) => groupedTaskRows(ctx, owner, tasksOn(ctx.tree, ctx.tasks, owner).filter((entry) => !entry.task.done),
      (entry) => openTaskRows(ctx, owner, entry)),
    tabs: true,
    detail: (rows) => counted(rows.filter((row) => row.depth === 0 && row.task && !row.done).length, "open"),
    empty: () => "No open tasks",
    add: { label: "Task" },
    footer: (ctx, owner) => historyFooter(ctx, owner, "tasks", (n) => `Open and upcoming only · ${n} done`),
  },
  {
    key: "projectQuestions",
    label: "Open Questions",
    tabLabel: "Questions",
    base: "questions",
    rows: (ctx, owner) => openQuestionRows(ctx, owner),
    detail: (rows) => String(rows.length),
    empty: () => "No open questions",
    add: { label: "Question" },
    footer: (ctx, owner) => historyFooter(ctx, owner, "answered", (n) => `${n} answered`),
    icon: "question",
    tone: "info",
  },
  {
    key: "nextMeetings",
    label: "Meetings",
    base: "meetings",
    // Next: the next one still to come; Last: the last one ended; then the earlier ones, newest
    // first, and the rest to come, soonest first: every live meeting on the project.
    rows: (ctx, owner) => nextAndLast(ctx, owner, meetingsOn(ctx.tree, ctx.meetings, owner)),
    detail: (rows) => String(rows.length),
    empty: () => "No meetings yet",
    add: { label: "Meeting" },
    // "n in all": the meetings the tab lists; History's count keeps the footer while it has some.
    footer: (ctx, owner) => ({ ...historyFooter(ctx, owner, "meetings", () => ""),
      text: `${liveEntries(ctx, owner, meetingsOn(ctx.tree, ctx.meetings, owner)).length} in all` }),
    icon: "meeting",
  },
  {
    key: "latestDecisions",
    label: "Decisions",
    base: "decisions",
    // Every live decision, newest first (the tab scrolls).
    rows: (ctx, owner) => liveEntries(ctx, owner, recordsOn(ctx.tree, ctx.records, owner, "decision"))
      .map((entry) => ({
        id: entry.note.id, title: entry.note.title, depth: 0, detail: "",
        chip: { text: dayChip(entry.record.day, ctx), tone: "neutral", lead: true },
      })),
    detail: (rows) => String(rows.length),
    empty: () => "No decisions yet",
    add: { label: "Decision" },
    footer: (ctx, owner) => historyFooter(ctx, owner, "decisions", (n) => `${n} in all`),
    icon: "decision",
  },
  {
    key: "projectPeople",
    label: "People",
    base: "people",
    // Each with their role and what is between us on this project: waiting on them, owed to them.
    rows: (ctx, hub) => projectPeopleRows(ctx, hub),
    detail: (rows) => String(rows.length),
    empty: () => "No people on this project yet",
    add: { label: "Person" },
    icon: "people",
  },
  {
    key: "people",
    label: "People",
    // An area lists the people on its projects too. Archived people come last, muted.
    // Only a link on this hub itself can be changed here: a project's is changed on the project.
    rows: ({ tree, people }, hub) => peopleOn(tree, people, hub).map(({ person, roles, archived }) => {
      const own = roles.find((each) => each.via === null);
      return {
        id: person.id,
        title: person.title,
        depth: 0,
        detail: [rolesText(roles), workText(people.get(person.id))].filter(Boolean).join(" · "),
        muted: archived,
        role: own?.role ?? "",
        actions: own ? [ROLE, REMOVE] : [],
      };
    }),
    detail: (rows) => String(rows.length),
    empty: (hub) => `No people on this ${hub.kind} yet`,
    add: { label: "Add Person" },
    icon: "people",
  },
  {
    key: "active",
    label: "Active",
    // What they are on that is live: hubs (with their role), meetings they attended,
    // decisions and questions they are on.
    rows: (ctx, person) => referencedIn(ctx, person).filter((row) => !row.archived),
    detail: (rows) => String(rows.length),
    empty: (person) => `${person.title} is on nothing live yet`,
    add: { label: "Add to a Hub" },
  },
  {
    key: "archived",
    label: "Archived",
    rows: (ctx, person) => referencedIn(ctx, person).filter((row) => row.archived).map((row) => ({ ...row, muted: true })),
    detail: (rows) => String(rows.length),
    empty: (person) => `${person.title} is on nothing archived`,
    add: null,
    folded: true,
  },
  {
    key: "backlinks",
    label: "Backlinks",
    // Notes that @mention them (with the lines around it) or [[link]] to their note.
    rows: (ctx, person) => backlinks(ctx, person),
    detail: (rows) => String(rows.length),
    empty: (person) => `No note mentions ${person.title} yet. Write @${person.title.replace(/\s+/g, "")} in any note.`,
    add: null,
  },
];

HUB_SECTIONS.push(
  {
    key: "personBacklinks",
    label: "Backlinks",
    // A person's dashboard, front and centre: one row per note that links or @mentions them,
    // newest first, each with its kind, hub and day and the line around the mention.
    rows: (ctx, person) => personBacklinks(ctx, person),
    detail: (rows) => String(rows.length),
    // "· Archived 2 in Together" while they are on archived hubs, meetings or records.
    caption: (person, ctx) => [`Every note that links or @mentions ${firstName(person)}, newest first`, "Enter opens",
      ...(ctx && archivedCount(ctx, person) ? [`Archived ${archivedCount(ctx, person)} in Together`] : [])].join(" · "),
    empty: () => "No notes link here yet.",
    add: null,
    folded: false,
    icon: "backlinks",
  },
);

const BY_KEY = new Map(HUB_SECTIONS.map((section) => [section.key, section]));

export function sectionsFor(note) {
  if (!note) return [];
  return (SECTION_ORDER[note.kind ?? "note"] ?? []).map((key) => BY_KEY.get(key));
}

/** ctx.templatesAreaId: the Templates area, whose dashboard is DASHBOARD_LAYOUT.templates. */
export function dashboardFor(note, ctx = {}) {
  const templates = Boolean(note) && note.kind === "area" && (ctx?.templatesAreaId ?? null) !== null && note.id === ctx.templatesAreaId;
  const layout = note ? DASHBOARD_LAYOUT[templates ? "templates" : note.kind] : null;
  if (!layout) return null;
  // A tabbed card's entry: { key, card: true, tabs: its sections }.
  const sections = (keys = []) => keys.map((key) => (typeof key === "object"
    ? { key: key.card, card: true, tabs: key.tabs.map((tab) => BY_KEY.get(tab)) } : BY_KEY.get(key)));
  return { wide: sections(layout.wide), cards: sections(layout.cards), act: sections(layout.act), know: sections(layout.know),
    emptyLine: layout.emptyLine ?? "lane", foot: layout.foot ?? "", main: layout.main ?? null, stops: layout.stops ?? "lanes" };
}

function questionRows(ctx, owner) {
  const today = localDay(ctx.today ?? new Date());
  return recordsOn(ctx.tree, ctx.records, owner, "question").map((entry) => {
    const open = isOpen(entry.record);
    return {
      id: entry.note.id,
      title: entry.note.title,
      depth: 0,
      detail: whereText(ctx, owner, entry).filter(Boolean).join(" · "),
      date: open ? `asked ${shortDay(entry.record.day, today)}` : `answered ${shortDay(entry.record.answered, today)}`,
      open,
      muted: entry.archived || !open,
      actions: open && !entry.archived ? [ANSWER] : [],
    };
  });
}

function meetingRows(ctx, owner, entries) {
  return entries.map(({ note, meeting, hub, archived }) => ({
    id: note.id,
    title: shortTitle(note, meeting),
    depth: 0,
    detail: [hub.id !== owner.id ? `on ${hub.title}` : "", attendeesText(attendeesOf(ctx.tree, ctx.meetings, note.id).length),
      archived ? "archived" : ""].filter(Boolean).join(" · "),
    date: whenText(meeting),
    muted: archived,
  }));
}

/** Where a decision or question is, as seen from the section's owner, and who is on it. */
function whereText({ tree, records, meetings }, owner, { note, hub, meeting, source, archived }) {
  const from = meeting && meeting.id !== owner.id ? `from ${meetings ? shortTitle(meeting, meetings.get(meeting.id)) : meeting.title}`
    : source && !meeting && source.id !== owner.id ? `from ${source.title}` : "";
  // A person's span hubs; an area's include its projects'.
  const onHub = owner.kind === "person" ? hub.title
    : owner.kind !== "meeting" && hub.id !== owner.id ? `on ${hub.title}` : "";
  const names = peopleOf(tree, records, note.id).map((person) => person.title).join(", ");
  return [onHub, from, names, archived ? "archived" : ""];
}

/** The hubs, meetings, decisions and questions a person is on, each with archived set. */
function referencedIn(ctx, person) {
  const { tree, people, meetings, records } = ctx;
  const hubs = hubLinks(tree, people, person.id).map(({ hub, role, archived }) => ({
    id: hub.id, title: hub.title, depth: 0, archived, role,
    detail: [groupForKind(hub.kind).label, role].filter(Boolean).join(" · "),
    actions: [ROLE, REMOVE], removes: "hub",
  }));
  const met = meetingsWith(tree, meetings, person.id).map(({ note, meeting, hub, archived }) => ({
    id: note.id, title: shortTitle(note, meeting), depth: 0, archived,
    detail: ["Meeting", whenText(meeting), hub.title].filter(Boolean).join(" · "),
  }));
  const onRecords = ["question", "decision"].flatMap((kind) => recordsOn(tree, records, person, kind).map((entry) => ({
    id: entry.note.id, title: entry.note.title, depth: 0, archived: entry.archived,
    detail: [kind === "question" ? (isOpen(entry.record) ? "Question · open" : "Question · answered") : "Decision",
      shortDay(entry.record.day, localDay(ctx.today ?? new Date())), entry.hub.title].filter(Boolean).join(" · "),
    actions: kind === "question" && isOpen(entry.record) && !entry.archived ? [ANSWER] : [],
  })));
  return [...hubs, ...met, ...onRecords];
}

function backlinks(ctx, person) {
  const { tree, links = new Links(), mentions = [] } = ctx;
  const mentioned = mentionsOf(tree, mentions, person.id).map(({ note, field, line, context, archived }) => ({
    id: note.id,
    title: note.title,
    depth: 0,
    detail: [field === "agenda" ? "agenda" : "", hubOf(tree, note.id)?.title ?? "", changedDay(note.updated_at),
      archived ? "archived" : ""].filter(Boolean).join(" · "),
    muted: archived,
    snippet: dedent(context),
    at: { field, line },
  }));
  const seen = new Set(mentioned.map((row) => row.id));
  const linked = linksInto(tree, links, person).filter(({ note }) => !seen.has(note.id)).map(({ note, archived }) => ({
    id: note.id,
    title: note.title,
    depth: 0,
    detail: ["links here", hubOf(tree, note.id)?.title ?? "", changedDay(note.updated_at), archived ? "archived" : ""]
      .filter(Boolean).join(" · "),
    muted: archived,
  }));
  return [...mentioned, ...linked].sort((a, b) => Number(Boolean(a.muted)) - Number(Boolean(b.muted)));
}

/** A person's dashboard Backlinks: one row per note, the line of its first mention or link,
 * newest first by the day shown (a meeting's own day, else its last change). */
function personBacklinks(ctx, person) {
  const { tree, links = new Links(), mentions = [], meetings, linkTexts } = ctx;
  const rows = new Map();
  const dayFor = (note) => (isMeeting(tree, note.id) && meetings?.get(note.id).day) || dayOf(note.updated_at);
  const meta = (note, day, archived) => [kindLabel(note), hubOf(tree, note.id)?.id === note.id ? "" : hubOf(tree, note.id)?.title ?? "",
    dayText(day), archived ? "archived" : ""].filter(Boolean).join(" · ");
  const add = (note, archived, more) => {
    const day = dayFor(note);
    rows.set(note.id, { id: note.id, title: note.title, depth: 0, detail: "", meta: meta(note, day, archived), muted: archived,
      archived, day, updated: String(note.updated_at ?? ""), ...more });
  };
  // A note's lines top down: its first mention is the one shown.
  for (const { note, field, line, context, archived } of mentionsOf(tree, mentions, person.id)) {
    if (!rows.has(note.id)) add(note, archived, { context: contextLine(context), at: { field, line } });
  }
  // A link's line comes from the note's text (ctx.linkTexts, notes/link-texts.js) once it has
  // arrived; until then, or when it is not found, the line names what the link reaches.
  for (const { note, reached, archived } of linksInto(tree, links, person)) {
    if (rows.has(note.id)) continue;
    const ids = new Set(reached.map((each) => each.id));
    const targets = links.targetsOf(note.id).filter((text) => ids.has(resolveLink(tree, note.id, text).note?.id));
    const found = linkLine(linkTexts?.of(note.id), targets);
    add(note, archived, { context: found || `Links to ${reached.map((each) => each.title).join(", ")}` });
  }
  return [...rows.values()].sort((a, b) => Number(a.archived) - Number(b.archived) || b.day.localeCompare(a.day)
    || b.updated.localeCompare(a.updated)).map(({ archived, day, updated, ...row }) => row);
}

/** The context's lines moved left by the first line's indent, so a nested item reads alone. */
function dedent(text) {
  const lines = String(text).split("\n");
  const indent = /^[ \t]*/.exec(lines[0])[0].length;
  return lines.map((line) => line.slice(Math.min(indent, /^[ \t]*/.exec(line)[0].length))).join("\n");
}

function upcomingOnly(entries, today = new Date()) {
  const day = localDay(today);
  const when = (entry) => `${entry.meeting.day} ${entry.meeting.time}`;
  return entries.filter((entry) => !entry.archived && entry.meeting.day >= day).sort((a, b) => when(a).localeCompare(when(b)));
}

function pastOnly(entries, today = new Date()) {
  const day = localDay(today);
  const when = (entry) => `${entry.meeting.day} ${entry.meeting.time}`;
  const past = entries.filter((entry) => !entry.archived && entry.meeting.day < day).sort((a, b) => when(b).localeCompare(when(a)));
  return [...past, ...entries.filter((entry) => entry.archived)];
}

function upcomingFirst(entries, today = new Date()) {
  const day = localDay(today);
  const live = entries.filter((entry) => !entry.archived);
  const when = (entry) => `${entry.meeting.day} ${entry.meeting.time}`;
  const upcoming = live.filter((entry) => entry.meeting.day >= day).sort((a, b) => when(a).localeCompare(when(b)));
  const past = live.filter((entry) => entry.meeting.day < day);
  return [...upcoming, ...past, ...entries.filter((entry) => entry.archived)];
}

/** "next Tue 09:00": a task's next block on the calendar, from today on ("" if none). */
function nextBlockText(ctx, taskId) {
  const today = localDay(ctx.today ?? new Date());
  const next = (ctx.sessions ?? []).filter((session) => session.task_id === taskId && session.day >= today)
    .sort((a, b) => `${a.day} ${a.start}`.localeCompare(`${b.day} ${b.start}`))[0];
  return next ? `next ${whenText({ day: next.day, time: next.start })}` : "";
}

function plan(ctx) {
  return ctx.plan ?? new Plan();
}

function planRows(ctx, project) {
  const today = localDay(ctx.today ?? new Date());
  const phases = phasesOf(ctx.tree, plan(ctx), project.id).map(({ note, phase }) => {
    const slip = slipOf(plan(ctx), note.id);
    return {
      id: note.id, title: note.title, depth: 0, kind: "phase",
      detail: [`${shortDay(phase.start, today)} → ${shortDay(phase.end, today)}`, slipText(slip),
        phase.end < today ? "ended" : phase.start <= today ? "now" : "", ctx.tasks && openCount(ctx.tree, ctx.tasks, note) ? `${openCount(ctx.tree, ctx.tasks, note)} open tasks` : ""]
        .filter(Boolean).join(" · "),
      late: slip.keepsSlipping,
      actions: slip.moves ? [HISTORY] : [],
    };
  });
  const milestones = milestonesOf(ctx.tree, plan(ctx), project.id).map((entry) => milestoneRow(ctx, entry));
  return [...phases, ...milestones];
}

function milestoneRow(ctx, { note, milestone, phase }) {
  const today = localDay(ctx.today ?? new Date());
  const slip = slipOf(plan(ctx), note.id);
  const done = Boolean(milestone.done_day);
  return {
    id: note.id, title: `◆ ${note.title}`, depth: 0, kind: "milestone",
    detail: [shortDay(milestone.day, today), phase ? `in ${phase.title}` : "", slipText(slip),
      done ? `reached ${shortDay(milestone.done_day, today)}` : milestone.day < today ? "overdue" : ""].filter(Boolean).join(" · "),
    muted: done,
    late: !done && (milestone.day < today || slip.keepsSlipping),
    done,
    milestone: note.id,
    actions: [done ? UNDONE : DONE, ...(slip.moves ? [HISTORY] : [])],
  };
}

/** A phase's milestone: ◆, its day, "was …" when it moved, reached. */
function phaseMilestoneRow(ctx, entry) {
  const row = milestoneRow(ctx, entry);
  const today = localDay(ctx.today ?? new Date());
  const { milestone } = entry;
  const done = Boolean(milestone.done_day);
  const was = milestone.baseline_day && milestone.baseline_day !== milestone.day ? `was ${dayText(milestone.baseline_day, { today })}` : "";
  return { ...row, detail: [dayText(milestone.day, { today }), was, done ? `reached ${dayText(milestone.done_day, { today })}`
    : milestone.day < today ? "overdue" : ""].filter(Boolean).join(" · ") };
}

/** The meetings under a note (a phase): its descendants that are meetings. */
function meetingsUnder(ctx, owner) {
  if (!ctx.meetings) return [];
  const inside = new Set(ctx.tree.inOrder(owner.id).map((note) => note.id));
  return allMeetings(ctx.tree, ctx.meetings).filter((entry) => inside.has(entry.note.id));
}

/** A phase's tasks counted here, for a plan that carries no counts: done and all, subtasks not counted. */
function countedTasks(ctx, note) {
  if (!ctx.tasks) return null;
  const entries = phaseTaskEntries(ctx.tree, ctx.tasks, plan(ctx), note.id);
  return { done: entries.filter((entry) => entry.task.done).length, total: entries.length };
}

function taskRows(ctx, owner, entry, { delegate = true } = {}) {
  const { task, note, archived } = entry;
  const open = ctx.expanded?.has(task.id) ?? false;
  // Closed, a row shows who has it and its subtasks; opened (z), where it is and its next
  // block on the calendar too.
  const row = {
    id: note.id,
    title: task.title || "(no text)",
    depth: 0,
    detail: [subtaskText(entry), delegate ? delegateText(ctx, task) : "", open && note.id !== owner.id ? `in ${note.title}` : "",
      open ? nextBlockText(ctx, task.id) : "", archived ? "archived" : ""].filter(Boolean).join(" · "),
    date: task.done ? `done ${shortDay(task.done_day, localDay(ctx.today ?? new Date()))}`.trim() : dueText(ctx, task),
    muted: task.done || archived,
    late: isLate(ctx, task),
    task: task.id,
    done: task.done,
    expanded: open,
    snippet: open && task.notes ? task.notes : "",
    actions: archived ? [] : [task.done ? UNDONE : DONE, EDIT,
      task.delegate_id === null ? DELEGATE : TAKE_BACK, DELETE],
  };
  if (!open) return [row];
  // Opened, every level under it, each indented one step past the one above (hub.css).
  const subs = taskTree(ctx.tasks, task.id).map(({ task: sub, depth }) => ({
    id: note.id,
    title: sub.title || "(no text)",
    depth,
    detail: delegateText(ctx, sub),
    date: sub.done ? `done ${shortDay(sub.done_day, localDay(ctx.today ?? new Date()))}` : dueText(ctx, sub),
    muted: sub.done || archived,
    late: isLate(ctx, sub),
    task: sub.id,
    done: sub.done,
    actions: archived ? [] : [sub.done ? UNDONE : DONE, EDIT, sub.delegate_id === null ? DELEGATE : TAKE_BACK, DELETE],
  }));
  // Deeper subtasks are added on the task page (a on a row).
  const add = archived ? [] : [{ id: note.id, title: "+ Add Subtask", depth: 1, detail: "", addSubtask: task.id, muted: true }];
  return [row, ...subs, ...add];
}

/** A person's own text, when it is the open note's (their Notes card). */
function personNotes(ctx, person) {
  return ctx.body?.id === person.id ? ctx.body.text : "";
}

/** An open task on a project's page: its subtask count; opened (z), where it is too; in an
 * archived note, "archived" (why it is muted, with no actions). No estimate (spec 057). */
function openTaskRows(ctx, owner, entry) {
  const [row, ...rest] = taskRows(ctx, owner, entry);
  const where = row.expanded && entry.note.id !== owner.id ? `in ${entry.note.title}` : "";
  // A task in one of the project's phases names it first ("Build · …").
  const phase = owner.kind === "project" ? phaseOf(ctx.tree, entry.note.id) : null;
  const detail = [phase?.title ?? "", subtaskText(entry), where, entry.archived ? "archived" : ""];
  return [{ ...row, detail: detail.filter(Boolean).join(" · ") }, ...rest];
}

/**
 * A task section's rows under its groups' subheadings ({ subheading: key, title, count }: a
 * line, not a row the cursor stops on), then the done ones under "Done". Each top row says
 * what its group asks of it in its date column: "was due Tue" (quiet: no red dot; overdue
 * keeps the note window's "1 late"), "Ben Ortiz · Fri", "due Thu".
 */
function groupedTaskRows(ctx, owner, entries, rowsOf) {
  const today = localDay(ctx.today ?? new Date());
  const heading = (key, title, count) => ({ id: owner.id, title, depth: 0, detail: "", subheading: key, count });
  const out = [];
  for (const group of groupTasks(entries.filter((entry) => !entry.task.done), today, { taskOf: (entry) => entry.task })) {
    out.push(heading(group.key, group.label, group.tasks.length));
    for (const entry of group.tasks) {
      const [row, ...rest] = rowsOf(entry, group.key);
      out.push({ ...row, ...groupedRowText(ctx, entry.task, group.key, today), group: group.key }, ...rest);
    }
  }
  const done = entries.filter((entry) => entry.task.done);
  if (done.length) out.push(heading("done", "Done", done.length), ...done.flatMap((entry) => rowsOf(entry, "done")));
  return out;
}

function groupedRowText(ctx, task, key, today) {
  const row = { late: false };
  if (key === "late") return { ...row, overdue: true, date: wasDueText(task.due, today) };
  if (key === "follow") {
    // The delegate and the day are the row's date; its detail drops "→ Name, follow up …".
    // A follow-up day gone by still counts as late in the note window's bar, as before.
    return { ...row, overdue: Boolean(task.follow_up && task.follow_up < today),
      date: followText(ctx.tree.get(task.delegate_id)?.title ?? "", task.follow_up, today) };
  }
  if (key === "week" || key === "later") return { ...row, date: groupDueText(task.due, today) };
  return { ...row, date: "" };
}

/** A project's open questions: a "?" chip, the title, "asked 22 Nov · 4 d". On an archived
 * owner its own open questions stay listed (muted), as its decisions do (liveEntries). */
function openQuestionRows(ctx, owner) {
  const today = localDay(ctx.today ?? new Date());
  const open = recordsOn(ctx.tree, ctx.records, owner, "question").filter((entry) => isOpen(entry.record));
  return liveEntries(ctx, owner, open)
    .map((entry) => ({
      muted: entry.archived,
      id: entry.note.id, title: entry.note.title, depth: 0, detail: "", open: true,
      chip: { text: "?", tone: "question", lead: true },
      date: entry.record.day ? `asked ${shortDay(entry.record.day, today)} · ${Math.max(0, daysBetween(entry.record.day, today))} d` : "",
      actions: entry.archived ? [] : [ANSWER],
    }));
}

/** A now-and-next footer: History's count on its tab (so the two always agree), worded. */
function historyFooter(ctx, owner, tab, words) {
  const count = historyCounts(ctx, owner)[tab];
  return { text: words(count), tab, count };
}

/** The entries a tabbed card lists: none in another, archived hub (an area's archived project's:
 * they are on its own page); on an archived owner (a project in the Archive), all of its own. */
function liveEntries(ctx, owner, entries) {
  const archived = isArchived(ctx.tree, owner.id);
  return entries.filter((entry) => !entry.archived || archived);
}

/**
 * A tabbed card's meetings (spec 078): Next, the next one still to come; Last, the last one that
 * has ended; then the earlier ended ones, newest first; then the rest to come, soonest first (and
 * any with no day). Each with its day chip, "on {project}" where it is another hub's (an area's),
 * "n attending" and its time.
 */
function nextAndLast(ctx, owner, entries) {
  const now = ctx.today ?? new Date();
  const when = (entry) => `${entry.meeting.day} ${entry.meeting.time}`;
  const live = liveEntries(ctx, owner, entries);
  const dated = live.filter((entry) => entry.meeting.day);
  const coming = dated.filter((entry) => !meetingEnded(entry.meeting, now)).sort((a, b) => when(a).localeCompare(when(b)));
  const ended = dated.filter((entry) => meetingEnded(entry.meeting, now)).sort((a, b) => when(b).localeCompare(when(a)));
  const row = (lead, { note, meeting, hub }) => ({
    id: note.id, title: shortTitle(note, meeting), depth: 0, lead,
    ...(meeting.day ? { chip: { text: dayChip(meeting.day, ctx), tone: "neutral", lead: true } } : {}),
    // Only an area's name the project a meeting is on (a phase's are all its project's).
    detail: [owner.kind === "area" && hub && hub.id !== owner.id ? `on ${hub.title}` : "", `${attendeesOf(ctx.tree, ctx.meetings, note.id).length} attending`,
      meeting.cancelled ? "cancelled" : ""].filter(Boolean).join(" · "),
    date: meeting.time || "",
  });
  // A cancelled meeting stays listed (and counted) but never leads: it is not "still to come".
  const next = coming.find((entry) => !entry.meeting.cancelled);
  const last = ended.find((entry) => !entry.meeting.cancelled);
  return [
    ...(next ? [row("Next", next)] : []),
    ...(last ? [row("Last", last)] : []),
    ...ended.filter((entry) => entry !== last).map((entry) => row("", entry)),
    ...coming.filter((entry) => entry !== next).map((entry) => row("", entry)),
    ...live.filter((entry) => !entry.meeting.day).map((entry) => row("", entry)),
  ];
}

/** What a person is on that is archived: Together's "Archived n". */
function archivedCount(ctx, person) {
  return referencedIn(ctx, person).filter((row) => row.archived).length;
}

/** "Mon 30 Nov": a row's day chip. */
function dayChip(day, ctx) {
  return dayText(day, { today: localDay(ctx.today ?? new Date()) });
}

/** A project's people: initials, name, "role · 2 waiting / 1 owed" (on this project). */
function projectPeopleRows(ctx, hub) {
  const { tree, people, tasks } = ctx;
  const scope = new Set([hub.id, ...tree.inOrder(hub.id).map((note) => note.id)]);
  return peopleOn(tree, people, hub).map(({ person, roles, archived }) => {
    const own = roles.find((each) => each.via === null);
    const waiting = tasks ? waitingOn(tree, tasks, person.id).filter((entry) => scope.has(entry.task.note_id)).length : 0;
    const owed = tasks ? owedTo(tree, tasks, person.id).filter((entry) => scope.has(entry.task.note_id)).length : 0;
    return {
      id: person.id, title: person.title, depth: 0, avatar: initials(person.title),
      detail: [rolesText(roles), waiting || owed ? `${waiting} waiting / ${owed} owed` : ""].filter(Boolean).join(" · "),
      muted: archived, role: own?.role ?? "", actions: own ? [ROLE, REMOVE] : [],
    };
  });
}

/** A follow-up's chip on They Owe Me: "Follow up Mon", "Follow up · 4 d late" (info either way). */
function followChips(day, today) {
  if (!day) return [];
  const late = daysBetweenDays(day, today);
  return [{ text: late > 0 ? `Follow up · ${late} d late` : `Follow up ${soonDay(day, today)}`, tone: "info" }];
}

/** A due day's chip on I owe: "Overdue 1 d" (danger), "Due Mon" (caution). */
function dueChips(day, today) {
  if (!day) return [];
  const late = daysBetweenDays(day, today);
  return [late > 0 ? { text: `Overdue ${late} d`, tone: "danger" } : { text: `Due ${soonDay(day, today)}`, tone: "caution" }];
}

function daysBetweenDays(from, to) {
  const serial = (day) => {
    const [y, m, d] = day.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / 86400000;
  };
  return serial(to) - serial(from);
}

/** "45 min placed Mon": a task's next block on the calendar, from today on; "not placed". */
function placedText(ctx, taskId) {
  const today = localDay(ctx.today ?? new Date());
  const next = (ctx.sessions ?? []).filter((session) => session.task_id === taskId && session.day >= today)
    .sort((a, b) => `${a.day} ${a.start}`.localeCompare(`${b.day} ${b.start}`))[0];
  if (!next) return "not placed";
  const minutes = (time) => {
    const [h, m] = String(time).split(":").map(Number);
    return h * 60 + m;
  };
  const length = minutes(next.end) - minutes(next.start);
  return `${length >= 0 ? `${length} min ` : ""}placed ${soonDay(next.day, today)}`;
}

/** A person's Together card: hubs, Last Together, Meetings This Month, Archived. */
function togetherRows(ctx, person) {
  const { tree, people, meetings } = ctx;
  const now = ctx.today ?? new Date();
  const hubs = hubLinks(tree, people, person.id).filter((link) => !link.archived).map(({ hub, role }) => ({
    id: hub.id, title: hub.title, depth: 0, role,
    detail: [groupForKind(hub.kind).label, role].filter(Boolean).join(" · "),
    actions: [ROLE, REMOVE],
  }));
  const last = meetings ? lastTogether(tree, meetings, person.id, now) : null;
  const lastRow = last ? [{ id: last.note.id, title: "Last Together", depth: 0,
    detail: `${shortTitle(last.note, last.meeting)} · ${dayText(last.meeting.day, { today: localDay(now) })}` }] : [];
  const month = meetings ? meetingsThisMonth(tree, meetings, person.id, now) : 0;
  const archived = referencedIn(ctx, person).filter((row) => row.archived);
  // Unfolded (the line's Enter, ctx.revealed), the archived list follows it, as the Archived section lists it.
  const unfolded = ctx.revealed ? archived.map((row) => ({ ...row, muted: true, actions: [] })) : [];
  return [...hubs, ...lastRow,
    { id: person.id, title: "Meetings This Month", depth: 0, detail: String(month), inert: true },
    { id: person.id, title: `Archived ${archived.length}`, depth: 0, muted: true, reveal: true }, ...unfolded];
}

/**
 * A person's Tasks (spec 088): open tasks delegated to them ("They owe") and those I owe them
 * ("I owe"), each once, by due day within a group (Follow Up by follow-up day). Each row has
 * the title to itself, then a chip saying which way it goes, its follow-up or due chip, the hub
 * and where it is placed on the calendar; no date column.
 */
function personTaskRows(ctx, person) {
  const seen = new Set();
  const entries = [...waitingOn(ctx.tree, ctx.tasks, person.id), ...owedTo(ctx.tree, ctx.tasks, person.id)]
    .filter((entry) => !seen.has(entry.task.id) && seen.add(entry.task.id))
    .sort((a, b) => (a.task.due || "9999-12-31").localeCompare(b.task.due || "9999-12-31"));
  return groupedTaskRows(ctx, person, entries, (entry) => [personTaskRow(ctx, entry)])
    .map((row) => (row.subheading === undefined ? { ...row, date: "" } : row));
}

function personTaskRow(ctx, entry) {
  const { task, note, hub } = entry;
  const today = localDay(ctx.today ?? new Date());
  const theirs = task.delegate_id !== null && task.delegate_id !== undefined;
  return {
    id: note.id, title: task.title || "(no text)", depth: 0, task: task.id, done: false, late: false,
    chips: [{ text: theirs ? "They owe" : "I owe", tone: "neutral" },
      ...(theirs ? followChips(task.follow_up, today) : dueChips(task.due, today))],
    detail: [hub?.title ?? "", placedText(ctx, task.id)].filter(Boolean).join(" · "),
    actions: [DONE, EDIT, theirs ? TAKE_BACK : DELEGATE],
  };
}

/** A row of Waiting on (a person's page, Home): the task, where it is, when to chase it. */
export function waitingRow(ctx, entry, withPerson = true) {
  const { task, note, hub } = entry;
  const today = localDay(ctx.today ?? new Date());
  const person = ctx.tree.get(task.delegate_id);
  return {
    id: note.id,
    title: task.title,
    depth: 0,
    detail: [withPerson && person ? `→ ${person.title}` : "", hub && hub.id !== note.id ? hub.title : "", note.title,
      task.follow_up ? `follow up ${shortDay(task.follow_up, today)}` : "", subtaskText(entry)].filter(Boolean).join(" · "),
    late: Boolean(task.follow_up && task.follow_up < today),
    task: task.id,
    done: task.done,
    actions: [DONE, TAKE_BACK],
  };
}

function delegateText(ctx, task) {
  if (task.delegate_id === null) return "";
  const person = ctx.tree.get(task.delegate_id);
  const follow = task.follow_up ? `, follow up ${shortDay(task.follow_up, localDay(ctx.today ?? new Date()))}` : "";
  return person ? `→ ${person.title}${follow}` : "";
}

function dueText(ctx, task) {
  return task.due ? `due ${shortDay(task.due, localDay(ctx.today ?? new Date()))}` : "";
}

function isLate(ctx, task) {
  if (task.done) return false;
  const today = localDay(ctx.today ?? new Date());
  return Boolean((task.due && task.due < today) || (task.delegate_id !== null && task.follow_up && task.follow_up < today));
}

/** "4 open tasks · 1 decision · ◆ Go-live 17 Jan": a project's own, for its area (its open
 * questions and next meeting follow, from projectFactsText). */
function projectCounts(ctx, project) {
  const tasks = ctx.tasks ? openCount(ctx.tree, ctx.tasks, project) : 0;
  const decisions = ctx.records ? recordsOn(ctx.tree, ctx.records, project, "decision").length : 0;
  const parts = [];
  if (tasks) parts.push(`${tasks} open task${tasks === 1 ? "" : "s"}`);
  if (decisions) parts.push(`${decisions} decision${decisions === 1 ? "" : "s"}`);
  const next = nextMilestone(ctx.tree, plan(ctx), project.id);
  if (next) parts.push(`◆ ${next.note.title} ${shortDay(next.milestone.day, localDay(ctx.today ?? new Date()))}`);
  return parts.join(" · ");
}

/** An area's Projects table: health, latest status, updated, next milestone, open. */
function projectCells(ctx, project) {
  const today = localDay(ctx.today ?? new Date());
  const next = nextMilestone(ctx.tree, plan(ctx), project.id);
  const tasks = ctx.tasks ? openCount(ctx.tree, ctx.tasks, project) : 0;
  const questions = ctx.records ? recordsOn(ctx.tree, ctx.records, project, "question").filter((entry) => isOpen(entry.record)).length : 0;
  const health = healthOf(ctx.statusLogs ?? new StatusLogs(), project, today);
  return [health.label, health.entry ? firstSentence(health.entry.text) : "log one", health.entry ? daysAgo(health.entry.day, today) : "",
    next ? `◆ ${next.note.title} ${shortDay(next.milestone.day, today)}` : "",
    [tasks ? String(tasks) : "", questions ? `${questions}?` : ""].filter(Boolean).join(" · ")];
}

/** Each cell's look: the health in its colour, "log one" as an action, a stale day in red. */
function projectCellClasses(ctx, project) {
  const health = healthOf(ctx.statusLogs ?? new StatusLogs(), project, localDay(ctx.today ?? new Date()));
  return [`health health--${health.key}`, health.entry ? "" : "hub__cell--action", health.stale ? "hub__cell--late" : "", "", ""];
}

/** Where I am: the newest entry boxed, two older ones a line each, then History (n). */
function statusRows(ctx, hub) {
  const today = localDay(ctx.today ?? new Date());
  const entries = (ctx.statusLogs ?? new StatusLogs()).of(hub.id);
  return [
    ...entries.slice(0, 3).map((entry, index) => ({
      id: hub.id, title: healthLabel(entry.health), depth: 0, health: entry.health, statusEntry: entry.id,
      date: index ? dayText(entry.day, { today }) : "",
      detail: index ? firstSentence(entry.text) : `${dayText(entry.day, { today })} · ${daysAgo(entry.day, today)}`,
      snippet: index ? "" : entry.text,
      box: index === 0,
    })),
    ...(entries.length > 3 ? [{ id: hub.id, title: `History (${entries.length})`, depth: 0, detail: "", statusHistory: true }] : []),
  ];
}

function projectLate(ctx, project) {
  return phasesOf(ctx.tree, plan(ctx), project.id).some(({ note }) => slipOf(plan(ctx), note.id).keepsSlipping);
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function counted(n, word) {
  return `${n} ${word}`;
}

/** When a note last changed, on screen: "20 Oct" ("20 Oct 2025" in another year). */
function changedDay(iso) {
  return dayText(dayOf(iso), { weekday: false });
}

/** "2026-11-21": the local day of an ISO time ("" when there is none). */
export function dayOf(iso) {
  const when = iso ? new Date(iso) : null;
  if (!when || Number.isNaN(when.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
}

// A linked folder's row: "📁 Contracts", what it holds, its path on hover.
function folderRows(files, owner) {
  if (owner.kind !== "project" && owner.kind !== "area") return [];
  return foldersOf(files, owner.id).map((folder) => {
    const { files: count, attached } = folderSummary(files, folder.id);
    return {
      id: owner.id,
      title: `📁 ${folder.name}`,
      depth: 0,
      detail: ["OneDrive folder", `${count} file${count === 1 ? "" : "s"}`, attached ? `${attached} on notes` : ""].filter(Boolean).join(" · "),
      tip: folder.path,
      folder: folder.id,
      actions: [{ key: "remove", label: "Unlink" }],
    };
  });
}

function fileRows(ctx, owner) {
  return filesOn(ctx.tree, ctx.files ?? new Files(), owner).map(({ file, folder, own, via, others }) => ({
    id: owner.id,
    title: file.name,
    depth: 0,
    detail: [folder?.name, fileDir(file), via ? `on ${via.title}` : "", others.length ? `also on ${others.map((note) => note.title).join(", ")}` : "",
      file.missing ? "⚠ not in the folder any more" : ""].filter(Boolean).join(" · "),
    muted: file.missing,
    late: file.missing,
    file: file.id,
    owner: own ? owner.id : via.id,
    actions: [{ key: "remove", label: "Remove" }],
  }));
}
