// The note window (/note.html): one note at a time, written here, with its card and sections,
// or a task's notes (?task=ID: tasks/task-notes-session.js).
// Today, People, a hub's dashboard... show in the main window (the palette, Dashboard ↗), and its Live page shows the note as it is typed here (live/live-sender.js).
import { boot } from "./boot.js";
import { startLiveSender } from "./live/live-sender.js";
import { setNotePath } from "./notes/app.js";
import { noteHints } from "./layout/view-keys.js";
import { drawKeyHints } from "./ui/key-hints.js";
import { followKeyHints } from "./ui/key-hints-pref.js";
import { placeNoteWindow, placeOnFirstLoad } from "./windows/note-window.js";
import { announceWindow, watchWindows } from "./windows/note-presence.js";
import { archiveControl } from "./hubs/archive-control.js";

setNotePath("/note.html");
// The key-hint bar shows only when the main window's Settings > Key hints says so; a change
// there reaches this window by its "storage" event.
followKeyHints();

const $ = (selector) => document.querySelector(selector);

const app = boot({
  role: "note",
  kind: "note",
  options: () => ({ buttons: { dashboard: $(".topbar__dashboard") } }),
});
startLiveSender(app);
// Spec 110: the main window finds this one by message (it may not have opened it: the notepad),
// and this one finds the main window the same way (its Dashboard opens no second one).
// Spec 111: its id, so it takes only the opens meant for it (notes/app.js onMessage).
app.windowId = announceWindow("note", app.changes, window);
watchWindows("main", app.changes);

// The key-hint bar: the editor's few keys that matter most, and Tab when the note has its
// sections sheet. No ?: here it is the editor's search backwards.
// A task's notes: only @ and :w.
const drawHints = () => drawKeyHints($(".key-hints"), noteHints({ sheet: !$(".sheet").hidden, task: Boolean(app.taskNotes?.active) }));
app.events.addEventListener("redraw", drawHints);
drawHints();

// Archive / Restore on the bar, for a whole project, area, resource or person: the same code as
// :archive and :restore; the note stays open and the button flips on the redraw after.
const archiveButton = $(".topbar__archive");
const drawArchive = () => {
  const control = app.taskNotes?.active ? null
    : archiveControl(app.tree, app.currentId, { templatesAreaId: app.templatesArea?.id ?? null });
  archiveButton.hidden = !control;
  if (!control) return;
  archiveButton.textContent = control.label;
  archiveButton.title = control.title;
  archiveButton.dataset.restore = String(control.restore);
};
archiveButton.addEventListener("click", () => {
  const work = archiveButton.dataset.restore === "true" ? app.restoreCommand() : app.archiveCommand();
  app.guard(work.finally(() => app.focusNote()));
});
app.events.addEventListener("redraw", drawArchive);
drawArchive();

// Placed again once loaded (the frame can be measured now), and when the main window's
// Settings picks the right third.
if (document.readyState === "complete") placeOnFirstLoad(window);
else window.addEventListener("load", () => placeOnFirstLoad(window), { once: true });
app.changes.listen((message) => {
  if (message.type === "place" && message.to === "note") placeNoteWindow(window, message.mode);
});
