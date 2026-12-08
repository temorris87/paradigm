// The notes app, in either of its two windows (static/js/windows/note-window.js):
//   role "main"   the main window: Home, People, Meetings, the calendar, the
//                 timesheet, and the dashboards of hubs and people (their card, text and
//                 sections). It never edits text: any other note it opens goes to
//                 the note window.
//   role "note"   the note window: the breadcrumb and the editor on the
//                 open note, its card and sections. Pages it asks for (Home, a dashboard...)
//                 show in the main window, and the main window's Live page shows the
//                 open note as it is typed (static/js/live/).
// It owns what the editor's events mean here: saving, note commands.
//
//   const app = new NotesApp({ editor, crumbs: navElement,
//                              hub: { page, line, section, labels },
//                              agenda: { editor, field }, home: { section, button },
//                              people: { section, button }, meetings: { section, button },
//                              api: notesApi, imagesApi, peopleApi, meetingsApi, recordsApi,
//                              linksApi });
//
// Neither window has a sidebar (spec 054): the main window's top bar has an icon per page
// (layout/top-icons.js, drawn by main.js on each redraw); the palette finds notes in both.
// hub (static/js/hubs/hub-page.js) is the card, the text boxes' labels and the sections.
// agenda is a meeting's second text box (agenda.js), over the minutes.
// home, people and meetings are the Home, People and Meetings pages (static/js/home/,
// static/js/people/people-page.js, static/js/meetings/meetings-page.js), drawn in place of
// the note while the URL has &home, &people or &meetings (page-views.js; the note stays
// open under them). A URL with no note opens on Home.
// The note window also writes a task's notes (?task=ID, or an "open" message with task):
// taskNotes (tasks/task-notes-session.js) takes the editor's text while one is open, and no
// note is (currentId null).
//   await app.start();
import { exportNote } from "../export/export.js";
import { TodayPage } from "../today/today-page.js";
import { todayActions } from "../today/today-actions.js";
import { hubLineControls, hubTabActions, newMeetingDialog, personDetailsDialog } from "../hubs/hub-actions.js";
import { HubPage } from "../hubs/hub-page.js";
import { showBreadcrumb } from "./breadcrumb.js";
import { registerNoteCommands, runNoteCommand } from "./commands.js";
import { NO_NOTE, liveBodyOf, screenNoteId } from "./screen-note.js";
import { headingLine } from "./headings.js";
import { addLabel, groupOf, hubOf, isArchived, isHub, isPerson, topNoteOf } from "./hub-groups.js";
import { restoredText } from "../hubs/archive-control.js";
import { captureText, parseTaskText, toPayload, topicLines } from "./capture.js";
import { NoteCaptures } from "./capture-actions.js";
import { PrepBox } from "../hubs/prep.js";
import { ContextStrip } from "../today/context-strip.js";
import { AgendaField } from "./agenda.js";
import { mentionCompletions, rewriteMentionsOf } from "./mention-actions.js";
import { personForMention } from "./mentions.js";
import { openSelectionMenu } from "./selection-menu.js";
import { mermaidEditorHelp, mermaidStatusHint } from "../diagrams/mermaid-help.js";
import { renderMarkdown } from "../markdown/index.js";
import { recordsFrom } from "../records/records-model.js";
import { NoteImages } from "./images.js";
import { newNoteDialog, openNoteMenu, whereText } from "./note-actions.js";
import { openPalette } from "../palette/palette.js";
import { rememberOpened } from "../palette/recent.js";
import { LinkIndex, indexTexts } from "./link-index.js";
import { LinkTexts, oncePerFrame } from "./link-texts.js";
import { linksInto } from "./links.js";
import { NoteSession } from "./note-session.js";
import { resolveLink, resolveTarget } from "./resolve.js";
import { linkCompletion, linkItems } from "./link-completion.js";
import { NoteTree } from "./tree-model.js";
import { PageViews, viewLabel } from "./page-views.js";
import { Meetings } from "../meetings/meetings-model.js";
import { meetingsPage } from "../meetings/meetings-page.js";
import { People } from "../people/people-model.js";
import { peoplePage } from "../people/people-page.js";
import { endedCount } from "../people/one-on-one.js";
import { Records } from "../records/records-model.js";
import { NO_TRASH } from "../trash/trash-model.js";
import { trashPage } from "../trash/trash-page.js";
import { newPersonDialog } from "../people/people-page.js";
import { Changes } from "../connection/changes.js";
import { Tasks } from "../tasks/tasks-model.js";
import { addDays, localDay } from "../meetings/meeting-days.js";
import { BLOCKED, isLate, openNoteWindow, showMainWindow, taskNotesUrl } from "../windows/note-window.js";
import { TaskNotesMode } from "../tasks/task-notes-session.js";
import { Files } from "../files/files-model.js";
import { scanFolders } from "../files/file-commands.js";
import { newTemplateDialog } from "../templates/template-commands.js";
import { templatesAreaRefusal } from "../templates/templates-model.js";
import { TemplateLines } from "../templates/template-lines.js";
import { Folders } from "../resources/folders-model.js";
import { addInFolderMenu } from "../resources/folder-commands.js";
import { Rota } from "../oncall/oncall-model.js";
import { drawSaveState, saveStateOf } from "./save-state.js";
import { returnTo, viewUnderLive } from "../live/live-return.js";
import { PageHistory } from "../layout/page-history.js";

/** The tab's sessionStorage, for the steps ahead H and L know after a reload; null when the
 * browser refuses it. */
function tabStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

// The blocks of time loaded for the pages (a task's next block, Home's Today).
const SESSIONS_BACK_DAYS = 7;
const SESSIONS_AHEAD_DAYS = 120;

// The page keys that are the Week page's tabs (:calendar, :time, :oncall, :worked), and the tab each shows.
const WEEK_TAB_OF = { calendar: "plan", time: "timesheet", oncall: "oncall", worked: "worked" };
const WEEK_TAB_KEYS = Object.keys(WEEK_TAB_OF);

const UNSAVED = "E37: No write since last change (:w to save, or ! to drop the changes)";

export class NotesApp {
  constructor({ role = "note", editor, crumbs, hub, agenda = {}, home, people, meetings, trash, goTo, api, trashApi,
                imagesApi, peopleApi, meetingsApi, recordsApi, linksApi, tasksApi = null, calendarApi = null,
                filesApi = null, templatesApi = null, foldersApi = null,
                timeApi = null, onCallApi = null, capturesApi = null, capture = {}, extraPages = {}, saveState = null, connection = null, prep = null, contextStrip = null,
                buttons = {}, status = null, dashboard = null, location = window.location, history = window.history,
                today = () => new Date(), changes = new Changes() }) {
    this.role = role;
    // "redraw" after every redraw, "trashed" (detail.id; detail.next, the note opened next or
    // null) as the open note goes to the Trash: for the Live page's sender (live/live-sender.js);
    // "cursor" as Today's cursor moves (its key-hint bar follows the row's kind).
    this.events = new EventTarget();
    this.status = status;
    this.dashboard = dashboard;
    this.filesApi = filesApi;
    this.templatesApi = templatesApi;
    this.foldersApi = foldersApi;
    this.timeApi = timeApi;
    this.onCallApi = onCallApi;
    this.onCall = new Rota();
    this.contextStrip = contextStrip ? new ContextStrip(contextStrip, { onOpen: (id) => this.guard(this.open(id)) }) : null;
    // The strip's bar and "left" move on with the clock.
    if (this.contextStrip) setInterval(() => this.drawContext(), 60 * 1000);
    // A person's Next 1:1 and the People page's Next together count only meetings still to
    // come: when one ends while they stay open, they are drawn again.
    if (role === "main") setInterval(() => this.redrawWhenMeetingEnds(), 60 * 1000);
    this.prep = prep ? new PrepBox(prep, { onOpen: (id) => this.guard(this.openFromHub(id)),
      onAddAll: (lines) => this.guard(this.addToAgenda(lines)) }) : null;
    this.saveStateNode = saveState;
    this.offline = false;
    this.timeSettings = null;
    this.folders = new Folders();
    this.folderId = null; // the folder page's (the main window)
    // The area every text template lives in ({ id, title }; GET /api/template/area),
    // and its text templates' first lines (its dashboard's).
    this.templatesArea = null;
    this.templateLines = new TemplateLines({ get: (id) => this.api.get(id), onLoaded: () => this.redraw() });
    this.files = new Files();
    this.taskId = null; // the task page's (the main window)
    this.taskNoteId = null; // its note, as the URL had it: says "in the trash" after a reload
    this.weekView = "plan"; // the Week page's Plan, Timesheet, On call or Worked On
    this.underLive = null; // the page the Live page took over from, to show when the note window closes
    this.editor = editor;
    this.tasksApi = tasksApi;
    this.calendarApi = calendarApi;
    this.tasks = new Tasks();
    this.sessions = [];
    this.importStatus = null;
    this.pending = [];
    this.changes = changes;
    this.peopleApi = peopleApi;
    this.meetingsApi = meetingsApi;
    this.recordsApi = recordsApi;
    this.trashApi = trashApi;
    this.trash = NO_TRASH;
    this.trashButton = trash?.button ?? null;
    this.records = new Records();
    this.people = new People();
    this.meetings = new Meetings();
    this.today = today;
    this.crumbs = crumbs;
    this.api = api;
    this.location = location;
    // The main window's one scroller: a page gone to opens at its top, Back returns to where
    // it was left (spec 047). The note window keeps its own ways.
    this.scroller = role === "main" ? hub?.page ?? null : null;
    // Every entry the app makes carries its step, for H and L at the ends (layout/page-history.js).
    this.history = new PageHistory(history, tabStorage(),
      { index: () => globalThis.navigation?.currentEntry?.index, scrollTop: () => this.scroller?.scrollTop ?? null });
    this.tree = new NoteTree();
    // Each save sends the note's [[wiki links]] along, for the Linked from tabs.
    this.linkIndex = new LinkIndex({ api: linksApi, onChange: () => this.redraw() });
    // A person's Backlinks show the line around each link and open at it: its note's text.
    // Each fetched text would redraw the page: those arriving within a frame make one redraw.
    this.linkTexts = new LinkTexts({ get: (id) => api?.get?.(id), onLoad: oncePerFrame(() => this.redraw()) });
    // The note a dashboard's backlink just put in the note window: Live stays down for it.
    this.quietLiveId = null;
    // A meeting's index holds its agenda's links and mentions too: each save sends both.
    this.session = new NoteSession({
      api: { ...api, save: this.announcing(this.capturing(this.linkIndex.saver(api.save,
        (note) => ({ body: note.body, agenda: this.agenda.textFor(note.id) })))) },
      onChange: () => {
        this.editor.modified = this.session.dirty;
        this.markEmptyFields();
        this.showSaveState();
      },
      onError: (error) => this.fail(error),
    });
    this.agendaEditor = agenda.editor ?? null;
    this.agenda = new AgendaField({
      editor: this.agendaEditor,
      field: agenda.field ?? null,
      api: meetingsApi ?? {},
      saver: (save) => this.announcing(this.linkIndex.saver(save, (note) => ({ body: this.editor.value, agenda: note.body }))),
      onChange: () => {
        this.markEmptyFields();
        this.showSaveState();
      },
      onError: (error) => this.fail(error),
    });
    // The server went away and came back: what wasn't saved meanwhile is saved now.
    connection?.addEventListener("lost", () => {
      this.offline = true;
      this.showSaveState();
    });
    connection?.addEventListener("connected", () => {
      const was = this.offline;
      this.offline = false;
      this.showSaveState();
      if (was) this.guard(this.saveAfterReconnect());
    });
    this.labels = hub.labels ?? {};
    this.dashboard?.attach(this);
    this.hubPage = new HubPage({
      ...hub,
      onOpen: (id, at) => this.guard(this.openFromHub(id, at)),
      onLeave: () => this.leaveSections(),
      controls: hubLineControls(this),
      tabActions: hubTabActions(this),
      renderSnippet: (markdown) => renderMarkdown(markdown, this.markdownOptions()),
      dashboard: role === "main",
    });
    const onPage = { onOpen: (id) => this.guard(this.open(id)), onLeave: () => this.leaveView() };
    // The pages drawn in place of a dashboard live in the main window only.
    const pages = role === "main" ? {
      home: new TodayPage(home.section, { ...onPage, today, actions: todayActions(this),
        onCursor: () => this.events.dispatchEvent(new Event("cursor")) }),
      people: peoplePage(people.section, { ...onPage, today, onAdd: () => this.guard(newPersonDialog(this)) }),
      meetings: meetingsPage(meetings.section, { ...onPage, today, onAdd: () => this.guard(newMeetingDialog(this)) }),
      trash: trashPage(trash.section, { onRestore: (id) => this.restoreFromTrash(id), onLeave: onPage.onLeave }),
      ...extraPages,
    } : {};
    this.views = new PageViews({ main: hub.page, pages, history: this.history, noteUrl: () => noteUrl(this.currentId),
      onDashboardCovered: () => this.hubPage.holdScrolls?.(),
      onDashboardShown: () => this.dashboardShown() });
    for (const [key, button] of Object.entries({ home: home?.button, people: people?.button, meetings: meetings?.button,
      trash: trash?.button })) {
      button?.addEventListener("click", () => {
        if (this.views.shown === key) this.leaveView();
        else this.showView(key, "push");
      });
    }
    goTo?.addEventListener("click", () => this.guard(openPalette(this)));
    buttons.palette?.addEventListener("click", () => this.guard(openPalette(this)));
    buttons.dashboard?.addEventListener("click", () => this.dashboardCommand());
    this.images = new NoteImages({ editor, api: imagesApi, target: () => this.imageTarget() });
    // \t \q \d \u in the note window's editor, the captured lines' marks, the strip under it.
    this.captures = role === "note" && capturesApi && capture.sheet
      ? new NoteCaptures(this, { api: capturesApi, sheet: capture.sheet, strip: capture.strip ?? null }) : null;
    // A task's notes in the note window's editor, in place of a note.
    this.taskNotes = role === "note" && tasksApi ? new TaskNotesMode(this, { api: tasksApi }) : null;
    registerNoteCommands(editor);
    if (this.agendaEditor) registerNoteCommands(this.agendaEditor);
    editor.completions = mentionCompletions(this);
    if (this.agendaEditor) this.agendaEditor.completions = editor.completions;
    // The note window's ```mermaid blocks: syntax as you type, Tab to the next ‹blank›. Outside
    // any fence, [[ completes note and task titles (spec 104): Mermaid answers first, only in
    // its own fence, and the links source never inside one.
    if (role === "note") {
      mermaidEditorHelp(editor);
      const mermaid = editor.contextCompletion;
      editor.contextCompletion = (context) => mermaid?.(context) ?? linkCompletion(context, linkItems(this.tree, this.tasks));
    }
    this.listen();
  }

  get currentId() {
    return this.session.note?.id ?? null;
  }

  /** Where a pasted or dropped image goes: the task whose notes are open, else the open note. */
  imageTarget() {
    if (this.taskNotes?.active) return { task: this.taskNotes.taskId };
    return this.currentId === null ? null : { note: this.currentId };
  }

  /** The note on screen, which the note commands act on (screen-note.js): in the main window
   * a page over the dashboard hides currentId; Live shows the note window's note. */
  screenNoteId() {
    return screenNoteId(this);
  }

  /** A note's saved fields changed: the open note's session takes them too. */
  updateMetaIfOpen(note) {
    if (note.id === this.currentId) this.session.updateMeta(note);
  }

  /** A note command changed a note: this window's tree, then the other window's. On Live the
   * note is the note window's, which shows its title and place only from its own tree. */
  async noteChanged(what = ["notes"]) {
    await this.refreshTree();
    this.changes.send({ type: "changed", what });
  }

  listen() {
    const editor = this.editor;
    editor.addEventListener("change", (event) => {
      // Only the editor's own change: a docked panel's input (the capture sheet) is a child of
      // <pd-editor>, so its native change bubbles here too, with no detail.
      if (event.target !== editor || !event.detail) return;
      if (this.taskNotes?.active) this.taskNotes.edited(event.detail.value);
      else this.session.edited(event.detail.value);
    });
    editor.addEventListener("save", (event) => this.saveCommand(Boolean(event.detail.force)));
    editor.addEventListener("files", (event) => this.guard(this.images.add(event.detail)));
    for (const box of [editor, this.agendaEditor].filter(Boolean)) {
      box.addEventListener("quit", () => box.showMessage("Nothing to close here: closing the tab stops Paradigm"));
      box.addEventListener("ex", (event) => this.guard(runNoteCommand(this, event.detail)));
      box.addEventListener("menu", (event) => {
        event.preventDefault();
        openSelectionMenu(this, event.detail, box);
      });
    }
    this.agendaEditor?.addEventListener("save", (event) => this.guard(this.saveAgendaCommand(Boolean(event.detail.force))));
    // A file dropped beside the editor would make the browser open it in place of the app.
    for (const type of ["dragover", "drop"]) {
      window.addEventListener(type, (event) => {
        if ([...(event.dataTransfer?.types ?? [])].includes("Files")) event.preventDefault();
      });
    }
    window.addEventListener("popstate", () => this.onPopState());
    window.addEventListener("pagehide", () => {
      this.taskNotes?.saveBeforeLeaving();
      this.session.saveBeforeLeaving();
      this.agenda.saveBeforeLeaving();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        this.taskNotes?.save().catch(() => {});
        this.session.save().catch(() => {});
        this.agenda.save().catch(() => {});
      }
      else this.guard(this.refreshTree());
    });
    // Another tab may have made or moved notes.
    window.addEventListener("focus", () => this.guard(this.refreshTree()));
    this.changes.listen((message) => this.guard(this.onMessage(message)));
  }

  /** A message from the app's other window (connection/changes.js): the main window asks the
   * note window to open a note; the note window asks the main window for a dashboard or a page. */
  async onMessage(message) {
    if (message.type === "open" && message.to === "note" && this.role === "note") {
      // Spec 111: an open names one note window when two are open (the launch race); one
      // without a target is anyone's. Answered before loading, so the sender knows it is here.
      if (message.target !== undefined && message.target !== this.windowId) return;
      // Spec 112: too late, the main window has opened its own note window for it by now.
      if (isLate(message, Date.now())) return;
      if (message.ask !== undefined) this.changes.send({ type: "opened", ask: message.ask, from: this.windowId });
      await this.refreshTree();
      if (message.task !== undefined) {
        await this.openTask(message.task);
        window.focus();
        return;
      }
      if (!this.tree.has(message.id)) return;
      await this.openFromHub(message.id, message.at ?? null);
      window.focus();
    } else if (message.type === "show" && message.to === "main" && this.role === "main") {
      await this.refreshTree();
      if (this.tree.has(message.id)) await this.open(message.id);
      // Asked from the note window: the keyboard comes here (Chrome may still refuse).
      window.focus();
    } else if (message.type === "view" && message.to === "main" && this.role === "main") {
      if (message.key === "folder") {
        await this.refreshTree();
        this.showFolder(message.folderId);
      } else if (message.key === "task") {
        // id is the task's here, not a hub's: showTask opens the dashboard under it.
        await this.refreshTree();
        await this.showTask(message.id);
      } else if (this.views.pages[message.key] || WEEK_TAB_KEYS.includes(message.key)) {
        // A page about one hub (its History) opens that hub's dashboard under it first.
        if (message.id !== undefined) {
          await this.refreshTree();
          if (this.tree.has(message.id)) await this.open(message.id);
        }
        this.showView(message.key, "push");
      }
      window.focus();
    } else if (message.type === "changed") {
      await this.refreshTree();
      await this.reloadIfChanged();
      // Archived or restored in the main window while its task's notes are open here.
      if (this.taskNotes?.active) this.lockArchivedTask();
    }
  }

  /** A task on an archived note is read-only, as on its page in the main window: reached here by
   * its address or Back, its notes show but take no typing, paste or drop. Restored: editable. */
  lockArchivedTask() {
    const task = this.taskNotes?.current();
    if (!task) return;
    const archived = isArchived(this.tree, task.note_id);
    const was = this.editor.readOnly;
    this.editor.readOnly = archived;
    if (archived && !was) this.say(`"${task.title}" is on an archived note: read-only`);
  }

  /** The open note was changed in another window (a box ticked there): show the new text
   * unless there are unsaved changes here (then the save finds the conflict, as usual). */
  async reloadIfChanged() {
    const id = this.currentId;
    if (id === null || this.session.dirty || this.agenda.dirty) return;
    // Trashed in the other window: fetching it would only report "No such note".
    if (!this.tree.has(id)) {
      await this.leaveTrashed();
      return;
    }
    const note = await this.api.get(id);
    const agendaChanged = note.agenda_version !== undefined && this.agenda.id === id
      && note.agenda_version !== this.agenda.session.note?.version;
    if (note.version === this.session.note?.version && !agendaChanged) return;
    // switchTo, not open: open() leaves a page shown in the main window (the Live page, while
    // this hub is typed in the note window), and a reload must not move the window anywhere.
    await this.switchTo(id, { discard: true, history: "none", heading: "" });
  }

  /** The note shown here went to the Trash from the other window. A page over it (a task
   * page, Live) says so itself; a bare dashboard (or the note window's note) would be left
   * empty, so move to its parent's dashboard (or the first top-level one) and say so. */
  async leaveTrashed() {
    if (this.views?.shown) return;
    const gone = this.session.note;
    const next = this.dashboardAfter(gone?.parent_id ?? null, gone?.id ?? null);
    // The same quiet path as trashCommand: in the note window, the dashboard that opens next
    // is not news for the Live page, so the main window stays where it is.
    this.events.dispatchEvent(new CustomEvent("trashed", { detail: { id: gone?.id ?? this.currentId, next } }));
    this.session.close();
    if (next !== null) await this.switchTo(next, { discard: true, history: "replace", heading: "" });
    else this.showNoNote();
    this.say(`"${gone?.title ?? "The note"}" was moved to the Trash`);
  }

  /** A save sends the note's "@Name ?" topic lines (capture.js); T:/D:/Q: lines are plain
   * text now (a capture is made by key: capture-actions.js). */
  capturing(save) {
    return async (note, options) => {
      const found = topicLines(note.body, this.tree);
      const captures = found.length ? found.map(toPayload) : undefined;
      const result = await save({ ...note, captures }, options);
      if (result?.captured) {
        this.changes.send({ type: "changed", what: ["topics"] });
        await this.refreshTree();
        this.say(`${result.captured} captured`);
      }
      return result;
    };
  }

  /** A save that tells the other windows once it is stored. */
  announcing(save) {
    return (note, options) => {
      const saving = save(note, options);
      saving.then(() => this.changes.send({ type: "changed", what: ["notes"] }), () => {});
      return saving;
    };
  }

  /** Loads the tree and opens what the URL asks for; `started` holds the promise. */
  start() {
    this.started = this.startUp();
    return this.started;
  }

  async startUp() {
    await this.refreshTree();
    await this.openFromUrl("replace");
    this.focusNote();
  }

  async openFromUrl(history) {
    const params = new URLSearchParams(this.location.search);
    const wanted = Number(params.get("note"));
    if (this.role === "main") return this.mainFromUrl(params, wanted, history);
    if (params.has("task") && this.taskNotes) return this.taskFromUrl(Number(params.get("task")), history);
    const id = this.tree.has(wanted) ? wanted : this.tree.children(null)[0]?.id;
    if (id === undefined) return;
    const opened = await this.open(id, { history });
    if (!opened && history === "none") this.history.pushState({}, "", noteUrl(this.currentId));
    // Opened at a line (a mention, from the main window): the cursor goes there.
    const line = params.get("line");
    if (opened && line !== null && history === "replace") {
      const box = params.get("field") === "agenda" && this.agendaEditor && this.agenda.id === id ? this.agendaEditor : this.editor;
      box.goToLine(Number(line));
    }
  }

  /** The note window on a task's notes (note.html?task=ID); a task gone leaves no note open. */
  async taskFromUrl(taskId, history) {
    if (this.tasks.get(taskId)) {
      await this.openTask(taskId, { history });
      return;
    }
    this.showNoNote();
    this.fail(new Error("E: that task is gone (deleted in another window?)"));
  }

  /** The note window: a task's notes in the editor (031). The open note is saved first, and
   * closed: no note menu, sheet, captures or Live page for notes while they are open. */
  async openTask(taskId, { history = "push" } = {}) {
    if (!this.taskNotes) throw new Error("E: a task's notes are written in the note window");
    const task = this.tasks.get(taskId);
    if (!task) throw new Error("E: that task is gone (deleted in another window?)");
    if (this.taskNotes.taskId === taskId) {
      this.editor.focus();
      return true;
    }
    if (!(await this.saveBeforeSwitching())) return false;
    this.session.close();
    this.agenda.open({});
    this.taskNotes.open(task);
    this.editor.readOnly = false;
    this.editor.value = task.notes ?? "";
    this.lockArchivedTask();
    if (history === "push") this.history.pushState({}, "", taskNotesUrl(taskId));
    if (history === "replace") this.history.replaceState({}, "", taskNotesUrl(taskId));
    this.redraw();
    this.editor.focus();
    return true;
  }

  /** The main window shows a dashboard (a hub's, a person's) or a page; any other note asked
   * for shows its hub, or Home when it has none. With nothing asked, Home. */
  async mainFromUrl(params, wanted, history) {
    // The Templates page became the Templates area's dashboard: its address takes the area's.
    if (params.has("templates") && this.templatesArea && this.tree.has(this.templatesArea.id)) {
      await this.open(this.templatesArea.id, { history: "none" });
      this.history.replaceState({}, "", noteUrl(this.templatesArea.id));
      return;
    }
    const asked = this.tree.has(wanted) ? wanted : null;
    // A plain note (bookmarked, typed, or reached by Back): the window never shows it itself.
    const plain = asked !== null && !this.isDashboard(asked) ? asked : null;
    const hub = plain !== null ? hubOf(this.tree, plain)?.id ?? null : null;
    const id = asked !== null && plain === null ? asked
      : hub ?? this.tree.children(null).find((note) => this.isDashboard(note.id))?.id ?? this.tree.children(null)[0]?.id;
    if (id === undefined) return;
    if (params.has("folder")) this.folderId = Number(params.get("folder"));
    if (params.has("history")) this.setHistory(Number(params.get("history")), this.historyRequest?.tab);
    if (params.has("task")) {
      this.taskId = Number(params.get("task"));
      this.taskNoteId = Number.isInteger(wanted) && wanted > 0 ? wanted : null;
    }
    this.weekView = params.has("time") ? "timesheet" : ["timesheet", "oncall", "worked"].includes(params.get("week")) ? params.get("week") : "plan";
    const flagged = this.views.fromUrl(params);
    // Only the asked note's own dashboard, or its hub's, may show it; anything else is Home,
    // never the first dashboard found, which a note command would then act on unseen.
    const view = flagged ?? (asked !== null && (plain === null || hub !== null) ? null : "home");
    // The address must name what is shown, even after Back or Forward ("none"): a note that
    // isn't on screen left in it would be the one a reload brings back.
    const rewrite = flagged === null && params.has("note") && asked !== id;
    // A page about to show (Today on the first load, a page reached by Back) is set first, so
    // the dashboard isn't drawn hidden under it: a busy one takes seconds.
    this.pageComing = view;
    let opened;
    try {
      opened = await this.open(id, { history: view || rewrite ? "none" : history });
      if (view) this.showView(view, history === "replace" || rewrite ? "replace" : "none");
    } finally {
      this.pageComing = null;
      // The page never came (an error on the way): the dashboard left uncovered is drawn.
      if (this.dashboardStale && !this.views.shown) this.redraw();
      if (!this.views.shown) this.hubPage.releaseScrolls?.();
    }
    if (!view && rewrite && opened) this.history.replaceState({}, "", noteUrl(this.currentId));
    if (plain === null || flagged !== null) return;
    if (!view) this.hubPage.selectNote?.(plain);
    this.say(`"${this.tree.get(plain).title}" is a note: Enter on it opens the note window`);
  }

  /** Whether the main window shows a note itself (a dashboard): a hub or a person. */
  isDashboard(id) {
    return isHub(this.tree, id) || isPerson(this.tree, id);
  }

  /** Escape in the sections: back to the text. */
  leaveSections() {
    this.editor.focus();
  }

  /** The main window: a note in the note window (placed by the screen, see note-window.js). */
  openInNoteWindow(id, at = null, { live = true } = {}) {
    const onBlocked = () => this.fail(new Error(BLOCKED));
    // Said and shown only once a window has the note: a silent notepad is asked first, and if
    // the fallback window is then blocked, only the E: line shows (spec 111).
    const onOpened = () => {
      this.say(`"${this.tree.get(id)?.title ?? ""}" is open in the note window`);
      if (live && this.views.pages.live) this.showView("live", "push");
    };
    // Any note opened in the note window shows on the Live page here (live/live-page.js),
    // unless the caller keeps the main window where it is (a backlink to a dashboard's line):
    // then the note window's "live" message for it must not bring Live up either.
    this.quietLiveId = live ? null : id;
    if (!openNoteWindow(id, { at, changes: this.changes, onBlocked, onOpened })) throw new Error(BLOCKED);
    return true;
  }

  /** The Live page heard that the note window opened another note: Live comes up here, unless
   * this window just opened that note asking to stay where it is (openInNoteWindow, live: false). */
  noteWindowOpened(id) {
    const quiet = this.quietLiveId === id;
    this.quietLiveId = null;
    if (!quiet) this.showView("live", "push");
  }

  async refreshTree() {
    const today = this.today();
    this.captures?.invalidate();
    const [notes, people, meetings, records, trash, , tasks, sessions, importStatus, files, folders, timeSettings, topics, onCall, pending, templatesArea] = await Promise.all([
      this.api.list(), this.peopleApi.list(), this.meetingsApi.list(), this.recordsApi.list(),
      this.trashApi.list(), this.linkIndex.refresh(), this.tasksApi?.list() ?? [],
      this.tasksApi?.sessions(localDay(addDays(today, -SESSIONS_BACK_DAYS)), localDay(addDays(today, SESSIONS_AHEAD_DAYS))) ?? [],
      this.calendarApi?.status().catch(() => null) ?? null,
      this.filesApi?.list() ?? undefined,
      this.foldersApi?.list() ?? [], this.timeApi?.settings().catch(() => null) ?? null,
      this.peopleApi.topics?.() ?? [], this.onCallApi?.list().catch(() => []) ?? [],
      // Imported events not yet filed: Today's day shows them (today-model.js dayTimeline).
      this.calendarApi?.pending?.().catch(() => []) ?? [],
      this.templatesApi?.area?.().catch(() => null) ?? null,
    ]);
    this.templatesArea = templatesArea?.id ? templatesArea : null;
    this.pending = pending;
    this.onCall = new Rota(onCall);
    this.topics = topics;
    this.timeSettings = timeSettings;
    this.folders = new Folders(folders);
    this.files = new Files(files);
    this.tasks = new Tasks(tasks);
    this.sessions = sessions;
    this.importStatus = importStatus;
    this.trash = trash;
    this.tree = new NoteTree(notes);
    this.people = new People(people);
    this.meetings = new Meetings(meetings);
    this.records = new Records(records);
    this.redraw();
  }

  /** Back or Forward (H, L or the browser's) landed on an entry: draw it. */
  onPopState() {
    this.history.popped();
    // Only the latest popstate lands: an earlier one still drawing would place the scroll of
    // the entry shown now before its page is drawn (the browser's Back pressed twice quickly).
    const pop = this.pops = (this.pops ?? 0) + 1;
    // A message about the page left behind (an error on it) would read as about this one.
    this.clearStatus();
    // The scroll is placed once the entry is drawn in full: its first draws on the way (the
    // dashboard under a page) would clamp the one Back returns to. Escape, H or L pressed while
    // Back was on its way run after the frame that re-applies it (spec 053), not in this tick.
    const drawn = this.openFromUrl("none").finally(async () => {
      if (pop !== this.pops) return;
      this.placeScroll({ landing: true });
      await afterFrame();
      if (pop === this.pops) this.history.landed();
    });
    this.guard(drawn);
    return drawn;
  }

  /** Opens a note. Returns false (and says why) when the open note's changes can't be saved.
   * In the main window, a note that isn't a dashboard opens in the note window. */
  async open(id, { history = "push", discard = false, heading = "", at = null } = {}) {
    if (this.role === "main" && !this.isDashboard(id)) return this.openInNoteWindow(id, at);
    const fresh = id !== this.currentId;
    // Opening a note (from the People page, Back, a link...) puts the note back in view.
    const leftView = Boolean(this.views.shown);
    // Hidden, the page leaves the scroller holding only the dashboard under it, whose height
    // would clamp the scroll Back to the page returns to: read it first.
    if (leftView && history === "push") this.history.holdScroll();
    try {
      return await this.openLeaving(id, { history, discard, heading, fresh, leftView });
    } finally {
      this.history.releaseScroll();
    }
  }

  async openLeaving(id, { history, discard, heading, fresh, leftView }) {
    if (leftView) {
      // The redraw below draws the dashboard, with the note this opens.
      redrawFollowing(this, () => this.views.hide());
      if (history === "push" && id === this.currentId) this.history.pushState({}, "", noteUrl(id));
      // switchTo skips the note already open, so the view's flag must leave the URL here
      // (:trash on Live goes back to the hub under the page).
      if (history === "replace" && id === this.currentId) this.history.replaceState({}, "", noteUrl(id));
    }
    // Leaving a page redraws below anyway: switchTo's own redraw would draw the dashboard twice.
    const result = await this.switchTo(id, { history, discard, heading, redraw: !leftView });
    // The open note's changes couldn't be saved: it stays, but the URL must leave the view.
    if (leftView && !result && history === "push") this.history.pushState({}, "", noteUrl(this.currentId));
    if (leftView) {
      this.redraw();
      this.focusNote();
    }
    if (result) rememberOpened(id);
    // A hub's linked folders are read again when its dashboard opens: new files show up.
    if (result && fresh && this.role === "main" && this.filesApi && isHub(this.tree, id)) this.guard(scanFolders(this, id));
    return result;
  }

  async switchTo(id, { history, discard, heading, redraw = true }) {
    if (id !== this.currentId || discard) {
      if (!discard && !(await this.saveBeforeSwitching())) return false;
      // A task's notes are saved even when the note's own edits are dropped (:e!).
      if (discard && this.taskNotes?.dirty && !(await this.saveBeforeSwitching())) return false;
      const note = await this.api.get(id);
      // Typed into the task's notes while the note loaded: saved now, or the switch stops.
      if (!(await this.saveTaskNotesBeforeClosing())) return false;
      this.taskNotes?.close();
      this.session.open(note);
      this.editor.readOnly = false;
      this.editor.value = note.body;
      this.agenda.open(note);
      if (history === "push") this.history.pushState({}, "", noteUrl(id));
      if (history === "replace") this.history.replaceState({}, "", noteUrl(id));
      if (redraw) this.redraw();
    }
    if (heading) this.goToHeading(heading);
    return true;
  }

  /** Saves a task's notes until nothing typed is left, so close() drops no text; a failure
   * shows its error and keeps the task's notes open. */
  async saveTaskNotesBeforeClosing() {
    try {
      while (this.taskNotes?.dirty) await this.taskNotes.save();
    } catch (error) {
      this.fail(error);
      return false;
    }
    return true;
  }

  async saveBeforeSwitching() {
    if (!this.session.dirty && !this.agenda.dirty && !this.taskNotes?.dirty) return true;
    try {
      await this.taskNotes?.save();
      await this.session.save();
      await this.agenda.save();
    } catch (error) {
      this.fail(error);
      return false;
    }
    if (this.session.dirty || this.agenda.dirty || this.taskNotes?.dirty) {
      this.fail(new Error(UNSAVED));
      return false;
    }
    return true;
  }

  goToHeading(heading) {
    const line = headingLine(this.editor.value, heading);
    if (line === null) this.fail(new Error(`E: no heading "${heading}" in this note`));
    else this.editor.goToLine(line);
  }

  redrawWhenMeetingEnds() {
    if (this.endedAtDraw === undefined) return; // not drawn yet
    const showsPeople = this.views.shown === "people" || (!this.views.shown && isPerson(this.tree, this.currentId));
    if (showsPeople && endedCount(this.tree, this.meetings, this.today()) !== this.endedAtDraw) this.redraw();
  }

  redraw() {
    const id = this.currentId;
    this.captures?.sync(id);
    this.endedAtDraw = endedCount(this.tree, this.meetings, this.today());
    showBreadcrumb(this.crumbs, this.tree, id, (target) => this.guard(this.open(target)),
      // Esc goes back to the note, not the crumb: a key typed next must reach the editor.
      (button) => openNoteMenu(this, button, { back: () => this.focusNote() }));
    if (this.taskNotes?.active) this.taskNotes.drawCrumbs(this.crumbs);
    const ctx = this.drawCtx(id);
    const trashed = this.trash.entries.length;
    if (this.trashButton) this.trashButton.textContent = trashed ? `Trash · ${trashed}` : "Trash";
    // A page covering the dashboard (Live, Today, the Week...) is the only one drawn: the
    // dashboard waits, stale, until it shows again (drawStaleDashboard). A busy person's,
    // drawn hidden under Live after each save in the note window, froze Live for seconds.
    if (this.dashboardCovered()) this.dashboardStale = true;
    else this.drawDashboard(ctx, id);
    this.dashboard?.show(ctx, this.tree.get(id) ?? null, this.session.note?.body ?? "", this.dashboardCovered());
    this.views.draw(ctx, this.crumbs);
    // A page shown over the note names the tab, not the note under it.
    const title = this.views.shown ? viewLabel(this.views.shown)
      : this.taskNotes?.active ? `${this.taskNotes.title} notes` : this.tree.get(id)?.title ?? this.session.note?.title;
    document.title = title ? `${title} - Paradigm` : "Paradigm";
    this.editor.hints = { cmdline: (text) => this.cmdlineHint(text), status: this.role === "note" ? mermaidStatusHint : undefined };
    this.prep?.show(ctx, this.tree.get(id) ?? null);
    this.drawContext();
    this.markEmptyFields();
    // Back and Forward place it when they land (onPopState).
    this.placeScroll();
    this.events.dispatchEvent(new Event("redraw"));
  }

  /** Whether a page covers the main window's dashboard, or is about to (mainFromUrl). */
  dashboardCovered() {
    return this.role === "main" && Boolean(this.views.shown || this.pageComing);
  }

  /** The hub's or person's sections (the note window's too). */
  drawDashboard(ctx, id) {
    // A person shown (the main window's dashboard, or the note window's Backlinks section).
    if (isPerson(this.tree, id)) {
      this.linkTexts.want(linksInto(this.tree, this.linkIndex.links, this.tree.get(id)).map((entry) => entry.note));
    }
    this.hubPage.show(ctx, id);
    this.dashboardStale = false;
  }

  /** The dashboard shows again (PageViews' onDashboardShown): drawn if stale, its cards back at
   * the scrolls they had when the page covered it. */
  dashboardShown() {
    this.drawStaleDashboard();
    // Uncovered only on the way to another page (Back from Today onto Live's step): the scrolls
    // stay held, as a hold made now would read them off rows the page's CSS has just dropped.
    if (!this.pageComing) this.hubPage.releaseScrolls?.();
  }

  /** Drawn now if a change came while a page covered it, before the scroll is placed. Not when
   * a redraw follows at once (redrawFollowing) or another page is on its way: it would be
   * drawn twice. */
  drawStaleDashboard() {
    if (!this.dashboardStale || this.redrawFollows || this.dashboardCovered()) return;
    this.drawDashboard(this.drawCtx(this.currentId), this.currentId);
  }

  /** What a draw reads: the app's data, around the note id. */
  drawCtx(id) {
    return { tree: this.tree, people: this.people, meetings: this.meetings, records: this.records, linkTexts: this.linkTexts,
      links: this.linkIndex.links, mentions: this.linkIndex.mentions, trash: this.trash, tasks: this.tasks,
      sessions: this.sessions, importStatus: this.importStatus, pending: this.pending ?? [],
      templatesAreaId: this.templatesArea?.id ?? null,
      // Read only for the Templates dashboard: each template's text is a request.
      templateLines: this.role === "main" && id === this.templatesArea?.id ? this.templateLines.load(this.tree) : new Map(),
      body: { id, text: this.session.note?.id === id ? this.session.note.body ?? "" : "" },
      files: this.files, folders: this.folders, folderId: this.folderId, taskId: this.taskId, taskNoteId: this.taskNoteId,
      timeSettings: this.timeSettings, topics: this.topics ?? [], onCall: this.onCall, today: this.today(),
      captures: { source: id, list: this.captures?.of(id) ?? [] } };
  }

  /** After a draw: a page new since the last one (its step or its address) scrolls where the
   * history says (the top, or where Back left it); a redraw of the page shown keeps its scroll.
   * Live places its own (scroll-memory.js, OWN_SCROLL_VIEWS). */
  placeScroll({ landing = false } = {}) {
    if (!this.scroller) return;
    const top = this.history.scrollToPlace(this.location.search, { landing, view: this.views?.shown ?? null });
    if (top === null) return;
    const scroller = this.scroller;
    scroller.scrollTop = top;
    // Content that grows a moment after the draw (images, a page's data) would have clamped it.
    if (top > scroller.scrollTop + 1) requestAnimationFrame(() => { scroller.scrollTop = top; });
  }

  /** The note window's bar: whether the open note's changes are saved. */
  showSaveState() {
    if (!this.saveStateNode || !this.session) return;
    const sessions = [this.session, this.agenda?.session, this.taskNotes?.session].filter(Boolean);
    drawSaveState(this.saveStateNode, saveStateOf({
      dirty: sessions.some((each) => each.dirty), saving: sessions.some((each) => each.saving),
      failed: sessions.some((each) => each.failed), offline: this.offline, conflict: sessions.some((each) => each.conflict),
    }));
  }

  async saveAfterReconnect() {
    if (this.taskNotes?.dirty) await this.taskNotes.save();
    if (this.session.dirty && !this.session.conflict) await this.session.save();
    if (this.agenda?.dirty) await this.agenda.save();
    if (!this.session.dirty && !this.taskNotes?.dirty) this.say("Back: your changes are saved");
  }

  /** The renderer's options: wiki links resolve from fromId (the nearest note wins). */
  markdownOptions(fromId = this.currentId) {
    return {
      resolveWikiLink: (link) => this.wikiHref(link, fromId),
      resolveMention: (name) => {
        const person = personForMention(this.tree, name);
        return person ? { href: noteUrl(person.id), archived: isArchived(this.tree, person.id) } : null;
      },
    };
  }

  /** The open note's captures, for the Live page: a chip after each captured line (from the
   * captures, capture-model.js); a decision or question made from its text otherwise (the
   * right-click menu's) gets its badge after the text it was made from. */
  highlightsOf(id) {
    if (id === null) return [];
    const labels = { decision: "Decision", question: "Question" };
    const captures = this.captures?.of(id) ?? [];
    const captured = new Set(captures.filter((capture) => capture.kind !== "task").map((capture) => capture.id));
    const records = recordsFrom(this.tree, this.records, id).filter((record) => record.quote && !captured.has(record.id)).map((record) => ({
      text: record.quote,
      label: record.kind === "question" && record.answered ? "Answered" : labels[record.kind],
      title: `${labels[record.kind]}: ${this.tree.get(record.id).title} (click to open)`,
      data: record.id,
      kind: record.kind,
    }));
    return [...(this.captures?.highlights(id) ?? []), ...records];
  }

  drawContext() {
    this.contextStrip?.show({ tree: this.tree, meetings: this.meetings, tasks: this.tasks, sessions: this.sessions }, this.today());
  }

  /** The Prep box's Add all to agenda: lines at the end of the open meeting's agenda. */
  async addToAgenda(lines) {
    const box = this.agendaEditor;
    if (!box || this.agenda.id !== this.currentId) throw new Error("E: open the meeting to add to its agenda");
    const text = box.value.replace(/\s+$/, "");
    const fresh = lines.filter((line) => !text.includes(line));
    if (!fresh.length) return this.say("Already on the agenda");
    box.value = text ? `${text}\n${fresh.join("\n")}` : fresh.join("\n");
    box.dispatchEvent(new CustomEvent("change", { detail: { value: box.value } }));
    this.say(`${fresh.length} added to the agenda`);
    return undefined;
  }

  /** While :t is typed: what task it will make, and where. */
  cmdlineHint(text) {
    const match = /^:t!?\s+(.+)$/.exec(text);
    if (!match || this.currentId === null) return "";
    const parsed = parseTaskText(match[1], this.tree, this.today());
    if (!parsed.title) return "";
    const owner = hubOf(this.tree, this.currentId) ?? this.tree.get(this.currentId);
    return `${captureText({ kind: "task", ...parsed }, this.today())} · on ${owner?.title ?? "this note"}: “${parsed.title}”`;
  }

  /** The labels over the text boxes show their hint while the box is empty. */
  markEmptyFields() {
    if (this.labels.main) this.labels.main.dataset.empty = String(!this.editor.value.trim());
    if (this.labels.agenda && this.agendaEditor) this.labels.agenda.dataset.empty = String(!this.agendaEditor.value.trim());
  }

  /** A [[link]]'s address: a note's, else (no note by that name) a task's page (spec 104),
   * marked with its id so a click opens it with showTask. */
  wikiHref(link, fromId = this.currentId) {
    if (!link.target) return null;
    const found = resolveTarget(this.tree, this.tasks, fromId, link.target);
    if (found.task) {
      const { id, note_id: noteId } = found.task;
      const under = this.isDashboard(noteId) ? noteId : hubOf(this.tree, noteId)?.id ?? noteId;
      return { href: `/?note=${encodeURIComponent(under)}&task=${encodeURIComponent(id)}`, exists: true,
        archived: isArchived(this.tree, noteId), task: id };
    }
    if (!found.note) return { href: null, exists: false };
    return { href: noteUrl(found.note.id), exists: true, archived: isArchived(this.tree, found.note.id) };
  }

  // ---- the ex commands (commands.js) ---------------------------------------------------

  async saveAgendaCommand(force) {
    try {
      await this.agenda.save({ force });
      this.agendaEditor.showMessage("Agenda saved");
    } catch (error) {
      this.agendaEditor.showMessage(error?.message ?? String(error), { error: true });
    }
  }

  async saveCommand(force) {
    if (this.taskNotes?.active) {
      await this.taskNotes.saveCommand();
      return;
    }
    try {
      await this.session.save({ force });
      this.say(`"${this.session.note?.title ?? ""}" saved`);
    } catch (error) {
      this.fail(error);
    }
  }

  async editCommand(arg, bang) {
    if (!arg.trim()) {
      if (this.session.dirty && !bang) throw new Error(UNSAVED);
      await this.open(this.currentId, { discard: true, history: "none" });
      this.say(`"${this.session.note.title}" loaded from the database`);
      return;
    }
    const found = resolveLink(this.tree, this.currentId, arg);
    if (!found.note) throw new Error(explainMissing(arg, found));
    await this.open(found.note.id, { discard: bang });
  }

  async createCommand(title, where) {
    if (!title.trim()) throw new Error("E471: Argument required: the new note's title");
    // The note on screen, not the hub a main-window page hides; none open at all (an empty
    // database) is the same refusal as a page with no note.
    const id = this.screenNoteId();
    if (id === null) throw new Error(NO_NOTE);
    const parentId = where === "under" ? id : this.tree.parentId(id);
    await this.createAndOpen(parentId, title);
  }

  /** strict (from a dialog): an open note that can't be saved first is an error to show there. */
  async createAndOpen(parentId, title, { strict = false, make = null } = {}) {
    if (!(await this.saveBeforeSwitching())) {
      if (strict) throw new Error("This note's changes could not be saved first");
      return;
    }
    const note = make ? await make() : await this.api.create(parentId, title);
    // The other window's tree learns of it too (its palette, a dashboard's Notes count).
    await this.noteChanged();
    await this.open(note.id);
    this.say(`"${note.title}" made at ${this.tree.pathText(note.id)}`);
  }

  /** Makes a top-level note filed as kind (a project, area or resource) and opens it; areaId
   * puts a new project in an area; timeCode is its timesheet code; folderId a resource in a
   * folder. From a dialog: errors are thrown for it to show. */
  async createFiled(kind, title, { areaId = null, timeCode = "", folderId = null } = {}) {
    if (!(await this.saveBeforeSwitching())) throw new Error("This note's changes could not be saved first");
    const made = await this.api.create(null, title);
    await this.api.setKind(made.id, kind);
    if (folderId !== null) await this.foldersApi.putNote(made.id, folderId);
    if (areaId !== null) await this.api.setArea(made.id, areaId);
    if (timeCode) await this.api.setTimeCode(made.id, timeCode);
    await this.noteChanged();
    await this.open(made.id);
    const where = areaId === null ? groupLabel(this.tree, made.id) : `${groupLabel(this.tree, made.id)}, in ${this.tree.get(areaId).title}`;
    this.say(`"${made.title}" made in ${where}`);
  }

  /** New in a group (a landing page's New): a note there (a person in People; in Resources, a
   * note or a folder). back(): where the focus goes when that menu closes (a landing page's list). */
  newInGroup(group, anchor = null, { back = null } = {}) {
    if (group.folders && anchor) return addInFolderMenu(this, null, anchor, { back });
    if (group.kind === "person") return newPersonDialog(this);
    if (group.kind === "template") return newTemplateDialog(this);
    return newNoteDialog(this, null, { heading: addLabel(group), kind: group.kind,
      label: "Title" });
  }

  async renameCommand(title) {
    if (!title.trim()) throw new Error("E471: Argument required: the new title");
    const note = await this.api.rename(this.screenNoteId(), title);
    this.updateMetaIfOpen(note);
    await this.noteChanged();
    this.say(`Renamed to "${note.title}"`);
  }

  async parentCommand(arg) {
    const text = arg.trim();
    if (!text) throw new Error("E471: Argument required: the note to put this one under, or /");
    let parentId = null;
    if (text !== "/") {
      const found = resolveLink(this.tree, this.screenNoteId(), text);
      if (!found.note) throw new Error(explainMissing(text, found));
      parentId = found.note.id;
    }
    await this.moveUnder(parentId);
  }

  /** Puts the note on screen under another note (null: the top level). */
  async moveUnder(parentId) {
    const note = await this.api.move(this.screenNoteId(), parentId);
    this.updateMetaIfOpen(note);
    await this.noteChanged();
    this.say(`Now at ${this.tree.pathText(note.id)}`);
  }

  async kindCommand(group) {
    const id = this.screenNoteId();
    if (id === null) throw new Error("E: no note is open");
    const wasNested = this.tree.parentId(id) !== null;
    const note = await this.api.setKind(id, group.kind);
    this.updateMetaIfOpen(note);
    await this.noteChanged();
    const moved = wasNested ? " moved to the top level and" : "";
    this.say(`"${note.title}"${moved} is now ${group.asWhat}`);
  }

  /** Opens a note from a section row; at: { field, line } puts the cursor there (a backlink's
   * mention or link). In the main window a dashboard opens as itself, but with a line it opens
   * in the note window at that line (as Edit ↗ does), the main window staying where it is. */
  async openFromHub(id, at = null) {
    if (this.role === "main" && !this.isDashboard(id)) return this.openInNoteWindow(id, at);
    // Spec 089: a dashboard's line opens in the note window and the main window stays put.
    if (this.role === "main" && at) return this.openInNoteWindow(id, at, { live: false });
    const opened = await this.open(id);
    if (!opened) return;
    const box = at?.field === "agenda" && this.agendaEditor && this.agenda.id === id ? this.agendaEditor : this.editor;
    if (at) box.goToLine(at.line);
    box.focus();
  }

  async hubCommand() {
    if (!this.hubPage.hasPanel) throw new Error("E: this note has no sections (a hub, a person or a meeting has them)");
    this.hubPage.focus();
  }

  async setProjectStatus(id, status) {
    const note = await this.api.setStatus(id, status);
    await this.refreshTree();
    this.say(`"${note.title}" is ${status === "on_hold" ? "on hold" : "active"}`);
  }

  async setProjectDue(id, due) {
    const note = await this.api.setDue(id, due);
    await this.refreshTree();
    this.say(due ? `"${note.title}" is due ${due}` : `"${note.title}" has no due date`);
  }

  /** A project's or an area's timesheet code ("" for none). */
  async setTimeCode(id, code) {
    const note = await this.api.setTimeCode(id, code);
    await this.refreshTree();
    this.changes.send({ type: "changed", what: ["notes"] });
    this.say(note.time_code ? `"${note.title}" books time to ${note.time_code}` : `"${note.title}" has no time code`);
  }

  /** :calendar, gw: the Week page's Plan in the main window. */
  calendarCommand() {
    this.showView("calendar", "push");
  }

  /** :oncall: the Week page's On call (the rota) in the main window. */
  onCallCommand() {
    this.showView("oncall", "push");
  }

  /** :worked: the Week page's Worked On in the main window. */
  workedCommand() {
    this.showView("worked", "push");
  }

  /** :time: the Week page's Timesheet in the main window. */
  timeCommand() {
    this.showView("time", "push");
  }

  /** :dashboard, the Dashboard button (the note window): the open note's hub (or person) on
   * the main window. */
  dashboardCommand() {
    const id = this.screenNoteId();
    const target = id === null ? null : this.isDashboard(id) ? id : hubOf(this.tree, id)?.id ?? null;
    if (this.role === "main") {
      if (target !== null) this.guard(this.open(target));
      return;
    }
    if (target === null) showMainWindow({ type: "view", key: "home" }, this.changes);
    else showMainWindow({ type: "show", id: target }, this.changes);
  }

  /** A folder's page (the main window): from the note window, it shows there. */
  showFolder(folderId) {
    if (this.role !== "main") {
      showMainWindow({ type: "view", key: "folder", folderId }, this.changes);
      return;
    }
    this.folderId = folderId;
    this.views.show("folder", "push", `folder=${folderId}`);
    this.redraw();
  }

  /** A folder was made, renamed, moved or trashed (or a note moved between them): every
   * window shows it. gone: a trashed folder, whose page then leaves for Home. */
  async folderChanged(message, { gone = null } = {}) {
    await this.refreshTree();
    this.changes.send({ type: "changed", what: ["notes"] });
    if (gone !== null && this.views.shown === "folder" && !this.folders.has(this.folderId)) this.showView("home", "push");
    this.say(message);
  }

  /** A task's page (the main window), over its note's dashboard (the note itself when it is
   * one, else its hub): from the note window, it shows there. The dashboard is a step of its
   * own, so Back (Escape) returns to it, wherever the task was opened from; from a task's page
   * (a subtask, a crumb) the new page takes the URL's place. */
  async showTask(taskId) {
    if (this.role !== "main") {
      showMainWindow({ type: "view", key: "task", id: taskId }, this.changes);
      return;
    }
    const task = this.tasks.get(taskId);
    if (!task) throw new Error("E: that task is gone (deleted in another window?)");
    const under = this.isDashboard(task.note_id) ? task.note_id : hubOf(this.tree, task.note_id)?.id ?? null;
    const fromTaskPage = this.views.shown === "task";
    // From the History page over the same dashboard, the task page steps over it: Back returns there.
    const overHistory = this.views.shown === "history" && under === this.currentId;
    const needsOpen = under !== null && (under !== this.currentId || (!fromTaskPage && !overHistory && this.views.shown));
    if (needsOpen && !(await this.open(under, { history: fromTaskPage ? "none" : "push" }))) return;
    this.taskId = taskId;
    this.taskNoteId = task.note_id;
    this.views.show("task", "push", `task=${taskId}`);
    this.redraw();
  }

  /** g h, History ↗: a project's History page (the main window), over its dashboard; tab: the
   * one it opens on (a section's link), else Everything. */
  async showHistory(id = this.currentId, tab = "everything") {
    const project = id === null || id === undefined ? null : this.tree.get(id);
    if (!project || project.kind !== "project" || this.tree.parentId(project.id) !== null) throw new Error("E: History is a project's");
    if (this.role !== "main") throw new Error("E: History shows in the main window");
    if (this.currentId !== project.id && !(await this.open(project.id))) return;
    this.setHistory(project.id, tab, { fresh: true });
    this.views.show("history", "push", `history=${project.id}`);
    this.redraw();
  }

  /** Which project's History shows, and on which tab; fresh: asked again (a key, a link), so the
   * page starts over on that tab rather than where it was left (Back from a task's page). */
  setHistory(id, tab = "everything", { fresh = false } = {}) {
    if (!fresh && this.historyRequest?.id === id) return;
    this.historyRequest = { id, tab: tab ?? "everything" };
  }

  /** g h in the main window: the History of the project on the dashboard shown. */
  async historyKey() {
    if (this.views.shown === "history") return;
    if (this.views.shown) throw new Error("E: History is a project's");
    await this.showHistory();
  }

  /** The top bar's Templates, :templates and the old &templates address: the Templates area's
   * dashboard, in the main window. */
  async openTemplatesArea() {
    if (!this.templatesArea) await this.refreshTree();
    const id = this.templatesArea?.id;
    if (!id || !this.tree.has(id)) throw new Error("E: the Templates area is missing: restart Paradigm to make it again");
    if (this.role !== "main") {
      showMainWindow({ type: "show", id }, this.changes);
      return;
    }
    await this.open(id);
  }

  /** A person's name changed: offer to make their @mentions follow. */
  offerMentionRewrite(personId, before, after) {
    return rewriteMentionsOf(this, personId, before, after);
  }

  /** Rewrites the open note's text (and agenda) in place, as edits: they save as usual.
   * change(text) -> { text, changed }; returns how many changes were made. */
  rewriteOpenText(change) {
    let changed = 0;
    for (const box of [this.editor, this.agenda.id === this.currentId ? this.agendaEditor : null].filter(Boolean)) {
      const result = change(box.value);
      if (!result.changed) continue;
      box.value = result.text;
      box.dispatchEvent(new CustomEvent("change", { detail: { value: result.text } }));
      changed += result.changed;
    }
    return changed;
  }

  /** Saves another note's new text (not the open one), with its index. */
  async saveOther(note, body, agenda) {
    await this.api.save({ id: note.id, body, version: note.version, ...indexTexts({ body, agenda: agenda ?? note.agenda }) });
  }

  async saveOtherAgenda(note, agenda, body) {
    await this.meetingsApi.saveAgenda({ id: note.id, body: agenda, version: note.agenda_version,
      ...indexTexts({ body: body ?? note.body, agenda }) });
  }

  personDetails(id) {
    return personDetailsDialog(this, this.tree.get(id));
  }

  async inAreaCommand(arg) {
    const text = arg.trim();
    let areaId = null;
    if (text) {
      const found = resolveLink(this.tree, this.screenNoteId(), text);
      if (!found.note) throw new Error(explainMissing(text, found));
      areaId = found.note.id;
    }
    await this.setAreaOf(this.screenNoteId(), areaId);
  }

  /** Puts a project in an area (null: in none). */
  async setAreaOf(id, areaId) {
    const note = await this.api.setArea(id, areaId);
    this.updateMetaIfOpen(note);
    await this.noteChanged();
    const where = areaId === null ? "in no area now" : `now in ${this.tree.get(areaId).title}`;
    this.say(`"${note.title}" is ${where}`);
  }

  async archiveCommand() {
    const id = this.screenNoteId();
    if (id === null) throw new Error("E: no note is open");
    const top = topNoteOf(this.tree, id);
    if (top.id !== id) throw new Error(`E: only a whole hub is archived: this note is in "${top.title}" (open it, then :archive)`);
    if (top.archived_at) throw new Error(`E: "${top.title}" is already archived (:restore brings it back)`);
    const refused = templatesAreaRefusal(this.tree, this.templatesArea?.id, id);
    if (refused) throw new Error(`E: ${refused}`);
    const { note, inside } = await this.api.archive(id, true);
    this.updateMetaIfOpen(note);
    await this.noteChanged();
    const notes = inside === 0 ? "" : ` with ${inside} note${inside === 1 ? "" : "s"}`;
    this.say(`"${note.title}" archived${notes} (Restore or :restore brings it back)`);
  }

  async restoreCommand() {
    const id = this.screenNoteId();
    if (id === null) throw new Error("E: no note is open");
    const top = topNoteOf(this.tree, id);
    if (!top.archived_at) throw new Error(`E: "${top.title}" is not archived`);
    const note = await this.unarchive(top.id);
    this.say(`"${note.title}" restored to ${groupLabel(this.tree, note.id)}`);
  }

  /** The Archive page's Restore (its button, r): that row's hub back in its group, the page
   * left open (the row leaves its list). */
  async restoreFromArchive(id) {
    const note = await this.unarchive(id);
    this.say(restoredText(this.tree, note.id));
  }

  async unarchive(id) {
    const { note } = await this.api.archive(id, false);
    this.updateMetaIfOpen(note);
    await this.noteChanged();
    return note;
  }

  /** :home, :people, :meetings (history "push"), or a URL with the flag ("replace", "none"). */
  showView(key, history) {
    // Templates is the Templates area's dashboard now (spec 060), in either window.
    if (key === "templates") return this.guard(this.openTemplatesArea());
    // The note window has no pages: they show in the main window.
    if (this.role === "note") {
      showMainWindow({ type: "view", key }, this.changes);
      return;
    }
    // The calendar, the timesheet, the rota and Worked On are the Week page's tabs.
    if (WEEK_TAB_KEYS.includes(key)) {
      this.weekView = WEEK_TAB_OF[key];
      key = "week";
    }
    // A page about one thing keeps which one in its URL flag.
    // An address already on &live (Back, Forward, a reload) is Live's own step: the page under
    // it stays the one remembered when that step was made (open() hides the view first).
    if (key === "live" && this.views.shown !== "live") {
      this.underLive = viewUnderLive(this.location.search, this.history.state) ?? this.underLive;
    }
    const flag = key === "folder" ? `folder=${this.folderId}`
      : key === "history" ? `history=${this.historyRequest?.id ?? this.currentId}`
      : key === "task" ? `task=${this.taskId}` : key === "week" && this.weekView !== "plan" ? `week=${this.weekView}` : key;
    this.views.show(key, history, flag);
    this.redraw();
  }

  /** The note window closed: the page Live took over from shows again in the Live page's
   * history step, so Back never lands on a dead Live page. A gone note shows Today
   * (mainFromUrl). Nothing happens once the window has moved off Live. */
  async leaveLive() {
    const under = returnTo(this.views.shown, this.underLive);
    if (!under) return;
    this.underLive = null;
    // The page takes Live's step, a step further from the note than its own was: Escape there
    // goes back as far as Escape from Live would have.
    const leave = this.history.state?.leave;
    const state = under.state?.view && leave ? { ...under.state, leave } : under.state;
    this.history.replaceState(state, "", `${this.location.pathname}${under.search}`);
    await this.openFromUrl("replace");
    // The step keeps its mark (a page reached by a command): Escape there still goes Back.
    if (this.views.shown) this.history.replaceState(state, "", this.location.href);
  }

  /** Escape on a page. After H or L it waits for that page to land: the way back is its own. */
  leaveView() {
    this.history.whenSettled(() => this.leaveViewNow());
  }

  leaveViewNow() {
    // A main window with no dashboard to go back to stays on Home.
    if (this.role === "main" && !this.isDashboard(this.currentId)) {
      if (this.views.shown !== "home") this.showView("home", "push");
      return;
    }
    let wentBack = false;
    redrawFollowing(this, () => { wentBack = this.views.leave(); });
    if (wentBack) return;
    this.redraw();
    this.focusNote();
  }

  /** The note, or the hub panel when it is expanded over the note. */
  focusNote() {
    if (this.role === "main") {
      if (this.views.shown) this.views.pages[this.views.shown].focus();
      else if (this.dashboard?.hasChart) this.dashboard.focus();
      else this.hubPage.focus();
    } else if (this.hubPage.editorHidden) this.hubPage.focus();
    else this.editor.focus();
  }

  async exportCommand() {
    const id = this.screenNoteId();
    if (id === null) throw new Error("E: no note is open");
    this.say("Exporting…");
    // The editor holds the open note's text; the Live page holds the note window's as typed
    // there, which may be ahead of its last save.
    const rootBody = id === this.currentId ? this.editor.value
      : liveBodyOf(this, id) ?? (await this.api.get(id)).body;
    const { file, count } = await exportNote({ tree: this.tree, rootId: id, rootBody, notesApi: this.api });
    const others = count === 0 ? "" : ` with ${count} linked note${count === 1 ? "" : "s"}`;
    this.say(`"${this.tree.get(id)?.title ?? ""}" exported${others} as ${file}`);
  }

  async trashCommand(recursive) {
    // The note on screen: on Live, the note window's note, not the hub under the page.
    const id = this.screenNoteId();
    // With no hub left the main window shows no note: say so, rather than send id null.
    if (id === null) throw new Error("E: no note is open");
    // The main window goes to a dashboard: a plain note would open in the note window and
    // pull this window to the Live page.
    // The server refuses this too (409), but asking it shows up as a failed load in the
    // browser's console; the tree already knows. The server stays the authority on the rest.
    if (!recursive && this.tree.children(id).length > 0) {
      throw new Error("E: The note has notes under it: :trash! deletes them too");
    }
    const refused = templatesAreaRefusal(this.tree, this.templatesArea?.id, id);
    if (refused) throw new Error(`E: ${refused}`);
    const next = this.role === "main" ? this.dashboardAfter(this.tree.parentId(id), id) : this.nextAfterDeleting(id);
    await this.api.remove(id, recursive);
    this.events.dispatchEvent(new CustomEvent("trashed", { detail: { id, next } }));
    const title = this.tree.get(id)?.title ?? this.session.note?.title ?? "";
    if (id === this.currentId) this.session.close();
    await this.refreshTree();
    // The other window may show a page about this note (a task page): it redraws on this.
    this.changes.send({ type: "changed", what: ["notes", "tasks"] });
    // Only the trashed note's edits are thrown away: on Live, the hub under the page is
    // another note, whose unsaved edits are saved as usual.
    if (next !== null) await this.open(next, { history: "replace", discard: id === this.currentId });
    // No dashboard left: Home, rather than the gone note's page with nothing behind it.
    else if (this.role === "main") this.showView("home", "push");
    else this.showNoNote();
    this.say(`"${title}" moved to the Trash (kept for ${this.trash.days} days)`);
  }

  /** From the Trash page: brings a note back (with the notes trashed with it) and opens it. */
  async restoreFromTrash(id) {
    let answer;
    try {
      answer = await this.trashApi.restore(id);
    } catch (error) {
      this.views.pages.trash.say(error.message);
      return;
    }
    const { note, renamed } = answer;
    await this.refreshTree();
    this.changes.send({ type: "changed", what: ["notes", "tasks"] });
    await this.open(note.id);
    const where = this.tree.parentId(note.id) === null ? groupLabel(this.tree, note.id) : whereText(this.tree, note.id);
    this.say(`"${note.title}" restored to ${where}${renamed ? " (its title was taken there)" : ""}`);
  }

  /** Nothing left to open after a trash: the gone note's text would stay in the editor, and
   * what is typed there would save nowhere, so the editor empties and takes no typing until a
   * note opens (switchTo). */
  showNoNote() {
    if (this.role === "main") return;
    this.editor.value = "";
    this.editor.readOnly = true;
    this.agenda?.open({});
    this.redraw();
  }

  /** The dashboard to show once a note under parent (gone, if given) leaves: the parent's
   * (the parent itself, else its hub), else the first top-level one. Null when there is none. */
  dashboardAfter(parent, gone = null) {
    const near = parent !== null && parent !== gone && this.tree.has(parent)
      ? (this.isDashboard(parent) ? parent : hubOf(this.tree, parent)?.id ?? null) : null;
    if (near !== null && near !== gone) return near;
    return this.tree.children(null).find((note) => note.id !== gone && this.isDashboard(note.id))?.id ?? null;
  }

  /** Where to go once a note is gone: its parent, else a sibling, else any other top note. */
  nextAfterDeleting(id) {
    const parent = this.tree.parentId(id);
    if (parent !== null) return parent;
    const other = this.tree.children(null).find((note) => note.id !== id);
    return other?.id ?? null;
  }

  // ---- errors ---------------------------------------------------------------------------

  guard(promise) {
    Promise.resolve(promise).catch((error) => this.fail(error));
  }

  fail(error) {
    const text = error?.message ?? String(error);
    this.say(/^E\d*:/.test(text) ? text : `E: ${text}`, { error: true });
  }

  /** Empties the main window's status line; the note window's is the editor's own. */
  clearStatus() {
    if (this.role !== "main" || !this.status) return;
    clearTimeout(this.statusTimer);
    this.status.textContent = "";
    this.status.classList.remove("status-line--error");
  }

  /** A message for the user: the editor's status line, or the main window's. */
  say(text, { error = false } = {}) {
    if (this.role === "main" && this.status) {
      this.status.textContent = text;
      this.status.classList.toggle("status-line--error", error);
      clearTimeout(this.statusTimer);
      this.statusTimer = setTimeout(() => {
        this.status.textContent = "";
      }, error ? 12000 : 6000);
    } else {
      this.editor.showMessage(text, { error });
      // The open sections sheet covers the editor's status line: say it over the sheet's bar too.
      this.hubPage?.sheet?.showMessage(text, { error });
    }
  }
}

/** Runs work (a page hidden) that the app follows with a redraw, which draws the dashboard:
 * drawStaleDashboard leaves it to that redraw. */
function redrawFollowing(app, work) {
  app.redrawFollows = true;
  try {
    work();
  } finally {
    app.redrawFollows = false;
  }
}

/** Resolves after the next frame, once requestAnimationFrame callbacks set before it have run
 * (placeScroll's re-apply). */
function afterFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function groupLabel(tree, id) {
  const group = groupOf(tree, id);
  return group.kind ? group.heading : "the Inbox";
}

// The page a note's URL points at: the main window's (/) or the note window's (/note.html).
let notePath = "/";

export function setNotePath(path) {
  notePath = path;
}

export function noteUrl(id) {
  // No note open (none made yet, or the last one trashed): no ?note=null in the address.
  if (id === null || id === undefined) return notePath;
  return `${notePath}?note=${encodeURIComponent(id)}`;
}

function explainMissing(link, found) {
  if (found.reason === "ambiguous") return `E: more than one note is called "${link}": use a path, like /Parent/${link}`;
  if (found.reason === "bad") return `E: "${link}" is not a note name`;
  return `E: no note "${link}" (:new ${link.split("/").pop()} makes one)`;
}
