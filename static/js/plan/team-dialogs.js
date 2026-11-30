// The Team strip's dialogs on a project's Gantt (spec 080; Figma 85:2961, 85:2978): Team member
// (You or a person: their capacity on the project, Remove from Team) and Team role (rename, fill
// with a person, its capacity while unfilled, Remove Role). As the capacity is typed, a dry run of
// the team route says what it would do ("Ben's 4 steps … free from Thu 21 Jan.", "The plan ends
// … → …."); nothing is kept until Save. The chart is drawn again from /api/plan after a save.
// Each takes the NotesApp (static/js/notes/app.js); errors show in the dialog.
//
//   teamDialog(app, project, member, { back })   the member's dialog: Team role for a role, else Team
//                                             member. back() puts the focus back when the chip that
//                                             opened it is gone: a save draws the strip again, so
//                                             the page finds the new chip by its key (default: the note)
import { confirmDialog, formDialog } from "../ui/dialog.js";
import { allPeople, matchPerson } from "../people/people-model.js";
import { checkCapacity, endLine, memberLine, memberTitle, removeTitle, roleLine, savedText } from "./plan-team-model.js";

const REMOVE = "remove";

async function changed(app) {
  app.changes.send({ type: "changed", what: ["plan", "tasks"] });
  await app.refreshTree();
}

export function teamDialog(app, project, member, { back = () => app.focusNote() } = {}) {
  return member.kind === "role" ? teamRoleDialog(app, project, member, back) : teamMemberDialog(app, project, member, back);
}

const today = (app) => app.today?.() ?? null;

function capacityField(capacity) {
  return { key: "capacity", label: "Capacity on This Project", type: "number", min: "1", max: "100", step: "1",
    value: String(capacity), suffix: "%" };
}

/** The live lines for a typed capacity: the member as it is while unchanged, else the dry run's
 * answer and, when the plan's end moves, where to. A bad value: none (the live line says why). */
async function capacityPreview(app, project, member, typed, was) {
  const { capacity, error } = checkCapacity(typed);
  if (error) return [];
  if (capacity === was) return [{ text: memberLine(member, null, today(app)), plain: true }];
  const answer = await app.planApi.setCapacity(project.id, { kind: member.kind, id: member.id }, capacity, { dryRun: true });
  return [{ text: memberLine(member, answer, today(app)), plain: true }, { text: endLine(answer, today(app)) }];
}

function teamMemberDialog(app, project, member, back) {
  const was = member.capacity ?? 100;
  const blocked = removeTitle(member);
  return formDialog({
    title: memberTitle(member, project),
    fields: [capacityField(was)],
    submit: ({ capacity }) => ({ text: "Save", blocked: Boolean(checkCapacity(capacity).error) }),
    live: ({ capacity }) => checkCapacity(capacity).error ?? "",
    preview: ({ capacity }) => capacityPreview(app, project, member, capacity, was),
    // Only a person comes off the Team: you are always on your own projects.
    extra: member.kind !== "person" ? null : {
      text: "Remove from Team", disabled: Boolean(blocked), title: blocked || `Take ${member.name} off this project's Team`,
      run: async () => {
        await app.planApi.removeFromTeam(project.id, member.id);
        await changed(app);
        app.say(`${member.name} is off the Team of ${project.title}`);
        return true;
      },
    },
    run: async ({ capacity: typed }) => {
      const { capacity, error } = checkCapacity(typed);
      if (error) throw new Error(error);
      if (capacity !== was) {
        await app.planApi.setCapacity(project.id, { kind: member.kind, id: member.id }, capacity);
        await changed(app);
      }
      app.say(savedText(member, capacity, project));
    },
    fallbackFocus: back,
  });
}

/** What Fill With's text means: nothing typed, a person, or why Save is off. */
function fillChoice(app, text) {
  if (!String(text ?? "").trim()) return { person: null, problem: "" };
  const { person, matches } = matchPerson(app.tree, text);
  if (person) return { person, problem: "" };
  return { person: null, problem: matches.length > 1 ? `${matches.length} people match: type more` : "No one by that name" };
}

async function teamRoleDialog(app, project, member, back) {
  const role = app.plan.role(member.id);
  if (!role) throw new Error("E: that role is gone");
  const filled = Boolean(member.filled_by);
  // What the server has now: a refusal part way through Save leaves the earlier changes made, so
  // Save again sends only what is still to do.
  const now = { name: role.name, fillId: member.filled_by?.id ?? null, capacity: member.capacity ?? 100 };
  const capacityShown = (values) => !filled && !String(values.fill ?? "").trim();
  const problem = (values) => {
    if (!String(values.name ?? "").trim()) return "A role needs a name";
    const fill = fillChoice(app, values.fill);
    if (fill.problem) return fill.problem;
    return capacityShown(values) ? checkCapacity(values.capacity).error ?? "" : "";
  };
  const result = await formDialog({
    title: memberTitle(member, project),
    text: roleLine(member),
    fields: [
      { key: "name", label: "Name", value: role.name },
      { key: "fill", label: "Fill With", value: member.filled_by?.name ?? "", optional: true, placeholder: "a person's name",
        suggestions: allPeople(app.tree).map((person) => person.title) },
      { ...capacityField(now.capacity), shown: capacityShown },
    ],
    submit: (values) => ({ text: "Save", blocked: Boolean(problem(values)) }),
    live: problem,
    preview: (values) => (capacityShown(values) ? capacityPreview(app, project, member, values.capacity, now.capacity) : []),
    extra: { text: "Remove Role", title: `Remove ${role.name}: its tasks become yours`, run: () => REMOVE },
    run: (values) => saveRole(app, project, member, now, values, capacityShown(values)),
    fallbackFocus: back,
  });
  if (result === REMOVE) return removeRoleDialog(app, role, back);
  return result;
}

/** Rename, fill, capacity: in that order, only what changed; the first refusal stops the rest. */
async function saveRole(app, project, member, now, values, capacityShown) {
  const said = [];
  try {
    const name = values.name.trim();
    if (name !== now.name) {
      await app.planApi.renameRole(member.id, name);
      said.push(`${now.name} is ${name} now`);
      now.name = name;
    }
    const { person } = fillChoice(app, values.fill);
    if (person && person.id !== now.fillId) {
      const { moved } = await app.planApi.fillRole(member.id, person.id);
      said.push(`${now.name} → ${person.title}${moved ? ` (${moved} task${moved === 1 ? "" : "s"} moved)` : ""}`);
      now.fillId = person.id;
    }
    const { capacity } = capacityShown ? checkCapacity(values.capacity) : {};
    if (capacity && capacity !== now.capacity) {
      await app.planApi.setCapacity(project.id, { kind: "role", id: member.id }, capacity);
      said.push(savedText({ ...member, name: now.name }, capacity, project));
      now.capacity = capacity;
    }
  } finally {
    if (said.length) {
      await changed(app);
      app.say(said.join(" · "));
    }
  }
  return true;
}

function removeRoleDialog(app, role, back) {
  return confirmDialog({
    title: `Remove ${role.name}`,
    text: role.tasks ? `Its ${role.tasks === 1 ? "task becomes" : `${role.tasks} tasks become`} yours.` : "It has no tasks.",
    confirm: "Remove",
    danger: true,
    run: async () => {
      await app.planApi.removeRole(role.id);
      await changed(app);
      app.say(`Role ${role.name} removed`);
    },
    fallbackFocus: back,
  });
}
