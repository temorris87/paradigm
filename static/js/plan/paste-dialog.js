// Paste Stories on a project's Gantt (spec 082; Figma 84:2833, 84:2860, 84:2874): a text box
// for a list of stories, the AI Prompt that writes such a list, and on a plan that has stories
// already a Preview before anything changes. Only the server parses: 400 ms after typing stops
// the dialog asks a dry run (POST /api/plan/story/paste) and draws its counts and problems; the
// Preview is a dry run too, and Apply (or Add n Stories on a plan with no stories) the real one.
// The words are paste-model.js's. Takes the NotesApp (static/js/notes/app.js).
//
//   pasteStoriesDialog(app, project, { phaseId })   new stories go into phaseId, else the
//                                                   first phase; throws with no phase
//
// Escape or Cancel closes it with nothing changed; Ctrl-Enter submits (the box takes Enter), but
// the Preview ignores it for PREVIEW_SETTLE_MS after opening and on key repeat. The
// AI Prompt and the Preview stand in for the Paste dialog while open; Close, Cancel or Escape
// there go back to it with its text.
import { chip } from "../ui/chip.js";
import { element, openModal, restoreFocus, uniqueId } from "../ui/dom.js";
import { uiAction } from "../ui/ui-keys.js";
import { localDay } from "../meetings/meeting-days.js";
import { phasesOf } from "./plan-model.js";
import { NO_PHASE } from "./story-dialog.js";
import { whoChoices, whoSuggestions } from "./plan-tasks-model.js";
import { addedText, aiPrompt, appliedText, endText, leftOutLines, pasteCounts, pasteIntro, previewSections, problemLines,
  promptNumber, submitText } from "./paste-model.js";

export const DRY_RUN_MS = 400;
export const COPIED = "AI prompt copied";
export const COPY_REFUSED = "Couldn't copy: select the text and copy it";
// The Preview opens on the Paste dialog's Ctrl-Enter with Apply focused: a double tap or key
// repeat would land on it and apply what was never seen, so its Ctrl-Enter waits this long.
export const PREVIEW_SETTLE_MS = 400;

export async function pasteStoriesDialog(app, project, { phaseId = null, delay = DRY_RUN_MS, settle = PREVIEW_SETTLE_MS,
  clipboard = globalThis.navigator?.clipboard } = {}) {
  const phases = phasesOf(app.tree, app.plan, project.id);
  if (!phases.length) throw new Error(NO_PHASE);
  const phase = phases.find(({ note }) => note.id === phaseId)?.note ?? phases[0].note;
  const stories = app.plan.storiesOf(project.id);
  const hasStories = stories.length > 0;
  const steps = app.plan.stepsOf(project.id);
  const who = whoSuggestions(whoChoices(app.tree, app.people, project, app.plan));
  const today = localDay(app.today?.() ?? new Date());
  const ask = (text, removeMissing = false, dryRun = true) => app.planApi.pasteStories(project.id, phase.id, text, { removeMissing, dryRun });
  const changed = async (said) => {
    app.changes.send({ type: "changed", what: ["plan", "tasks"] });
    await app.refreshTree();
    app.say(said);
  };

  return new Promise((resolve) => {
    const before = document.activeElement;
    const dialog = element("dialog", "dialog paste-dialog");
    const heading = element("h2", "dialog__title", `Paste Stories into ${project.title}`);
    heading.id = uniqueId("paste-title");
    dialog.setAttribute("aria-labelledby", heading.id);
    const promptButton = button("Copy AI Prompt…", "paste-dialog__prompt");
    promptButton.title = "A prompt for an AI chat that writes the list in this format";
    const head = element("div", "paste-dialog__head");
    head.append(heading, promptButton);
    const intro = element("div", "paste-dialog__intro");
    for (const line of pasteIntro(steps, who, phase.title)) intro.append(element("p", "dialog__text paste-dialog__line", line));
    const area = element("textarea", "dialog__input paste-dialog__text");
    area.rows = 18;
    area.spellcheck = false;
    area.setAttribute("aria-label", "Stories");
    area.placeholder = "## US1 · Title";
    const status = element("div", "paste-dialog__status");
    status.setAttribute("aria-live", "polite");
    const error = errorLine();
    const cancel = button("Cancel");
    const ok = button("", "dialog__button--ok");
    const buttons = element("div", "dialog__buttons");
    buttons.append(cancel, ok);
    dialog.append(head, intro, area, status, error, buttons);
    document.body.append(dialog);

    // The answer drawn and the text it is for; only the latest question's answer is drawn.
    let answer = null;
    let answered = "";
    let failure = "";
    // A refused dry run's problems: why no block survived.
    let leftOut = [];
    let asked = 0;
    let timer = null;
    let busy = false;
    let done = false;

    const draw = () => {
      const chips = pasteCounts(answer).map(({ text, tone }) => chip(text, tone));
      const row = element("div", "paste-dialog__chips");
      row.append(...chips);
      status.replaceChildren(...(chips.length ? [row] : []), ...problemsList(problemLines(answer)),
        ...(failure ? [element("p", "paste-dialog__problem", failure)] : []), ...problemsList(leftOutLines(leftOut)));
      const submit = submitText(answer, hasStories);
      ok.textContent = submit.text;
      ok.disabled = submit.disabled || busy;
    };

    /** A dry run of the box's text; drawn unless a later one was asked meanwhile. */
    const dryRun = async () => {
      clearTimeout(timer);
      timer = null;
      asked += 1;
      const mine = asked;
      const text = area.value;
      if (!text.trim()) {
        [answer, answered, failure, leftOut] = [null, text, "", []];
        draw();
        return;
      }
      try {
        const reply = await ask(text);
        if (mine !== asked || done) return;
        // A refused dry run answers 200 with error (spec 082): drawn as the 400 would be.
        [answer, failure, leftOut] = reply?.error ? [null, reply.error, reply.problems ?? []] : [reply, "", []];
      } catch (failed) {
        if (mine !== asked || done) return;
        [answer, failure, leftOut] = [null, failed?.message ?? String(failed), failed?.payload?.problems ?? []];
      }
      answered = text;
      draw();
    };

    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      dialog.close();
      dialog.remove();
      restoreFocus(before, () => app.focusNote());
      resolve(result);
    };

    const back = () => {
      if (done) return;
      openModal(dialog, area);
    };

    // busy from the first await: two quick submits would otherwise open two Previews.
    const submit = async () => {
      if (busy || done) return;
      busy = true;
      try {
        if (timer !== null || answered !== area.value) await dryRun();
        if (!answer?.stories || done) return;
        error.hidden = true;
        if (hasStories) {
          dialog.close();
          openPreview({ project, answer, text: area.value, ask, today, changed, back, finish, settle });
          return;
        }
        draw();
        const result = await ask(area.value, false, false);
        await changed(addedText(result, phase.title));
        finish(true);
      } catch (failed) {
        showError(error, failed);
        area.focus();
      } finally {
        busy = false;
        if (!done) draw();
      }
    };

    area.addEventListener("input", () => {
      error.hidden = true;
      clearTimeout(timer);
      timer = setTimeout(() => app.guard(dryRun()), delay);
    });
    ok.addEventListener("click", () => app.guard(submit()));
    cancel.addEventListener("click", () => finish(null));
    promptButton.addEventListener("click", () => {
      dialog.close();
      openPrompt({ project, text: aiPrompt(project, steps, who,
        promptNumber(app.plan.nextCodeOf?.(project.id), stories.map((story) => story.code))), clipboard, app, back });
    });
    closeKeys(dialog, () => finish(null), () => app.guard(submit()));
    draw();
    openModal(dialog, area);
  });
}

/** The AI Prompt (84:2860): the prompt to copy, read-only; Close or Escape go back. */
function openPrompt({ project, text, clipboard, app, back }) {
  const dialog = element("dialog", "dialog paste-dialog paste-prompt");
  const heading = element("h2", "dialog__title", `AI Prompt for ${project.title}`);
  heading.id = uniqueId("prompt-title");
  dialog.setAttribute("aria-labelledby", heading.id);
  const line = element("p", "dialog__text paste-dialog__line",
    "Paste this into an AI chat, describe the build at the end, then paste its answer into Paste Stories.");
  const box = element("textarea", "dialog__input paste-dialog__text");
  box.rows = 18;
  box.readOnly = true;
  box.spellcheck = false;
  box.value = text;
  box.setAttribute("aria-label", "AI prompt");
  const error = errorLine();
  const close = button("Close");
  const copy = button("Copy Prompt", "dialog__button--ok");
  const buttons = element("div", "dialog__buttons");
  buttons.append(close, copy);
  dialog.append(heading, line, box, error, buttons);
  document.body.append(dialog);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    dialog.close();
    dialog.remove();
    back();
  };
  copy.addEventListener("click", async () => {
    try {
      await clipboard.writeText(text);
      error.hidden = true;
      app.say(COPIED);
    } catch {
      showError(error, COPY_REFUSED);
      box.focus();
      box.select();
    }
  });
  close.addEventListener("click", finish);
  closeKeys(dialog, finish, null);
  openModal(dialog, copy);
  // A value set in code leaves the caret at its end, which scrolls the first line out of sight.
  box.setSelectionRange(0, 0);
  box.scrollTop = 0;
}

/** The Preview (84:2874): what Apply would do, from a dry run; the remove box asks another. */
function openPreview({ project, answer: first, text, ask, today, changed, back, finish: done, settle }) {
  const dialog = element("dialog", "dialog paste-dialog paste-preview");
  const heading = element("h2", "dialog__title", `Paste into ${project.title} · Preview`);
  heading.id = uniqueId("preview-title");
  dialog.setAttribute("aria-labelledby", heading.id);
  const body = element("div", "paste-preview__body");
  const remove = element("input", "dialog__check-box");
  remove.type = "checkbox";
  const removeText = element("span", "dialog__check-text");
  const removeRow = element("label", "dialog__check paste-preview__remove");
  removeRow.append(remove, removeText);
  const error = errorLine();
  const cancel = button("Cancel");
  const apply = button("Apply", "dialog__button--ok");
  const buttons = element("div", "dialog__buttons");
  buttons.append(cancel, apply);
  dialog.append(heading, body, error, buttons);
  document.body.append(dialog);

  let answer = first;
  let busy = false;
  let closed = false;
  let asked = 0;
  const draw = () => {
    const view = previewSections(answer, { removeMissing: remove.checked });
    const chips = element("div", "paste-dialog__chips");
    chips.append(...view.chips.map(({ text: words, tone }) => chip(words, tone)));
    removeText.textContent = view.removeLabel;
    const end = endText(answer, today);
    // Rebuilding the body moves the remove box's row, and a moved element loses the focus.
    const hadFocus = document.activeElement === remove;
    body.replaceChildren(
      ...(view.chips.length ? [chips] : []),
      ...section("New", view.added),
      ...section("Changed", view.changed),
      ...section(view.missingHeading, view.missing, view.missing.length ? [removeRow] : []),
      ...(view.nothing ? [element("p", "dialog__text", view.nothing)] : []),
      ...(end ? [element("p", `paste-preview__end paste-preview__end--${end.tone}`, end.text)] : []),
      ...problemsList(problemLines(answer)),
    );
    if (hadFocus && remove.isConnected) remove.focus();
    apply.disabled = busy || Boolean(view.nothing);
  };
  const close = (result) => {
    if (closed) return;
    closed = true;
    dialog.close();
    dialog.remove();
    if (result) done(result);
    else back();
  };
  remove.addEventListener("change", async () => {
    asked += 1;
    const mine = asked;
    busy = true;
    draw();
    try {
      const reply = await ask(text, remove.checked);
      if (mine !== asked || closed) return;
      // A refusal (the stories went meanwhile) keeps the last answer and says why.
      if (reply?.error) showError(error, reply.error);
      else [answer, error.hidden] = [reply, true];
    } catch (failed) {
      if (mine !== asked || closed) return;
      showError(error, failed);
    }
    busy = false;
    draw();
  });
  const run = async () => {
    if (busy || apply.disabled || closed) return;
    busy = true;
    draw();
    try {
      const result = await ask(text, remove.checked, false);
      await changed(appliedText(result, remove.checked));
      close(true);
    } catch (failed) {
      busy = false;
      draw();
      showError(error, failed);
      cancel.focus();
    }
  };
  apply.addEventListener("click", run);
  cancel.addEventListener("click", () => close(null));
  const opened = performance.now();
  const keyRun = (event) => {
    if (event.repeat || performance.now() - opened < settle) return;
    run();
  };
  closeKeys(dialog, () => close(null), keyRun);
  draw();
  openModal(dialog, apply.disabled ? cancel : apply);
}

/** A list's heading and its lines ("US2 Choose items · Build 4 d → 5 d"); nothing when empty. */
function section(title, lines, more = []) {
  if (!lines.length) return [];
  const list = element("ul", "paste-preview__list");
  for (const { head, detail } of lines) {
    const item = element("li", "paste-preview__item");
    item.append(element("span", "paste-preview__head", head));
    if (detail) item.append(" · ", element("span", "paste-preview__detail", detail));
    list.append(item);
  }
  return [element("h3", "paste-preview__heading", title), list, ...more];
}

function problemsList(lines) {
  if (!lines.length) return [];
  const list = element("ul", "paste-dialog__problems");
  for (const line of lines) list.append(element("li", "paste-dialog__problem", line));
  return [list];
}

/** Escape (and the native cancel) closes; Ctrl-Enter submits (given the event) when submit is given. */
function closeKeys(dialog, close, submit) {
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("keydown", (event) => {
    const action = uiAction(event, "dialog");
    if (action === "submit" && submit) {
      // Consumed even when submit ignores it, so a focused button doesn't click on its own.
      event.preventDefault();
      submit(event);
      return;
    }
    if (action !== "close") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  });
}

function button(text, extra = "") {
  const node = element("button", `dialog__button${extra ? ` ${extra}` : ""}`, text);
  node.type = "button";
  return node;
}

function errorLine() {
  const node = element("p", "dialog__error");
  node.setAttribute("role", "alert");
  node.hidden = true;
  return node;
}

function showError(node, failure) {
  node.textContent = typeof failure === "string" ? failure : failure?.message ?? String(failure);
  node.hidden = false;
}
