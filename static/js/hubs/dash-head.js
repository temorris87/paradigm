// The head of a dashboard (the main window). A project (Figma's): its name; under it the
// health chip, the last status log's text and its age ("No status yet · S to log" with none);
// then " · Outcome: <its text's first line>" (spec 075; on a line of its own under the name
// when there is no status; "Outcome: none yet" while empty; a click edits it, as e does);
// the buttons Log Status, Open in Note Window ↗, History and ··· (the note menu); then
// the facts row: Due, Next Milestone, Area, Time Code ("—" when empty; each opens what
// changes it). Its people are in the People section of the right column, not here. An area: its name, its health from the status log (a badge, "No update for
// 16 d" once stale), its Purpose on one line, Copy Weekly Digest / Log Area Status. A person:
// their initials in a circle, name, "Role · Org" and email (a link); on the right NEXT 1:1
// (still to come: people/one-on-one.js), "Before that: ..." when another meeting with them
// comes first, their next on-call week (oncall/) and Start 1:1 Notes. The Templates area
// (ctx.templatesAreaId; Figma 66:1952): its name, "Area · every text and plan template lives
// here", + Text Template and + Plan Template. The card under it (hub-line.js) holds the rest.
// A phase (Figma 65:1903): its name, state chip, "dates · Tasks done/total done" and its
// slip, then " · Outcome: …" as a project's; Mark Phase Done (Reopen Phase), Open in Note Window ↗, ‹ previous and next ›;
// then its facts: Project (a link), Start, End ("(was …)" when it moved), Next Milestone.
// A project's, an area's and a person's head end in Archive (Restore once archived; spec 070,
// archive-control.js), just before ··· on a project's; the Templates area's has none.
//
//   const head = new DashHead(headerElement, { onLog(note), onDigest(note), onEdit(note), onOneOnOne(person),
//     onHistory(project), onMenu(button), onPhaseDone(phase), onNeighbour(phase, step), onOpen(id),
//     onNewText(), onNewPlan(), onArchive(note, restore), onOutcome(note) (a click on the Outcome line;
//     onEdit by default), controls: () => hub-line-controls });
//   head.show(ctx, note, body)     note: a project, an area, a phase or a person, else the head hides
import { localDay } from "../meetings/meeting-days.js";
import { StatusLogs, healthOf } from "../status/status-model.js";
import { fieldsFor } from "./fields.js";
import { beforeThat, nextOneOnOne, soonDay } from "../people/one-on-one.js";
import { shortTitle } from "../meetings/meetings-model.js";
import { avatar } from "../ui/avatar.js";
import { nextOnCall, nextOnCallText } from "../oncall/oncall-model.js";
import { dayText, timeSpan } from "../ui/dates.js";
import { chip } from "../ui/chip.js";
import { toneOf } from "../ui/chip-tones.js";
import { NO_CONTROLS } from "./hub-line-controls.js";
import { archiveControl } from "./archive-control.js";
import { areaOf } from "./hub-areas.js";
import { HEAD_HEALTH, dueFact, headStatus, milestoneFact, outcomeLine, outcomeText } from "./project-facts.js";
import { workEnd } from "../plan/forecast-model.js";
import { neighbourPhases, phaseChip, phaseDates, phaseMilestone, phaseSlip, phaseTaskEntries, phaseTasks } from "../plan/phase-state.js";

export { outcomeLine };

export class DashHead {
  constructor(root, { onLog, onDigest, onEdit, onOneOnOne = () => {}, onHistory = () => {}, onMenu = () => {},
    onPhaseDone = () => {}, onNeighbour = () => {}, onOpen = () => {}, onNewText = () => {}, onNewPlan = () => {},
    onArchive = () => {}, onOutcome = onEdit, controls = () => NO_CONTROLS }) {
    this.root = root;
    this.handlers = { onLog, onDigest, onEdit, onOneOnOne, onHistory, onMenu, onPhaseDone, onNeighbour, onOpen, onNewText, onNewPlan, onArchive,
      onOutcome };
    this.controls = controls;
    this.note = null;
  }

  show(ctx, note, body) {
    if (note?.kind === "person") {
      this.showPerson(ctx, note);
      return;
    }
    if (note?.kind === "phase" && ctx.plan?.phase(note.id)) {
      this.showPhase(ctx, note, body);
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
    const today = localDay(ctx.today ?? new Date());
    const health = healthOf(ctx.statusLogs ?? new StatusLogs(), note, today);
    const main = element("div", "dash-head__main");
    main.append(element("h1", "dash-head__title", note.title));
    const meta = element("div", "dash-head__meta");
    if (health.key !== "none") meta.append(chip(health.label, toneOf(health.key), { dot: true }));
    if (health.stale) meta.append(element("span", "dash-head__stale", `No update for ${health.age} d`));
    else if (health.never && note.status !== "on_hold") meta.append(element("span", "dash-head__stale dash-head__stale--never", "No status logged yet"));
    const line = outcomeLine(body);
    if (line) meta.append(element("span", "dash-head__outcome", `${fieldsFor(note).main.label}: ${line}`));
    main.append(meta);
    const actions = element("div", "dash-head__actions");
    const project = note.kind === "project";
    const log = button(project ? "Log Status" : "Log Area Status", "Say where it stands: health and a few words (S in the sections)",
      () => this.handlers.onLog(note));
    if (project) {
      log.classList.add("dash-head__button--primary");
      actions.append(log, button("Open in Note Window ↗", "Write its text in the note window", () => this.handlers.onEdit(note)));
    } else {
      const copy = button("Copy Weekly Digest", "The projects' status this week, ready to paste", () => this.handlers.onDigest(note));
      copy.classList.add("dash-head__button--primary");
      actions.append(copy, log);
    }
    if (note.archived_at) log.disabled = true;
    actions.append(...this.archiveButton(ctx, note));
    this.root.replaceChildren(main, actions);
  }
}

/** The Templates area: no health or status, its two ways to make a template. */
DashHead.prototype.showTemplates = function showTemplates(area) {
  const main = element("div", "dash-head__main");
  main.append(element("h1", "dash-head__title", area.title));
  const meta = element("div", "dash-head__meta");
  meta.append(element("span", "dash-head__outcome", "Area · every text and plan template lives here"));
  main.append(meta);
  const actions = element("div", "dash-head__actions");
  const text = button("+ Text Template", "Text to put into other notes, or to fill a plan's phase notes: opens in the note window",
    () => this.handlers.onNewText());
  const plan = button("+ Plan Template", "Phases, milestones, tasks and blocks in working days: opens its page",
    () => this.handlers.onNewPlan());
  plan.classList.add("dash-head__button--primary");
  actions.append(text, plan);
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
  const meta = element("div", "dash-head__meta dash-head__status");
  const status = headStatus(ctx.statusLogs ?? new StatusLogs(), project, today);
  const held = project.status === "on_hold" ? HEAD_HEALTH.on_hold : null;
  const outcome = this.outcome(project, body);
  if (status) {
    meta.append(chip((held ?? status).label, (held ?? status).tone, { dot: true }),
      element("span", "dash-head__status-text", status.text), element("span", "dash-head__age", `· ${status.age}`),
      ...outcome);
    main.append(meta);
  } else {
    if (held) meta.append(chip(held.label, held.tone, { dot: true }));
    meta.append(element("span", "dash-head__stale dash-head__stale--never", "No status yet · S to log"));
    // With no status the Outcome has a line of its own under the name (Figma 88:3320).
    const own = element("div", "dash-head__meta dash-head__outcome-row");
    own.append(outcome[1]);
    main.append(own, meta);
  }
  const actions = element("div", "dash-head__actions");
  const log = button("Log Status", "Say where it stands: health and a few words (S)", () => this.handlers.onLog(project));
  log.classList.add("dash-head__button--primary");
  if (project.archived_at) log.disabled = true;
  const menu = button("···", "What you can do with this project", (event) => this.handlers.onMenu(event.currentTarget));
  menu.setAttribute("aria-haspopup", "menu");
  menu.setAttribute("aria-label", "Project actions");
  actions.append(log, button("Open in Note Window ↗", "Write its text in the note window", () => this.handlers.onEdit(project)),
    button("History", "Done tasks, earlier meetings, every decision and answer, by week (g h)", () => this.handlers.onHistory(project)),
    ...this.archiveButton(ctx, project), menu);
  this.root.replaceChildren(main, actions, this.facts(ctx, project, today));
};

DashHead.prototype.showPhase = function showPhase(ctx, note, body) {
  this.root.hidden = false;
  this.root.classList.add("dash-head--project");
  this.note = note;
  const today = localDay(ctx.today ?? new Date());
  const phase = ctx.plan.phase(note.id);
  const main = element("div", "dash-head__main");
  main.append(element("h1", "dash-head__title", note.title));
  const meta = element("div", "dash-head__meta dash-head__status");
  const state = phaseChip(phase, today);
  const entries = ctx.tasks ? phaseTaskEntries(ctx.tree, ctx.tasks, ctx.plan, note.id) : [];
  const tasks = phaseTasks(phase, { done: entries.filter((entry) => entry.task.done).length, total: entries.length });
  const slip = phaseSlip(ctx.plan, note.id);
  meta.append(chip(state.text, state.tone, { dot: true }),
    element("span", "dash-head__status-text", `${phaseDates(phase, today)} · Tasks ${tasks.done}/${tasks.total} done`),
    element("span", `dash-head__slip${slip.later ? " dash-head__slip--later" : ""}`, `· ${slip.text}`),
    ...this.outcome(note, body));
  main.append(meta);
  const actions = element("div", "dash-head__actions");
  const done = button(phase.done_day ? "Reopen Phase" : "Mark Phase Done",
    phase.done_day ? "It is not done after all: open it again (c)" : "This phase is done (today) (c)", () => this.handlers.onPhaseDone(note));
  done.classList.add("dash-head__button--primary");
  const { project, previous, next } = neighbourPhases(ctx.tree, ctx.plan, note.id);
  if (project?.archived_at) done.disabled = true;
  actions.append(done, button("Open in Note Window ↗", "Write its text in the note window", () => this.handlers.onEdit(note)));
  if (previous) actions.append(button(`‹ ${previous.title}`, "The phase before this one ([)", () => this.handlers.onNeighbour(note, -1)));
  if (next) actions.append(button(`${next.title} ›`, "The phase after this one (])", () => this.handlers.onNeighbour(note, 1)));
  this.root.replaceChildren(main, actions, this.phaseFacts(ctx, note, phase, project, today));
};

/** [" · ", "Outcome: <the text's first line>"]: one quiet line, cut with an ellipsis, the whole
 * line in its tooltip; a click edits it as e does (the note window writes the text). */
DashHead.prototype.outcome = function outcome(note, body) {
  const text = outcomeText(body);
  const node = element("button", `dash-head__outcome dash-head__outcome--line${text ? "" : " dash-head__outcome--empty"}`);
  node.type = "button";
  node.title = text || "What done looks like: a click (or e) writes it in the note window";
  node.append(element("span", "dash-head__outcome-label", "Outcome:"), ` ${text || "none yet"}`);
  node.addEventListener("click", () => this.handlers.onOutcome(note));
  const dot = element("span", "dash-head__sep", "·");
  dot.setAttribute("aria-hidden", "true");
  return [dot, node];
};

/** Archive, or Restore on an archived note: none where it can't be (archive-control.js). */
DashHead.prototype.archiveButton = function archiveButton(ctx, note) {
  const control = archiveControl(ctx.tree, note.id, { templatesAreaId: ctx.templatesAreaId ?? null });
  if (!control) return [];
  const node = button(control.label, control.title, () => this.handlers.onArchive(note, control.restore));
  node.classList.add("dash-head__archive");
  return [node];
};

/** PROJECT (a link), START, END ("(was …)" when it moved), NEXT MILESTONE. */
DashHead.prototype.phaseFacts = function phaseFacts(ctx, note, phase, project, today) {
  const row = element("dl", "dash-facts");
  const fact = (label, value) => {
    const box = element("div", "dash-facts__fact");
    const body = element("dd", "dash-facts__value");
    if (value instanceof Node) body.append(value);
    else body.textContent = value || "—";
    box.append(element("dt", "dash-facts__label", label), body);
    row.append(box);
  };
  fact("Project", project ? factButton(project.title, "Back to the project (Esc)", () => this.handlers.onOpen(project.id)) : "");
  fact("Start", dayText(phase.start, { today }));
  const was = phase.baseline_end && phase.baseline_end !== phase.end ? ` (was ${dayText(phase.baseline_end, { today })})` : "";
  fact("End", `${dayText(phase.end, { today })}${was}`);
  const milestone = phaseMilestone(ctx.tree, ctx.plan, note.id, today);
  fact("Next Milestone", milestone && !milestone.done ? milestone.text.replace(/^Next: /, "") : "");
  return row;
};

/** DUE, NEXT MILESTONE, AREA, TIME CODE: small caps over each value ("—" when empty). */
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
  fact("Due", dueFact(project, today, ctx.plan ? workEnd(ctx.plan, project.id) : ""), "Change the due date", () => controls.due(project));
  fact("Next Milestone", milestoneFact(ctx.tree, ctx.plan, project, today));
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
