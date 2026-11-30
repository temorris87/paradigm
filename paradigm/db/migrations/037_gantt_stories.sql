-- Gantt stories (076-gantt-stories): a user story is what is planned on the Gantt. It sits in
-- one phase of its project, has an ID like US1, a title, its story text and acceptance
-- criteria, and a place in the project's priority order. Each of its steps (from the project's
-- step list) with a length is a task in the story's phase; a story may wait for other stories.
CREATE TABLE plan_stories (
    id          INTEGER PRIMARY KEY,
    project_id  INTEGER NOT NULL REFERENCES notes (id),
    phase_id    INTEGER NOT NULL REFERENCES notes (id),
    code        TEXT    NOT NULL,
    title       TEXT    NOT NULL,
    story_text  TEXT    NOT NULL DEFAULT '',
    criteria    TEXT    NOT NULL DEFAULT '',
    position    INTEGER NOT NULL DEFAULT 0,
    UNIQUE (project_id, code)
);
CREATE TABLE plan_story_waits (
    story_id     INTEGER NOT NULL REFERENCES plan_stories (id),
    waits_for_id INTEGER NOT NULL REFERENCES plan_stories (id),
    PRIMARY KEY (story_id, waits_for_id)
);
-- A project's step list; no row means the default, Build then Test.
CREATE TABLE plan_settings (
    project_id  INTEGER PRIMARY KEY REFERENCES notes (id),
    steps       TEXT NOT NULL DEFAULT 'Build
Test'                     -- newline-separated step names, in order
);
ALTER TABLE tasks ADD COLUMN story_id INTEGER REFERENCES plan_stories (id);
ALTER TABLE tasks ADD COLUMN step     TEXT NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN step_pos INTEGER NOT NULL DEFAULT 0;

-- Every scheduled task already on a chart (top level, in a phase, trashed phases included, not
-- deleted) becomes a one-step story of the same id: its Build step. IDs and priority follow
-- the old start order within each project.
INSERT INTO plan_stories (id, project_id, phase_id, code, title, position)
    SELECT tasks.id, phase.parent_id, tasks.note_id,
           'US' || ROW_NUMBER() OVER (PARTITION BY phase.parent_id ORDER BY tasks.plan_start, tasks.id),
           tasks.title,
           ROW_NUMBER() OVER (PARTITION BY phase.parent_id ORDER BY tasks.plan_start, tasks.id)
    FROM tasks JOIN phases ON phases.note_id = tasks.note_id
    JOIN notes AS phase ON phase.id = tasks.note_id
    WHERE tasks.plan_days IS NOT NULL AND tasks.parent_id IS NULL AND tasks.removed_at IS NULL
      AND phase.parent_id IS NOT NULL;
UPDATE tasks SET story_id = id, step = 'Build', step_pos = 0
    WHERE id IN (SELECT id FROM plan_stories);
-- An old After becomes a wait when both ends became stories of the same project; plan_after_id
-- is no longer read.
INSERT INTO plan_story_waits (story_id, waits_for_id)
    SELECT follower.id, leader.id FROM tasks
    JOIN plan_stories AS follower ON follower.id = tasks.id
    JOIN plan_stories AS leader ON leader.id = tasks.plan_after_id
    WHERE leader.project_id = follower.project_id AND leader.id != follower.id;
