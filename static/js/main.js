// The main window (/): dashboards, Home, People, Meetings, the calendar, the timesheet, plan
// templates, folders, a task's page, a project's History, the Live note, Settings and the
// landing pages (Inbox, Projects, Areas, Resources, Archive, Templates), wide. A note opens in the note window (windows/note-window.js),
// and the Live page here shows it as it is typed there (live/live-page.js). Its sidebar is a
// list of links to its pages (layout/sidebar-links.js); h past a page's left edge goes there.
import { boot } from "./boot.js";
import { installMainKeys } from "./layout/main-keys.js";
import { installFollowMode } from "./ui/follow-overlay.js";
import { openPalette } from "./palette/palette.js";
import { CalendarPage } from "./calendar/calendar-page.js";
import { Changes } from "./connection/changes.js";
import { Dashboard } from "./hubs/dashboard.js";
import { setNotePath } from "./notes/app.js";
import { PlanPage } from "./plan/plan-page.js";
import { TemplatePage } from "./plan/template-page.js";
import { FolderPage } from "./resources/folder-page.js";
import { TaskPage } from "./tasks/task-page.js";
import { HistoryPage } from "./history/history-page.js";
import { LivePage } from "./live/live-page.js";
import { timeApi } from "./timesheet/api.js";
import { TimePage } from "./timesheet/time-page.js";
import { WeekPage } from "./week/week-page.js";
import { OnCallPage } from "./oncall/oncall-page.js";
import { onCallApi } from "./oncall/api.js";
import { planApi } from "./plan/api.js";
import { drawKeyHints } from "./ui/key-hints.js";
import { followKeyHints } from "./ui/key-hints-pref.js";
import { openKeysDialog } from "./ui/keys-dialog.js";
import { shadowedMainActions, viewHints, viewKeyGroups, viewTable } from "./layout/view-keys.js";
import { statusHubOf } from "./status/status-commands.js";
import { MAIN_WINDOW, forgetPlaced } from "./windows/note-window.js";
import { SettingsPage } from "./settings/settings-page.js";
import { aboutApi } from "./settings/about-api.js";
import { calendarApi } from "./calendar/api.js";
import { meetingsApi } from "./meetings/api.js";
import { notesApi } from "./notes/api.js";
import { tasksApi } from "./tasks/api.js";
import { emailsApi } from "./tasks/emails-api.js";
import { SidebarLinks, linkDetails, litLink } from "./layout/sidebar-links.js";
import { LANDING_PAGES } from "./pages/landing-model.js";
import { landingPage } from "./pages/landing-page.js";
import { navCounts } from "./today/today-model.js";
import { SIDEBAR_EVENT } from "./ui/sidebar-ask.js";

// The note window finds this one by name (its Dashboard button).
window.name = MAIN_WINDOW;
// Opened from the note window, this one has a copy of its "placed" mark: the next note
// window would inherit it and skip its first-load place.
forgetPlaced();
setNotePath("/");
// The key-hint bar shows only when Settings > Key hints says so, in both windows at once.
followKeyHints();

const $ = (selector) => document.querySelector(selector);

// The Week page, once made: its tab says which keys the bar shows. The app as boot() holds it
// (the Week's first tab can come up while the app starts, before boot returns).
let weekPage = null;
let appNow = () => null;
const weekTab = () => weekPage?.view ?? "plan";
const hintBar = $(".key-hints");
// S on a dashboard logs status only when the note belongs to a project or an area; a
// project's page has a bar of its own, and a person's dashboard its own keys (Tab, a, r, n, o).
const hintOptions = (app) => {
  const note = app?.tree?.get(app.currentId);
  return { logStatus: Boolean(app?.tree && statusHubOf(app)),
    project: note?.kind === "project" && app.tree.parentId(note.id) === null,
    person: note?.kind === "person",
    // Today's bar follows its cursor: a follow-up row has keys of its own.
    followUp: app?.views?.shown === "home" && app.views.pages.home?.activeItem?.()?.kind === "followup" };
};
// While the sidebar's links have the focus, the bar and the ? list are theirs, not the page's.
const sidebarLinks = $(".navigator__links");
const inSidebar = () => Boolean(sidebarLinks?.contains(document.activeElement));
const keysView = (app) => (inSidebar() ? "sidebar" : app?.views?.shown ?? null);
const drawHints = () => drawKeyHints(hintBar, viewHints(keysView(appNow()), weekTab(), hintOptions(appNow())));

const app = boot({
  role: "main",
  kind: "",
  options: (app) => {
    appNow = app;
    const shown = (key) => () => app()?.views.shown === key;
    const weekRoot = $(".week-view");
    const changes = new Changes();
    const week = new WeekPage({ root: weekRoot, bar: $(".week-bar"), plan: $(".week-plan"), time: $(".week-time"),
      oncall: $(".week-oncall"), foot: $(".week-foot"), api: timeApi, changes, onView: () => drawHints() });
    weekPage = week;
    const calendar = new CalendarPage({
      root: $(".week-plan"),
      bar: $(".cal-bar"),
      side: $(".cal-side"),
      week: $(".cal-week"),
      api: { notes: notesApi, meetings: meetingsApi, tasks: tasksApi, calendar: calendarApi, plan: planApi, time: timeApi },
      changes,
      openNote: (id) => app().guard(app().open(id)),
      openTask: (id) => app().guard(app().showTask(id)),
      isShown: shown("week"),
      onMove: (days) => week.moveWeek(days),
      onDrawn: () => week.drawSummary(),
    });
    // The Plan tab's keys hold on the whole Week page, as its hint bar says: a key typed with the
    // focus on the Week's bar (its tabs, This week, the arrows) or on the page body goes to the
    // calendar too. Keys typed inside .week-plan reach it there, on its own listener; keys typed
    // elsewhere (the navigator tree, its own scope) never do.
    window.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || !shown("week")() || week.view !== "plan") return;
      if (calendar.root.contains(event.target) || !onWeekPage(event.target)) return;
      calendar.onKey(event);
    });
    const time = new TimePage({ root: $(".week-time"), bar: $(".time-bar"), main: $(".time-main"), api: timeApi, changes,
      isShown: shown("week"), onMove: (days) => week.moveWeek(days) });
    const onCall = new OnCallPage({ root: $(".week-oncall"), api: onCallApi, app, changes,
      onMove: (days) => week.moveWeek(days) });
    week.hold(calendar, time, onCall);
    const template = new TemplatePage($(".plan-template-view"), { app, onLeave: () => app().leaveView() });
    const folder = new FolderPage($(".folder-view"), { app, onLeave: () => app().leaveView() });
    const task = new TaskPage($(".task-view"), { app, onLeave: () => app().leaveView(), emailsApi, changes });
    const plan = new PlanPage($(".plan-view"), { app, onLeave: () => app().leaveView() });
    const historyPage = new HistoryPage($(".history-view"), { app, onLeave: () => app().leaveView() });
    // A note newly opened in the note window, any way, brings the Live page up here.
    const live = new LivePage($(".live-view"), { changes, app, viewer: $("pd-image-viewer"), context: $(".live-context"),
      onNewNote: () => app().showView("live", "push"), onClosed: () => app().guard(app().leaveLive()), ready: () => app()?.started ?? null });
    // Escape goes back to the page Settings was opened from (its own history step).
    const settings = new SettingsPage($(".settings-view"), { app, changes, timeApi, aboutApi,
      onLeave: () => app().history.whenSettled(() => (app().history.state?.view ? app().views.leave() : app().leaveView())) });
    // The pages the sidebar's links (and the top bar's Templates) open: ListPages.
    const landing = Object.fromEntries(LANDING_PAGES.map(({ key }) => [key,
      landingPage(key, $(`.landing-view--${key}`), { app, today: () => app()?.today() ?? new Date() })]));
    const sidebar = new SidebarLinks($(".navigator__links"), {
      onOpen: (key) => openLink(app(), key),
      onBack: (to) => backFromSidebar(app(), to),
      onLeave: () => app().navigator.hide(),
    });
    return {
      home: { section: $(".home"), button: null },
      people: { section: $(".people"), button: null },
      meetings: { section: $(".meetings"), button: null },
      // The sidebar's Trash link opens it (layout/sidebar-links.js).
      trash: { section: $(".trash"), button: null },
      sidebar,
      extraPages: {
        week: { section: weekRoot, show: (ctx) => week.redraw(ctx), enter: () => week.show(app().weekView), focus: () => week.focus() },
        template: { section: $(".plan-template-view"), show: (ctx) => template.show(ctx), focus: () => template.focus() },
        folder: { section: $(".folder-view"), show: (ctx) => folder.show(ctx), focus: () => folder.focus() },
        // attach: :attach's file picker (tasks/task-emails.js).
        task: { section: $(".task-view"), show: (ctx) => task.show(ctx), focus: () => task.focus(), attach: () => task.attach() },
        plan: { section: $(".plan-view"), show: (ctx) => plan.show(ctx), focus: () => plan.focus() },
        history: { section: $(".history-view"), show: (ctx) => historyPage.show(ctx), enter: () => historyPage.enter(),
          focus: () => historyPage.focus(), crumbs: (ctx) => historyPage.crumbs(ctx) },
        // state: what the Live page shows, which note commands read (notes/screen-note.js).
        // enter, leave: the sidebar off while Live shows, and back (spec 049).
        live: { section: $(".live-view"), show: () => live.show(), enter: () => live.enter(), leave: () => live.leave(),
          focus: () => live.focus(), get state() { return live.state; } },
        settings: { section: $(".settings-view"), show: (ctx) => settings.show(ctx), enter: () => settings.enter(), focus: () => settings.focus() },
        ...landing,
      },
      // Today and Week are the sidebar's links now, not the top bar's.
      buttons: { palette: $(".topbar__palette") },
      status: $(".status-line"),
      dashboard: new Dashboard({
        head: $(".dash-head"),
        strip: $(".plan-strip"),
        text: { box: $(".dash-text"), label: $(".dash-text__label"), body: $(".dash-text__body"), edit: $(".dash-text__edit"),
          more: $(".dash-text__more") },
      }),
    };
  },
});

// The key-hint bar follows the view shown: every redraw (a page shown, left, the note opened),
// and the Week's tabs.
app.events.addEventListener("redraw", drawHints);
app.events.addEventListener("cursor", drawHints);
// Into and out of the sidebar (h, l, :nav, a click): its keys, then the page's again.
sidebarLinks.addEventListener("focusin", drawHints);
sidebarLinks.addEventListener("focusout", (event) => {
  // Drawn once the focus has landed: during focusout it is on no element yet.
  if (!sidebarLinks.contains(event.relatedTarget)) setTimeout(drawHints, 0);
});
drawHints();

// The top bar's icons at its right end: People, Templates, Settings; each lit on its page.
for (const [selector, view] of [[".topbar__people", "people"], [".topbar__templates", "templates"], [".topbar__gear", "settings"]]) {
  $(selector).addEventListener("click", () => {
    app.navigator.hide({ refocus: false });
    app.showView(view, "push");
  });
}

// The sidebar's links: their counts and the lit one, on every redraw.
function drawLinks() {
  const now = app.today();
  const counts = navCounts({ tree: app.tree, meetings: app.meetings, records: app.records, tasks: app.tasks,
    sessions: app.sessions, timeSettings: app.timeSettings }, now);
  app.sidebar.draw({ lit: litLink({ view: app.views.shown, tree: app.tree, noteId: app.currentId }),
    details: linkDetails({ tree: app.tree, trash: app.trash, ...counts }) });
}
app.events.addEventListener("redraw", drawLinks);
drawLinks();

// h with no column on the left (ui/sidebar-ask.js): the sidebar, on the lit link; under 1400 px
// the drawer opens for it.
window.addEventListener(SIDEBAR_EVENT, () => app.navigator.show());

/** Enter or a click on a sidebar link: its page. */
function openLink(notes, key) {
  notes.navigator.hide({ refocus: false });
  if (key === "today") notes.showView("home", "push");
  else if (key === "week") notes.calendarCommand();
  else notes.showView(key, "push");
}

/** l in the sidebar: back to the page and the row it had (its focus stop keeps the row); a
 * drawer closes again. With nothing to go back to, the page shown takes the focus. */
function backFromSidebar(notes, to) {
  const page = $(".app__note");
  const usable = to instanceof Element && to.isConnected && page.contains(to) && !to.closest("[hidden], .topbar");
  if (!usable) {
    notes.navigator.hide();
    return;
  }
  notes.navigator.hide({ refocus: false });
  to.focus();
}

/** Whether a key's target is on the Week page, or on the page body (the focus nowhere). The
 * navigator and the top bar are other scopes: the Plan tab's keys don't reach past the page. */
function onWeekPage(target) {
  return target === document.body || target === document.documentElement
    || Boolean(target instanceof Node && document.querySelector(".week-view")?.contains(target));
}

/** ? : every key of the view shown, in a list. */
function showKeys() {
  const view = keysView(app);
  return openKeysDialog({ title: `Keys: ${viewTable(view, weekTab(), hintOptions(app)).name}`,
    groups: viewKeyGroups(view, weekTab(), hintOptions(app)) });
}

// f's follow mode (ui/follow-overlay.js) reads keys on the window's capture phase before the
// window's own keys, so while it is on no other key fires: installed first. The app's redraw
// draws its labels again for the page now shown.
const follow = installFollowMode(window, { redraws: app.events });

// Keys of the whole main window (layout/main-keys.js): the palette, Today, the Week, the plan,
// a project's History, the Live note, Settings, follow mode, H and L (back and forward a page),
// the ? list.
// The Week Plan's own gt (the tray) is read first while that tab is shown and the focus is on
// the Week page: the calendar takes the keys typed outside .week-plan too (above). With the focus
// in the navigator, gt is Today again.
const shadowed = (event) => {
  const view = app.views?.shown ?? null;
  if (view !== "week" || weekTab() !== "plan" || !onWeekPage(event?.target)) return [];
  return shadowedMainActions(view, weekTab());
};

installMainKeys(window, {
  // Typed, : starts a command, as in the editor; the bar's field opens it empty.
  palette: () => app.guard(openPalette(app, ":")),
  today: () => app.showView("home", "push"),
  week: () => app.calendarCommand(),
  plan: () => app.guard(app.planKey()),
  history: () => app.guard(app.historyKey()),
  live: () => app.showView("live", "push"),
  settings: () => app.showView("settings", "push"),
  follow: () => follow.start(),
  // Each after the page the one before went to is drawn, so H H H walks back page by page.
  back: () => app.history.whenSettled(() => app.history.goBack() || app.say("E: no earlier page", { error: true })),
  forward: () => app.history.whenSettled(() => app.history.goForward() || app.say("E: no later page", { error: true })),
  keys: () => app.guard(showKeys()),
}, { shadowed });
