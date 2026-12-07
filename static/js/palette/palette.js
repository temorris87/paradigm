// The palette (Tyson's "go to or run", 2026-11-22): one text box over Recent and Pages, notes
// as you type, and every command after ":" with its key (palette-model.js reads them from
// the command and key tables). It replaces the Go to picker. Enter opens or runs; Shift-Enter
// opens a note in the note window; Tab completes a command's name. Its keys are the
// "palette" scope of ui/ui-keys.js. A task (spec 104): Enter in the main window opens its
// page; Shift-Enter there, and Enter in the note window, its notes in the note window.
// Spec 103: the words inside notes and tasks too, as a Text group after Notes and Tasks. The
// title groups draw on every key; the Text group comes from /api/search once typing stops for
// SEARCH_DELAY ms, an older query's reply dropped. Enter on a Text row opens at its line.
//
//   openPalette(app, query = "")      app: the NotesApp; resolves when it closes
import { goToItems, whereText } from "../notes/note-actions.js";
import { hubOf } from "../notes/hub-groups.js";
import { editTaskNotes } from "../tasks/task-commands.js";
import { dayText } from "../ui/dates.js";
import { NOTE_COMMANDS, runNoteCommand } from "../notes/commands.js";
import { screenNoteId } from "../notes/screen-note.js";
import { taskItems } from "../notes/task-items.js";
import { HUB_KEYS } from "../hubs/hub-keys.js";
import { MAIN_KEYS } from "../layout/main-keys.js";
import { TODAY_KEYS } from "../today/today-keys.js";
import { element, openModal, restoreFocus, uniqueId } from "../ui/dom.js";
import { uiAction, uiHints } from "../ui/ui-keys.js";
import { commandContext, commandKeys, findCommand, keepsText, parseCommand, paletteGroups, searchable,
  textItems } from "./palette-model.js";
import { recentIds } from "./recent.js";
import { snippetParts } from "./search-snippet.js";

const KEYS = commandKeys([MAIN_KEYS, HUB_KEYS, TODAY_KEYS]);
export const SEARCH_DELAY = 120;

export function openPalette(app, query = "") {
  return new Promise((resolve) => {
    const before = document.activeElement;
    const dialog = element("dialog", "dialog picker palette");
    dialog.setAttribute("aria-label", "Go to or run");
    const row = element("div", "palette__input");
    row.append(element("span", "palette__prompt", "›"));
    const box = element("input", "palette__box");
    Object.assign(box, { type: "text", autocomplete: "off", value: query, spellcheck: false,
      placeholder: "Go to a note, page or command — start with : for commands" });
    box.setAttribute("role", "combobox");
    box.setAttribute("aria-expanded", "true");
    box.setAttribute("aria-label", "Go to or run");
    const context = element("span", "palette__context");
    row.append(box, context);
    const list = element("div", "picker__list palette__list");
    list.id = uniqueId("palette-list");
    list.setAttribute("role", "listbox");
    box.setAttribute("aria-controls", list.id);
    const foot = element("p", "palette__keys");
    dialog.append(row, list, foot);
    document.body.append(dialog);

    const notes = goToItems(app.tree, app.meetings);
    const tasks = taskItems(app.tree, app.tasks, app.today?.() ?? new Date());
    const byId = new Map(notes.map((item) => [item.id, item]));
    // A meeting of a series stands for it in the list; opened, it is recent in its own right.
    const recent = recentIds().filter((id) => app.tree.has(id) && id !== app.currentId)
      .map((id) => byId.get(id) ?? { id, title: app.tree.get(id).title, detail: whereText(app.tree, id) });
    let items = [];
    let active = 0;
    // The Text group shown (textItems' rows and more) and the query it was fetched for.
    let found = null;
    let foundFor = null;
    let asked = 0;
    let timer = null;
    // keep: the row the cursor is on stays chosen (the Text group came in above Pages).
    const draw = ({ keep = false } = {}) => {
      const was = keep ? items[active]?.key : undefined;
      const text = found && keepsText(foundFor, box.value) ? found : null;
      const groups = paletteGroups({ query: box.value, recent, notes, tasks, commands: NOTE_COMMANDS, keys: KEYS,
        window: app.role, text });
      items = groups.flatMap((group) => group.items);
      const kept = was === undefined ? -1 : items.findIndex((item) => item.key === was);
      if (kept >= 0) active = kept;
      active = Math.min(active, Math.max(0, items.length - 1));
      // The note a command acts on: on a page with none (Today), no label.
      const id = screenNoteId(app);
      context.textContent = commandContext(box.value, id === null ? null : app.tree.get(id));
      let index = 0;
      list.replaceChildren(...(groups.length ? groups.flatMap((group) => [element("p", "palette__group", group.label),
        ...group.items.map((item) => option(item, index++)),
        // Not a row: the arrows pass it by.
        ...(group.more ? [element("p", "palette__more", `and ${group.more} more`)] : [])])
        : [element("p", "picker__empty", "Nothing matches")]));
      mark();
    };
    const option = (item, index) => {
      const node = element("div", `picker__row palette__row palette__row--${item.kind}`);
      if (item.archived) node.classList.add("palette__row--archived");
      node.id = `${list.id}-${index}`;
      node.dataset.index = String(index);
      node.setAttribute("role", "option");
      node.append(element("span", "picker__title", item.title));
      if (item.detail) node.append(element("span", "picker__detail", item.detail));
      if (item.hint) node.append(element("kbd", "palette__hint", item.hint));
      if (item.kind === "text") node.append(snippet(item));
      return node;
    };
    const snippet = (item) => {
      const line = element("span", "palette__snippet");
      line.append(...snippetParts(item.text, item.marks).map((part) => (part.marked ? element("mark", "", part.text) : part.text)));
      return line;
    };
    // The keys at the foot: on a Text row, Enter opens at the line.
    const drawFoot = (item) => {
      foot.replaceChildren();
      for (const [key, words] of uiHints("palette")) {
        foot.append(element("kbd", "key", key), ` ${key === "Enter" && item?.kind === "text" ? "open at the line" : words}   `);
      }
    };
    // Where a hit lives, as the Notes rows say it; a note or task gone here is left out.
    const describe = (hit) => {
      if (hit.kind === "task") {
        const task = app.tasks?.get(hit.id);
        if (!task) return null;
        const home = hubOf(app.tree, task.note_id) ?? app.tree.get(task.note_id);
        return { title: task.title, detail: home ? `Task · ${home.title}` : "Task" };
      }
      const note = app.tree.get(hit.id);
      if (!note) return null;
      const meeting = hit.field === "agenda" ? app.meetings?.get(hit.id) : null;
      if (hit.field === "agenda") {
        return { title: note.title, detail: ["Meeting", meeting?.day ? dayText(meeting.day, { today: app.today?.() ?? null }) : "", "agenda"].filter(Boolean).join(" · ") };
      }
      return { title: note.title, detail: whereText(app.tree, hit.id) };
    };
    const search = () => {
      const query = box.value.trim();
      const ask = ++asked;
      Promise.resolve().then(() => app.api.search(query)).then((answer) => {
        if (done || ask !== asked || query !== box.value.trim()) return;
        found = { items: textItems(answer.hits ?? [], describe), more: answer.more ?? 0 };
        foundFor = query;
        draw({ keep: true });
      }, (error) => {
        if (done || ask !== asked || query !== box.value.trim()) return;
        found = null;
        foundFor = null;
        draw({ keep: true });
        app.say(`E: search failed: ${error?.message ?? error}`, { error: true });
      });
    };
    const searchSoon = () => {
      clearTimeout(timer);
      asked += 1;
      if (searchable(box.value)) timer = setTimeout(search, SEARCH_DELAY);
    };
    const mark = () => {
      drawFoot(items[active]);
      const options = list.querySelectorAll("[role=option]");
      options.forEach((node, index) => node.setAttribute("aria-selected", String(index === active)));
      const chosen = options[active];
      if (chosen) {
        box.setAttribute("aria-activedescendant", chosen.id);
        // The last row of a group with "and n more" under it brings that line into view too.
        const more = chosen.nextElementSibling?.classList.contains("palette__more") ? chosen.nextElementSibling : null;
        chosen.scrollIntoView?.({ block: "nearest" });
        more?.scrollIntoView?.({ block: "nearest" });
      } else {
        box.removeAttribute("aria-activedescendant");
      }
    };
    let done = false;
    const finish = (then = null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      dialog.close();
      dialog.remove();
      // Opened from the top bar (a click on the magnifying glass), the focus goes back to the
      // page or the note, not to the button: the click moved it there, and the page's keys
      // (j, i, :) don't reach past the bar. Opened by a key, it goes back where it was.
      const fromBar = Boolean(before?.closest?.(".topbar"));
      restoreFocus(fromBar ? null : before, () => app.focusNote());
      resolve();
      if (then) app.guard(Promise.resolve().then(then));
    };
    const take = (index, inNote = false) => {
      const item = items[index];
      if (!item) return undefined;
      if (item.kind === "text") return finish(() => openHit(item, inNote));
      if (item.kind === "note") {
        if (inNote && app.role === "main") return finish(() => app.openInNoteWindow(item.id));
        // finish() put the focus back on what opened the palette (Go to…): a note opened in this
        // window takes it, as one opened any other way does. One sent to the note window doesn't.
        return finish(async () => {
          const opened = await app.open(item.id);
          if (opened && (app.role === "note" || app.isDashboard(item.id))) app.focusNote();
        });
      }
      if (item.kind === "task") {
        if (app.role !== "main") return finish(() => app.openTask(item.id));
        return finish(() => (inNote ? editTaskNotes(app, item.id) : app.showTask(item.id)));
      }
      return finish(() => runNoteCommand(app, { name: item.command, arg: item.arg ?? "", bang: item.bang ?? false }));
    };
    // Spec 103: a note's line opens in the note window, the main window staying where it is,
    // as a backlink's does; a task's notes open on its page here, in the note window with Shift.
    const openHit = async (item, inNote) => {
      if (item.hitKind === "task") {
        if (app.role !== "main") return app.openTask(item.id);
        return inNote ? editTaskNotes(app, item.id) : app.showTask(item.id);
      }
      if (app.role === "main") return app.openInNoteWindow(item.id, item.at, { live: false });
      return app.openFromHub(item.id, item.at);
    };
    box.addEventListener("input", () => {
      active = 0;
      draw();
      searchSoon();
    });
    box.addEventListener("keydown", (event) => {
      const action = uiAction(event, "palette");
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      if (action === "next") active = Math.min(active + 1, items.length - 1);
      if (action === "previous") active = Math.max(active - 1, 0);
      if (action === "choose") return take(active);
      if (action === "chooseInNote") return take(active, true);
      if (action === "close") return finish();
      if (action === "complete") complete();
      return mark();
    });
    // Tab: the chosen command's full name, ready for its arguments.
    const complete = () => {
      const item = items[active];
      const typed = parseCommand(box.value);
      const command = item?.kind === "command" ? NOTE_COMMANDS.find((each) => each.name === item.command)
        : findCommand(NOTE_COMMANDS, typed.name);
      if (!command) return;
      box.value = `:${command.name}${typed.bang ? "!" : ""} ${typed.arg}`.replace(/\s+$/, " ");
      draw();
      searchSoon();
    };
    list.addEventListener("click", (event) => {
      const node = event.target.closest?.("[role=option]");
      if (node) take(Number(node.dataset.index), event.shiftKey);
    });
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish();
    });
    draw();
    searchSoon();
    openModal(dialog, box);
    box.setSelectionRange?.(box.value.length, box.value.length);
  });
}
