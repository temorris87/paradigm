// A scheduled task's dialog on a project's Gantt (spec 061; Figma 77:2675): Edit Task (one story
// step's days and Who, with Remove; a story and its steps are made in Add Story: story-dialog.js;
// a role is made by typing a new name in Who, and renamed, filled and removed in Team role:
// team-dialogs.js, spec 080). The server works the dates out after each save; the chart is drawn
// again from /api/plan. Takes the NotesApp (static/js/notes/app.js); errors are thrown for the
// app (or the dialog) to show.
//
//   taskDialog(app, project, { task })            Edit Task: "US1 Request form · Build"
import { formDialog } from "../ui/dialog.js";
import { removeTaskDialog } from "../tasks/task-commands.js";
import { stepLabel } from "./plan-stories-model.js";
import { planDays, resolveWho, whoChoices, whoLine, whoOf, whoSuggestions, whoUpdate, withAssignee } from "./plan-tasks-model.js";

async function changed(app) {
  app.changes.send({ type: "changed", what: ["plan", "tasks"] });
  await app.refreshTree();
}

const REMOVE = "remove";

export async function taskDialog(app, project, { task }) {
  const choices = withAssignee(whoChoices(app.tree, app.people, project, app.plan), task);
  const label = stepLabel(app.plan.story(task.story_id), task);
  const result = await formDialog({
    title: "Edit Task",
    text: label,
    fields: [
      { key: "days", label: "Length in Working Days", type: "number", value: String(task.plan_days), placeholder: "1–260" },
      { key: "who", label: "Who", value: whoOf(task), optional: true,
        placeholder: "You, a person, or a role such as Dev 1", suggestions: whoSuggestions(choices) },
    ],
    submit: "Save",
    live: ({ who }) => ({ text: whoLine(resolveWho(who, choices)), plain: true }),
    extra: { text: "Remove", title: "Delete the task, the usual way: its story stays", run: () => REMOVE },
    run: async ({ days, who }) => {
      await app.planApi.updateTask(task.id, { plan_days: planDays(days), ...whoUpdate(task, resolveWho(who, choices)) });
      await changed(app);
      app.say(`"${label}" saved`);
    },
    fallbackFocus: () => app.focusNote(),
  });
  if (result === REMOVE) return removeTaskDialog(app, task.id);
  return result;
}
