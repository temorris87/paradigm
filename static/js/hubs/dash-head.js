// The head of a dashboard (the main window). A project (Figma's): its name; under it, on a line
// of its own, "Outcome: <its text's first line>" (spec 075; "Outcome: none yet" while empty; a
// click edits it, as e does), after an On Hold chip while it is on hold; the buttons Open in
// Note Window ↗, History and ··· (the note menu); then the facts row: Due, Area, Time Code ("—"
// when empty; each opens what changes it). Its people are in the People section of the right
// column, not here. An area: its name and its Purpose on one line. A person: their initials in
// a circle, name, "Role · Org" and email (a link); on the right NEXT 1:1 (still to come:
// people/one-on-one.js), "Before that: ..." when another meeting with them comes first, their
// next on-call week (oncall/) and Start 1:1 Notes. The Templates area (ctx.templatesAreaId;
// Figma 66:1952): its name, "Area · every text template lives here" and + Text Template. The
// card under it (hub-line.js) holds the rest.
// A project's, an area's and a person's head end in Archive (Restore once archived; spec 070,
// archive-control.js), just before ··· on a project's; the Templates area's has none.
//
//   const head = new DashHead(headerElement, { onEdit(note), onOneOnOne(person), onHistory(project),
//     onMenu(button), onNewText(), onArchive(note, restore), onOutcome(note) (a click on the
//     Outcome line; onEdit by default), controls: () => hub-line-controls });
//   head.show(ctx, note, body)     note: a project, an area or a person, else the head hides
import { localDay } from "../meetings/meeting-days.js";
import { fieldsFor } from "./fields.js";
import { beforeThat, nextOneOnOne, soonDay } from "../people/one-on-one.js";
import { shortTitle } from "../meetings/meetings-model.js";
import { avatar } from "../ui/avatar.js";
import { nextOnCall, nextOnCallText } from "../oncall/oncall-model.js";
import { dayText, timeSpan } from "../ui/dates.js";
import { chip } from "../ui/chip.js";
import { NO_CONTROLS } from "./hub-line-controls.js";
import { archiveControl } from "./archive-control.js";
import { areaOf } from "./hub-areas.js";
import { ON_HOLD, dueFact, outcomeLine, outcomeText } from "./project-facts.js";

export { outcomeLine };

export class DashHead {
  constructor(root, { onEdit, onOneOnOne = () => {}, onHistory = () => {}, onMenu = () => {}, onNewText = () => {},
    onArchive = () => {}, onOutcome = onEdit, controls = () => NO_CONTROLS }) {
    this.root = root;
    this.handlers = { onEdit, onOneOnOne, onHistory, onMenu, onNewText, onArchive, onOutcome };
    this.controls = controls;
    this.note = null;
  }

  show(ctx, note, body) {
    if (note?.kind === "person") {
      this.showPerson(ctx, note);
      return;
    }
    const shown = Boolean(note) && (note.kind === "project" || note.kind === "area") && ctx.tree.parentId(note.id) === null;
    this.root.hidden = !shown;
    this.root.classList.toggle("dash-head--project", shown && note.kind === "project");
    this.note = shown ? note : null;
    if (!shown) return;
    if (note.kind === "project") {
      this.showProject(ctx, note, body);
      return;
    }
    if (note.id === ctx.templatesAreaId) {
      this.showTemplates(note);
      return;
    }
    // An area: its name and its Purpose's first sentence.
    const main = element("div", "dash-head__main");
    main.append(element("h1", "dash-head__title", note.title));
    const meta = element("div", "dash-head__meta");
    const line = outcomeLine(body);
    if (line) meta.append(element("span", "dash-head__outcome", `${fieldsFor(note).main.label}: ${line}`));
    main.append(meta);
    const actions = element("div", "dash-head__actions");
    actions.append(...this.archiveButton(ctx, note));
    this.root.replaceChildren(main, actions);
  }
}

/** The Templates area: what it holds, and the way to make a text template. */
DashHead.prototype.showTemplates = function showTemplates(area) {
  const main = element("div", "dash-head__main");
  main.append(element("h1", "dash-head__title", area.title));
  const meta = element("div", "dash-head__meta");
  meta.append(element("span", "dash-head__outcome", "Area · every text template lives here"));
  main.append(meta);
  const actions = element("div", "dash-head__actions");
  const text = button("+ Text Template", "Text to put into other notes: opens in the note window",
    () => this.handlers.onNewText());
  text.classList.add("dash-head__button--primary");
  actions.append(text);
  this.root.replaceChildren(main, actions);
};

DashHead.prototype.showPerson = function showPerson(ctx, person) {
  this.root.hidden = false;
  this.root.classList.remove("dash-head--project");
  this.note = person;
  const now = ctx.today ?? new Date();
  const today = localDay(now);
  const details = ctx.people?.get(person.id) ?? {};
  const main = element("div", "dash-head__main dash-head__main--person");
  const who = element("div", "dash-head__who");
  who.append(element("h1", "dash-head__title dash-head__title--person", person.title));
  const meta = element("div", "dash-head__meta");
  const parts = [details.job, details.org].filter(Boolean);
  if (parts.length) meta.append(element("span", "", parts.join(" · ")));
  if (details.email) {
    const email = element("a", "dash-head__email", details.email);
    email.href = `mailto:${details.email}`;
    meta.append(email);
  }
  who.append(meta);
  main.append(avatar(person.title, "dash-head__avatar"), who);
  const actions = element("div", "dash-head__actions dash-head__actions--person");
  const meets = ctx.meetings ? personMeetings(ctx, person, now) : { next: null, before: null };
  const when = element("div", "dash-head__next");
  when.append(element("span", "dash-head__next-label", "Next 1:1"),
    element("span", "dash-head__next-when", meets.next ? meetingWhen(meets.next.meeting, today) : "None planned"));
  if (meets.before) {
    const { note, meeting } = meets.before;
    when.append(element("span", "dash-head__before",
      `Before that: ${shortTitle(note, meeting)}, ${soonDay(meeting.day, today)}${meeting.time ? ` ${meeting.time}` : ""}`));
  }
  actions.append(when);
  const onCall = ctx.onCall ? nextOnCall(ctx.onCall, ctx.tree, person.id, today) : null;
  if (onCall) {
    const line = element("div", `dash-head__oncall${onCall.thisWeek ? " dash-head__oncall--now" : ""}`, nextOnCallText(onCall, today));
    line.title = "From the on-call rota (Week › On call)";
    actions.append(line);
  }
  const start = button("Start 1:1 Notes", "The next 1:1 with them, its agenda filled from To raise (n)", () => this.handlers.onOneOnOne(person));
  start.classList.add("dash-head__button--primary");
  actions.append(start, ...this.archiveButton(ctx, person));
  this.root.replaceChildren(main, actions);
};

DashHead.prototype.showProject = function showProject(ctx, project, body) {
  const today = localDay(ctx.today ?? new Date());
  const main = element("div", "dash-head__main");
  main.append(element("h1", "dash-head__title", project.title));
  // The Outcome has a line of its own under the name (Figma 88:3320), after On Hold while it is.
  const own = element("div", "dash-head__meta dash-head__outcome-row");
  if (project.status === "on_hold") own.append(chip(ON_HOLD.label, ON_HOLD.tone, { dot: true }));
  own.append(this.outcome(project, body));
  main.append(own);
  const actions = element("div", "dash-head__actions");
  const menu = button("···", "What you can do with this project", (event) => this.handlers.onMenu(event.currentTarget));
  menu.setAttribute("aria-haspopup", "menu");
  menu.setAttribute("aria-label", "Project actions");
  actions.append(button("Open in Note Window ↗", "Write its text in the note window", () => this.handlers.onEdit(project)),
    button("History", "Done tasks, earlier meetings, every decision and answer, by week (g h)", () => this.handlers.onHistory(project)),
    ...this.archiveButton(ctx, project), menu);
  this.root.replaceChildren(main, actions, this.facts(ctx, project, today));
};

/** "Outcome: <the text's first line>": one quiet line, cut with an ellipsis, the whole line in
 * its tooltip; a click edits it as e does (the note window writes the text). */
DashHead.prototype.outcome = function outcome(note, body) {
  const text = outcomeText(body);
  const node = element("button", `dash-head__outcome dash-head__outcome--line${text ? "" : " dash-head__outcome--empty"}`);
  node.type = "button";
  node.title = text || "What done looks like: a click (or e) writes it in the note window";
  node.append(element("span", "dash-head__outcome-label", "Outcome:"), ` ${text || "none yet"}`);
  node.addEventListener("click", () => this.handlers.onOutcome(note));
  return node;
};

/** Archive, or Restore on an archived note: none where it can't be (archive-control.js). */
DashHead.prototype.archiveButton = function archiveButton(ctx, note) {
  const control = archiveControl(ctx.tree, note.id, { templatesAreaId: ctx.templatesAreaId ?? null });
  if (!control) return [];
  const node = button(control.label, control.title, () => this.handlers.onArchive(note, control.restore));
  node.classList.add("dash-head__archive");
  return [node];
};

/** DUE, AREA, TIME CODE: small caps over each value ("—" when empty). */
DashHead.prototype.facts = function facts(ctx, project, today) {
  const controls = this.controls();
  const row = element("dl", "dash-facts");
  const fact = (label, value, title, run) => {
    const box = element("div", "dash-facts__fact");
    const body = element("dd", "dash-facts__value");
    if (run) body.append(factButton(value || "—", title, run));
    else body.textContent = value || "—";
    box.append(element("dt", "dash-facts__label", label), body);
    row.append(box);
  };
  fact("Due", dueFact(project, today), "Change the due date", () => controls.due(project));
  const area = areaOf(ctx.tree, project.id);
  fact("Area", area?.title ?? "", "Put this project in an area", () => controls.area(project));
  const code = project.time_code || (area?.time_code ? `${area.time_code} (from area)` : "");
  fact("Time Code", code, "The timesheet code its time is booked to", () => controls.timeCode(project));
  return row;
};

function factButton(text, title, run) {
  const node = element("button", "dash-facts__button", text);
  node.type = "button";
  node.title = title;
  node.addEventListener("click", run);
  return node;
}

/** The next 1:1 still to come, and another meeting with them that comes first. */
function personMeetings(ctx, person, now) {
  return { next: nextOneOnOne(ctx.tree, ctx.meetings, person.id, now), before: beforeThat(ctx.tree, ctx.meetings, person.id, now) };
}

/** "Tue 1 Dec · 10:00–10:30" */
function meetingWhen(meeting, today) {
  const time = timeSpan(meeting.time, meeting.end_time);
  return [dayText(meeting.day, { today }), time].filter(Boolean).join(" · ");
}

function button(text, title, run) {
  const node = element("button", "dash-head__button", text);
  node.type = "button";
  node.title = title;
  node.addEventListener("click", run);
  return node;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
