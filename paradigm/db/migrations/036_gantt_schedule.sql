-- Gantt scheduling from estimates (061-gantt-schedule): a task in a phase can be given a
-- length in working days, a person or a role of its project doing it, and one other task it
-- follows. Its start and end are worked out (paradigm/notes/schedule.py), never typed.
--
-- A project's roles, such as "Dev 1" or "QA": placeholders filled with a person later.
CREATE TABLE plan_roles (
    id          INTEGER PRIMARY KEY,
    project_id  INTEGER NOT NULL REFERENCES notes (id),
    name        TEXT    NOT NULL,
    person_id   INTEGER REFERENCES notes (id),      -- NULL: not filled
    position    INTEGER NOT NULL DEFAULT 0,
    UNIQUE (project_id, name)
);
ALTER TABLE tasks ADD COLUMN plan_days     INTEGER;          -- NULL: not on the Gantt
ALTER TABLE tasks ADD COLUMN assignee_id   INTEGER REFERENCES notes (id);
ALTER TABLE tasks ADD COLUMN plan_role_id  INTEGER REFERENCES plan_roles (id);
ALTER TABLE tasks ADD COLUMN plan_after_id INTEGER REFERENCES tasks (id);
ALTER TABLE tasks ADD COLUMN plan_start    TEXT NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN plan_end      TEXT NOT NULL DEFAULT '';
-- A plan template's tasks bring the same: a length, a role by name ('' = You), the task they follow.
ALTER TABLE plan_item_tasks ADD COLUMN plan_days     INTEGER;
ALTER TABLE plan_item_tasks ADD COLUMN role_name     TEXT NOT NULL DEFAULT '';
ALTER TABLE plan_item_tasks ADD COLUMN after_task_id INTEGER REFERENCES plan_item_tasks (id);
-- Scope Finalized: the day a project's plan was finalized ('' = still being shaped, so its
-- date moves carry the baseline along and are not logged). Projects that already have a plan
-- start finalized, so they behave as before. Trashed ones too: restored later, their next
-- move must still be logged, not carry the first-planned baseline along.
ALTER TABLE notes ADD COLUMN scope_final_day TEXT NOT NULL DEFAULT '';
UPDATE notes SET scope_final_day = date('now', 'localtime')
    WHERE parent_id IS NULL AND kind = 'project'
      AND (id IN (SELECT notes_in.parent_id FROM notes AS notes_in JOIN phases ON phases.note_id = notes_in.id)
           OR id IN (SELECT notes_in.parent_id FROM notes AS notes_in JOIN milestones ON milestones.note_id = notes_in.id));
