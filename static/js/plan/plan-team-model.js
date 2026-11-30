// A project's Team (spec 080): who works its steps (You, a person, a role), one step at a time
// each, at a capacity of 1–100% that stretches their steps. The server works the queue out and
// sends the members (GET /api/plan's team: MEMBER in paradigm/api/plan_team.py); this says what
// the Team strip, the head line, the Team dialogs and Add Story's hint show. Pure.
//
//   CAPACITY_ERROR                       the server's words for a bad capacity
//   stretched(days, capacity)            the working days a step of `days` takes: ceil(days × 100 / cap)
//   capacityText(capacity)               "50%"
//   checkCapacity(text)                  { capacity: 50 } or { error: CAPACITY_ERROR }
//   memberKey(member)                    "person:7", "role:3", "you:": a chip's focus key
//   memberText(member, today)            the strip's chip: "Ben Ortiz 100% · 16 d · free from Tue
//                                        22 Dec", "Dev 2 100% · 13 d · free from … · not filled ·
//                                        Fill…", "QA → Grace Liu"
//   workLine(team)                       the head line: "Ben 16 d, Dev 2 13 d of work, one step at
//                                        a time" ("" when no one has open days)
//   memberTitle(member, project)         a Team dialog's title: "Ben Ortiz on Self-service returns"
//   memberLine(member, answer, today)    the dialogs' live line, from the dry run's answer (else the
//                                        member as it is): "Ben's 4 steps (16 d of work) take 32
//                                        working days at 50%: free from Thu 21 Jan."
//   endLine(answer, today)               "The plan ends Thu 24 Dec → Thu 21 Jan." ("" when it stays)
//   roleLine(member)                     Team role's words: "Not filled: its 4 steps are planned for
//                                        whoever fills it." / "Filled by Grace Liu: …"
//   removeTitle(member)                  why Remove from Team is off: "Give their 4 steps to someone
//                                        else first" ("" when it can go)
//   savedText(member, capacity, project) the status line: "Ben Ortiz at 50% on Self-service returns"
//   capacityHint(plan, projectId, who, days, step)   Add Story's line for a step whose Who is under
//                                        100%: "Build: Ben Ortiz at 50%, 4 d take 8" ("" at 100%)
//   waitedText(plan, task)               a step row's "waited 3 working days for Ben Ortiz" ("" when
//                                        it never waited)
import { dayText } from "../ui/dates.js";

export const CAPACITY_ERROR = "Capacity is a whole number from 1 to 100";

export function stretched(days, capacity = 100) {
  return Math.ceil((days * 100) / capacity);
}

export function capacityText(capacity) {
  return `${capacity ?? 100}%`;
}

export function checkCapacity(text) {
  const typed = String(text ?? "").trim();
  const value = /^\d+$/.test(typed) ? Number(typed) : NaN;
  return Number.isInteger(value) && value >= 1 && value <= 100 ? { capacity: value } : { error: CAPACITY_ERROR };
}

export function memberKey(member) {
  return `${member.kind}:${member.id ?? ""}`;
}

const filledRole = (member) => member.kind === "role" && Boolean(member.filled_by);

export function memberText(member, today = null) {
  if (filledRole(member)) return `${member.name} → ${member.filled_by.name}`;
  const parts = [`${member.name} ${capacityText(member.capacity)}`, `${member.booked_days ?? 0} d`];
  if (member.free_from) parts.push(`free from ${dayText(member.free_from, { today })}`);
  if (member.kind === "role") parts.push("not filled", "Fill…");
  return parts.join(" · ");
}

/** A person by their first name, You as "You", a role by its name. */
function shortName(member) {
  if (member.kind === "person") return String(member.name ?? "").trim().split(/\s+/)[0] || member.name;
  return member.kind === "you" ? "You" : member.name;
}

export function workLine(team) {
  const busy = (team ?? []).filter((member) => !filledRole(member) && (member.booked_days ?? 0) > 0);
  if (!busy.length) return "";
  return `${busy.map((member) => `${shortName(member)} ${member.booked_days} d`).join(", ")} of work, one step at a time`;
}

export function memberTitle(member, project) {
  return `${member.kind === "you" ? "You" : member.name} on ${project.title}`;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function memberLine(member, answer = null, today = null) {
  const now = answer?.member ?? member;
  const steps = now.steps ?? 0;
  if (!steps) return member.kind === "you" ? "You have no open steps here." : `${shortName(member)} has no open steps here.`;
  const whose = member.kind === "you" ? "Your" : `${shortName(member)}'s`;
  const free = now.free_from ? `: free from ${dayText(now.free_from, { today })}` : "";
  return `${whose} ${plural(steps, "step")} (${now.booked_days ?? 0} d of work) ${steps === 1 ? "takes" : "take"} ${plural(now.work_days ?? 0, "working day")} `
    + `at ${capacityText(now.capacity)}${free}.`;
}

export function endLine(answer, today = null) {
  const before = answer?.plan_end_before ?? "";
  const after = answer?.plan_end ?? "";
  if (!before || !after || before === after) return "";
  return `The plan ends ${dayText(before, { today })} → ${dayText(after, { today })}.`;
}

export function roleLine(member) {
  // No pronoun for the person: the app doesn't know theirs.
  if (filledRole(member)) return `Filled by ${member.filled_by.name}: its steps are in their queue, at their capacity.`;
  const steps = member.steps ?? 0;
  if (!steps) return "Not filled: it has no steps yet; ones given it are planned for whoever fills it.";
  return steps === 1 ? "Not filled: its 1 step is planned for whoever fills it."
    : `Not filled: its ${steps} steps are planned for whoever fills it.`;
}

export function removeTitle(member) {
  const steps = member?.steps ?? 0;
  if (steps) return `Give their ${plural(steps, "step")} to someone else first`;
  // A person who fills a role stays on the strip through it (the server refuses too).
  const roles = member?.roles?.length ?? 0;
  return roles ? `They fill ${roles === 1 ? "a role" : `${roles} roles`} here: fill ${roles === 1 ? "it" : "them"} with someone else or remove ${roles === 1 ? "it" : "them"} first` : "";
}

export function savedText(member, capacity, project) {
  return `${member.kind === "you" ? "You" : member.name} at ${capacityText(capacity)} on ${project.title}`;
}

/** Whose capacity a Who uses (a filled role: its person's) and the name to say it by. */
function capacityOf(plan, projectId, who) {
  if (who?.kind === "you") return { name: "You", capacity: plan.member(projectId, "you")?.capacity ?? 100 };
  if (who?.kind === "person") return { name: who.text, capacity: plan.member(projectId, "person", who.id)?.capacity ?? 100 };
  if (who?.kind === "role") {
    const role = plan.role(who.id);
    if (role?.person_id) {
      return { name: role.person_title || who.text, capacity: plan.member(projectId, "person", role.person_id)?.capacity ?? 100 };
    }
    return { name: who.text, capacity: plan.member(projectId, "role", who.id)?.capacity ?? 100 };
  }
  return null;
}

export function capacityHint(plan, projectId, who, days, step = "") {
  const found = capacityOf(plan, projectId, who);
  if (!found || !days || found.capacity >= 100) return "";
  const text = `${found.name} at ${capacityText(found.capacity)}, ${days} d take ${stretched(days, found.capacity)}`;
  return step ? `${step}: ${text}` : text;
}

/** Who a step's queue is: a filled role's person, an unfilled role, a person, or you. */
function workerName(plan, task) {
  if (task.role_id) {
    const role = plan.role(task.role_id);
    return role?.person_id ? role.person_title || task.role_name : task.role_name || role?.name || "a role";
  }
  return task.assignee_id ? task.assignee_title || "someone" : "you";
}

export function waitedText(plan, task) {
  if (task.done || !task.queued_from || !task.start || task.queued_from >= task.start) return "";
  const days = plan.workingDaysBetween(task.queued_from, task.start);
  return days > 0 ? `waited ${plural(days, "working day")} for ${workerName(plan, task)}` : "";
}
