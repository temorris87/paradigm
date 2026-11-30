// THE table of note commands typed in the editor after ":" (and in the palette, which lists
// them by label with their keys). The editor knows only their names (addExCommand); running
// one sends an "ex" event, and the page runs it here. Names that Vim already uses for
// something else (:delete, :move, :sub...) are avoided. noteOnly: needs the editor (the note
// window); the main window's palette leaves it out. onNote: acts on "this note", the one on
// screen (screen-note.js): refused on a main-window page that shows none.
//
// menu: the command's line in the note window's \ menu (leader-menu.js): key (typed after \),
// group ("insert" or "note"), words (the line's, else its label), when (the place it is shown
// in: "hub" a note in a hub, "meeting", "record" a decision or question, "status" a project or
// an area itself, "table" the cursor in a table, "notTable" neither in a table nor in
// a fence; always if left out) and ask (a command that takes words: the picker or dialog its
// card or menu opens, in place of the ex line).
import { HUB_GROUPS, hubOf, isDecisionOrQuestion } from "./hub-groups.js";
import { openPalette } from "../palette/palette.js";
import { attendeeCommand, dateCommand, dropAttendeeCommand, newMeetingCommand } from "../meetings/meetings-commands.js";
import { answeredCommand, dropWithCommand, newRecordCommand, recordDateCommand, reopenCommand,
  withCommand } from "../records/records-commands.js";
import { addPersonCommand, dropPersonCommand, fieldCommand, newPersonCommand } from "../people/people-commands.js";
import { quickTaskCommand, taskCommand } from "../tasks/task-commands.js";
import { attachCommand } from "../tasks/task-emails.js";
import { statusCommand } from "../status/status-commands.js";
import { insertTemplateDialog } from "../templates/template-commands.js";
import { insertTableDialog } from "./selection-menu.js";
import { insertDiagramDialog } from "../diagrams/insert-diagram.js";
import { refusalOf, screenNoteId } from "./screen-note.js";
import { hubLineControls, newMeetingDialog } from "../hubs/hub-actions.js";
import { togglePhaseDone } from "../plan/plan-commands.js";
import { scopeCommand } from "../plan/scope-creep-dialog.js";

// :project :area :resource :inbox, typed in full (:res is Vim's :resize, :ar is :args).
const FILING_COMMANDS = HUB_GROUPS.map((group) => ({
  name: group.command,
  onNote: true,
  label: group.kind ? `File as ${group.asLabel}` : "Back to the Inbox",
  min: group.command.length,
  usage: `:${group.command}`,
  help: group.kind
    ? `file this note as ${group.asWhat} (a note inside another moves to the top level)`
    : "put this note back in the Inbox (a note inside another moves to the top level)",
  run: (app) => app.kindCommand(group),
}));
// The landing pages (pages/landing-page.js), typed in full: :project, :area, :resource and
// :inbox file a note, and :archive archives a hub, so the pages have names of their own:
// plurals, and :inboxed and :archived as :trashed is the Trash.
const LANDING_COMMANDS = [
  { name: "projects", label: "Projects", help: "open the Projects page: every project, most at risk first" },
  { name: "areas", label: "Areas", help: "open the Areas page: every area, most at risk first" },
  { name: "resources", label: "Resources", help: "open the Resources page: its folders and notes" },
  { name: "inboxed", label: "Inbox", view: "inbox", help: "open the Inbox page: the notes not filed yet, newest first" },
  { name: "archived", label: "Archive", view: "archive", help: "open the Archive page: archived projects, areas, resources and people" },
  { name: "templates", label: "Templates", help: "open the Templates area: every text and plan template" },
].map(({ name, label, view = name, help }) => ({ name, label, min: name.length, usage: `:${name}`, help,
  run: (app) => app.showView(view, "push") }));

export const NOTE_COMMANDS = [
  { name: "edit", label: "Open a Note…", min: 1, usage: ":e[dit][!] {note}", help: "open a note (:e! drops unsaved changes; with no note, reloads this one)",
    run: (app, { arg, bang }) => app.editCommand(arg, bang) },
  { name: "new", onNote: true, label: "New Note Beside…", min: 3, usage: ":new {title}", help: "make a note beside this one and open it",
    run: (app, { arg }) => app.createCommand(arg, "beside") },
  { name: "child", onNote: true, label: "New Note Under…", min: 5, usage: ":child {title}", help: "make a note under this one and open it",
    run: (app, { arg }) => app.createCommand(arg, "under") },
  { name: "rename", onNote: true, label: "Rename…", min: 6, usage: ":rename {title}", help: "rename this note",
    run: (app, { arg }) => app.renameCommand(arg) },
  { name: "parent", onNote: true, label: "Move Under Another Note…", min: 6, usage: ":parent {note} | /", help: "put this note under another note (/ for the top level)",
    run: (app, { arg }) => app.parentCommand(arg) },
  { name: "find", label: "Go to a Note…", min: 3, usage: ":fin[d] [{text}]", help: "the palette: a note to open from every note, narrowed by the text",
    run: (app, { arg }) => openPalette(app, arg.trim()) },
  ...FILING_COMMANDS,
  { name: "inarea", onNote: true, label: "Put in an Area…", min: 6, usage: ":inarea [{area}]", help: "put this project in an area (with no area: take it out)",
    run: (app, { arg }) => app.inAreaCommand(arg) },
  { name: "archive", onNote: true, label: "Archive", min: 4, usage: ":arch[ive]", help: "archive this hub with every note in it (it moves to the Archive group)",
    run: (app) => app.archiveCommand() },
  { name: "restore", onNote: true, label: "Restore from the Archive", min: 5, usage: ":resto[re]", help: "bring this archived hub back to its group",
    run: (app) => app.restoreCommand() },
  { name: "home", label: "Today", min: 4, usage: ":home", help: "open Today (Escape comes back to the note)",
    run: (app) => app.showView("home", "push") },
  { name: "today", label: "Today", min: 5, usage: ":today", help: "open Today: now, the day, Up next, projects, the Inbox",
    run: (app) => app.showView("home", "push") },
  { name: "week", label: "Week", min: 4, usage: ":week", help: "open the Week: plan it, the timesheet",
    run: (app) => app.calendarCommand() },
  { name: "live", label: "Live Note", min: 4, usage: ":live", help: "show the note window's note in the main window, rendered as it is typed",
    run: (app) => app.showView("live", "push") },
  // Typed in full: :set is the editor's options.
  { name: "settings", label: "Settings", min: 8, usage: ":settings", help: "open Settings: the note window, codes and hours, holidays, time off, linked folders, the data folder",
    run: (app) => app.showView("settings", "push") },
  { name: "people", label: "People", min: 6, usage: ":people", help: "open the People page (Escape comes back to the note)",
    run: (app) => app.showView("people", "push") },
  { name: "newperson", label: "New Person…", min: 9, usage: ":newperson {name}", help: "add a person to People and open their note",
    run: (app, { arg }) => newPersonCommand(app, arg) },
  { name: "addperson", onNote: true, label: "Add a Person to This Hub…", min: 9, usage: ":addperson[!] {name}[, {role}]", help: "put a person on this hub with a role, or change the role (! adds someone new to People)",
    run: (app, { arg, bang }) => addPersonCommand(app, arg, bang) },
  { name: "dropperson", onNote: true, label: "Take a Person Off This Hub…", min: 10, usage: ":dropperson {name}", help: "take a person off this hub (they stay in People)",
    run: (app, { arg }) => dropPersonCommand(app, arg) },
  { name: "org", onNote: true, label: "Set Organisation…", min: 3, usage: ":org [{organisation}]", help: "set this person's organisation (with nothing: clear it)",
    run: (app, { arg }) => fieldCommand(app, "org", arg) },
  { name: "job", onNote: true, label: "Set Job Title…", min: 3, usage: ":job [{job title}]", help: "set this person's job title (with nothing: clear it)",
    run: (app, { arg }) => fieldCommand(app, "job", arg) },
  { name: "email", onNote: true, label: "Set Email…", min: 5, usage: ":email [{address}]", help: "set this person's email (with nothing: clear it)",
    run: (app, { arg }) => fieldCommand(app, "email", arg) },
  { name: "phone", onNote: true, label: "Set Phone…", min: 5, usage: ":phone [{number}]", help: "set this person's phone number (with nothing: clear it)",
    run: (app, { arg }) => fieldCommand(app, "phone", arg) },
  { name: "meetings", label: "Meetings", min: 8, usage: ":meetings", help: "open the Meetings page (Escape comes back to the note)",
    run: (app) => app.showView("meetings", "push") },
  { name: "meeting", onNote: true, label: "New Meeting…", min: 7, usage: ":meeting [{date}] [{time}] {title}", help: "make a meeting in this hub, titled \"{date} {title}\" (date: 2026-11-24, today, tomorrow, yesterday; today if left out)",
    menu: { key: "m", group: "insert", words: "Meeting…", when: "hub", ask: (app) => newMeetingDialog(app, hubOf(app.tree, screenNoteId(app))) },
    run: (app, { arg }) => newMeetingCommand(app, arg) },
  { name: "date", onNote: true, label: "Change the Date…", min: 4, usage: ":date {date} [{time}]", help: "set this meeting's date and time (no time: none; a title starting with the old date gets the new one), or a decision's or question's date",
    run: (app, { arg }) => (isDecisionOrQuestion(app.tree, screenNoteId(app)) ? recordDateCommand(app, arg) : dateCommand(app, arg)) },
  { name: "attendee", onNote: true, label: "Add Attendees…", min: 8, usage: ":attendee[!] {name}[, {name}...]", help: "these people attended this meeting (! adds someone new to People)",
    menu: { key: "a", group: "note", words: "Attendees…", when: "meeting", ask: (app) => hubLineControls(app).addAttendee(app.tree.get(screenNoteId(app))) },
    run: (app, { arg, bang }) => attendeeCommand(app, arg, bang) },
  { name: "dropattendee", onNote: true, label: "Remove an Attendee…", min: 12, usage: ":dropattendee {name}", help: "this person did not attend this meeting after all",
    run: (app, { arg }) => dropAttendeeCommand(app, arg) },
  { name: "decision", onNote: true, label: "New Decision…", min: 8, usage: ":decision [{date}] {title}", help: "record a decision in this hub, or from this meeting (dated today, or the meeting's day)",
    run: (app, { arg }) => newRecordCommand(app, "decision", arg) },
  { name: "question", onNote: true, label: "New Question…", min: 8, usage: ":question [{date}] {title}", help: "record an open question in this hub, or from this meeting",
    run: (app, { arg }) => newRecordCommand(app, "question", arg) },
  { name: "answered", onNote: true, label: "Mark Answered", min: 8, usage: ":answered [{date}]", help: "this question is answered (today if no date); write the answer in its note",
    run: (app, { arg }) => answeredCommand(app, arg) },
  { name: "reopen", onNote: true, label: "Reopen the Question", min: 6, usage: ":reopen", help: "this answered question is open again",
    run: (app) => reopenCommand(app) },
  { name: "with", onNote: true, label: "Add People to This Record…", min: 4, usage: ":with[!] {name}[, {name}...]", help: "these people are on this decision or question (! adds someone new to People)",
    menu: { key: "w", group: "note", words: "With People…", when: "record", ask: (app) => hubLineControls(app).addWith(app.tree.get(screenNoteId(app))) },
    run: (app, { arg, bang }) => withCommand(app, arg, bang) },
  { name: "dropwith", onNote: true, label: "Take a Person Off This Record…", min: 8, usage: ":dropwith {name}", help: "take a person off this decision or question",
    run: (app, { arg }) => dropWithCommand(app, arg) },
  { name: "task", onNote: true, label: "New Task…", min: 4, usage: ":task [!]{text}", help: "add a task to this note's Tasks (! in front: due today)",
    run: (app, { arg }) => taskCommand(app, arg) },
  { name: "t", onNote: true, label: "Quick Task…", min: 1, usage: ":t {text} [@Name] [!day]",
    help: "a task on this note's hub without leaving the note (a name first: theirs to do; later: you owe them; !fri: due)",
    run: (app, { arg }) => quickTaskCommand(app, arg) },
  { name: "attach", label: "Attach an Email (.msg)…", min: 3, usage: ":att[ach]", help: "on a task's page: attach Outlook emails (.msg files), as a drop onto the page does",
    run: (app) => attachCommand(app) },
  { name: "template", label: "Insert Template…", noteOnly: true, min: 8, usage: ":template [{name}]", help: "put a template's text in below the cursor (its - [ ] lines become tasks)",
    menu: { key: "p", group: "insert", words: "Template…" },
    run: (app, { arg }) => insertTemplateDialog(app, arg.trim()) },
  { name: "diagram", label: "Insert Diagram…", noteOnly: true, min: 4, usage: ":diag[ram]", help: "pick a Mermaid diagram type: its block goes in below the cursor, ‹blanks› to fill with Tab",
    menu: { key: "D", group: "insert", words: "Diagram…" },
    run: (app) => insertDiagramDialog(app.editor, () => app.focusNote()) },
  // The editor runs these itself when typed (table-edit.js); the palette runs them here.
  { name: "table", label: "Insert Table…", noteOnly: true, min: 5, usage: ":table [{columns} [{rows}]]", help: "an empty table below the cursor (rows count the header); Tab, Enter move between cells",
    menu: { key: "T", group: "insert", words: "Table…", when: "notTable" },
    run: (app, { arg }) => (arg.trim() ? app.editor.tableCommand("table", arg.trim()) : insertTableDialog(app.editor, () => app.focusNote())) },
  { name: "tsort", label: "Sort the Table", noteOnly: true, min: 5, usage: ":tsort[!] [{column}]", help: "sort the table's rows by the cursor's column, or one by number or header (again: the other way; ! down)",
    menu: { key: "s", group: "note", when: "table" },
    run: (app, { arg, bang }) => app.editor.tableCommand("tsort", bang ? "!" : arg.trim()) },
  { name: "talign", label: "Align a Table Column", noteOnly: true, min: 6, usage: ":talign left|center|right", help: "align the table column under the cursor",
    run: (app, { arg }) => app.editor.tableCommand("talign", arg.trim()) },
  { name: "tcopy", label: "Copy Table", noteOnly: true, min: 5, usage: ":tcopy", help: "copy the table under the cursor for Word, Outlook or Teams (formatted) and Excel (cells)",
    menu: { key: "c", group: "note", when: "table" },
    run: (app) => app.editor.tableCommand("tcopy") },
  { name: "dashboard", onNote: true, label: "Show on the Dashboard", min: 4, usage: ":dash[board]", help: "show this note's hub on the dashboard (the main window)",
    run: (app) => app.dashboardCommand() },
  { name: "log", onNote: true, label: "Log Status…", min: 3, usage: ":log[!]", help: "Log status… of this note's project or area: health and where it is (:log! its history)",
    menu: { key: "l", group: "note", when: "status" },
    run: (app, { bang }) => statusCommand(app, { bang }) },
  { name: "plan", label: "Plan (Gantt Chart)", min: 4, usage: ":plan", help: "show the full plan of this note's project or area (its Gantt chart) in the main window",
    run: (app) => app.showPlan() },
  { name: "scope", label: "Scope Creep", min: 5, usage: ":scope", help: "on a project's Gantt: the dates moved since its scope was finalized, the biggest slip first (c there)",
    run: (app) => scopeCommand(app) },
  { name: "phase", onNote: true, label: "Mark Phase Done / Reopen Phase", min: 5, usage: ":phase done",
    help: "this phase is done (today); again, it is open again (c on its dashboard)",
    run: (app, { arg }) => phaseCommand(app, arg) },
  { name: "timecode", onNote: true, label: "Set Time Code…", min: 8, usage: ":timecode [{code}]", help: "set this project's or area's timesheet code (with nothing: clear it)",
    run: (app, { arg }) => app.setTimeCode(screenNoteId(app), arg.trim()) },
  { name: "calendar", label: "Week", min: 3, usage: ":cal[endar]", help: "show the Week's plan in the main window",
    run: (app) => app.calendarCommand() },
  { name: "time", label: "Timesheet", min: 4, usage: ":time", help: "show the Week's timesheet in the main window",
    run: (app) => app.timeCommand() },
  { name: "oncall", label: "On Call", min: 6, usage: ":oncall", help: "show the on-call rota (the Week's On call) in the main window; paste the Excel sheet there",
    run: (app) => app.onCallCommand() },
  { name: "hub", label: "Go to the Sections", min: 3, usage: ":hub", help: "go to the sections (in the note window: open their sheet)",
    run: (app) => app.hubCommand() },
  { name: "export", onNote: true, label: "Export as a Web Page", min: 3, usage: ":exp[ort]", help: "download this note, and the linked notes beside or under it, as one .html file",
    menu: { key: "e", group: "note" },
    run: (app) => app.exportCommand() },
  { name: "trash", onNote: true, label: "Move to Trash", min: 5, usage: ":trash[!]", help: "move this note to the Trash (:trash! with the notes under it)",
    run: (app, { bang }) => app.trashCommand(bang) },
  { name: "trashed", label: "Trash", min: 7, usage: ":trashed", help: "open the Trash page: notes trashed in the last week, to restore (Escape comes back to the note)",
    run: (app) => app.showView("trash", "push") },
  ...LANDING_COMMANDS,
];

export function registerNoteCommands(editor) {
  for (const { name, min } of NOTE_COMMANDS) editor.addExCommand(name, min);
}

export function runNoteCommand(app, { name, arg, bang }) {
  const command = NOTE_COMMANDS.find((each) => each.name === name);
  // A rejection, not a throw: callers hand the result to app.guard, which shows it.
  const refusal = command?.onNote ? refusalOf(app) : "";
  if (refusal) return Promise.reject(new Error(refusal));
  return command ? command.run(app, { arg: arg ?? "", bang: Boolean(bang) }) : undefined;
}

/** :phase done: marks the phase on screen done, or reopens it (the palette runs it with no words). */
async function phaseCommand(app, arg) {
  const words = arg.trim().toLowerCase();
  if (words && words !== "done") throw new Error(`E: :phase ${words}? Only :phase done (it marks the phase done, or reopens it)`);
  const id = screenNoteId(app);
  if (id === null || app.tree.get(id)?.kind !== "phase") throw new Error("E: :phase done works on a phase: open its dashboard first");
  return togglePhaseDone(app, id);
}
