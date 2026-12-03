-- No status log, phases or Gantt (086-no-status-phases). Phases and milestones become plain
-- notes in the Trash; what sat on or under them moves to their project. Then the status log,
-- the plan and the plan templates' tables go.
--
-- Only live phases and milestones are taken apart. One already in the Trash keeps its tasks and
-- notes and comes back, if restored, as a plain note holding them.
--
-- 0. Each live phase or milestone and its project: a milestone in a phase is in its
--    grandparent. sort_day orders them (a phase's start, a milestone's day) so moved tasks
--    keep the plan's order.
CREATE TEMP TABLE plan_notes (
    note_id     INTEGER PRIMARY KEY,
    project_id  INTEGER NOT NULL,
    sort_day    TEXT    NOT NULL
);
INSERT INTO plan_notes (note_id, project_id, sort_day)
    SELECT phases.note_id, notes.parent_id, phases.start
    FROM phases JOIN notes ON notes.id = phases.note_id
    WHERE notes.deleted_at IS NULL AND notes.parent_id IS NOT NULL;
INSERT INTO plan_notes (note_id, project_id, sort_day)
    SELECT milestones.note_id,
           CASE WHEN parent.id IN (SELECT note_id FROM phases) THEN parent.parent_id ELSE parent.id END,
           milestones.day
    FROM milestones
    JOIN notes AS milestone ON milestone.id = milestones.note_id
    JOIN notes AS parent ON parent.id = milestone.parent_id
    WHERE milestone.deleted_at IS NULL
      AND (parent.id NOT IN (SELECT note_id FROM phases) OR parent.parent_id IS NOT NULL);

-- 1. Tasks (removed ones too) move to the project. Top-level ones take positions after the
--    project's own, in the plan's order then their own; subtasks keep their parent and position.
CREATE TEMP TABLE moved_tasks (
    task_id     INTEGER PRIMARY KEY,
    position    INTEGER NOT NULL
);
INSERT INTO moved_tasks (task_id, position)
    SELECT tasks.id,
           (SELECT ifnull(max(own.position), 0) FROM tasks AS own
            WHERE own.note_id = plan_notes.project_id AND own.parent_id IS NULL)
           + row_number() OVER (PARTITION BY plan_notes.project_id
                                ORDER BY plan_notes.sort_day, plan_notes.note_id, tasks.position, tasks.id)
    FROM tasks JOIN plan_notes ON plan_notes.note_id = tasks.note_id
    WHERE tasks.parent_id IS NULL;
UPDATE tasks SET position = (SELECT position FROM moved_tasks WHERE moved_tasks.task_id = tasks.id)
    WHERE id IN (SELECT task_id FROM moved_tasks);
UPDATE tasks SET note_id = (SELECT project_id FROM plan_notes WHERE plan_notes.note_id = tasks.note_id)
    WHERE note_id IN (SELECT note_id FROM plan_notes);

-- 2. Notes under a phase move to its project. A live plain one whose title clashes there
--    (case-insensitively, with a note already there or one moved before it) gets " (2)",
--    " (3)" and so on: the first number free among the project's titles and the moved ones.
CREATE TEMP TABLE moved_notes (
    note_id     INTEGER PRIMARY KEY,
    project_id  INTEGER NOT NULL,
    title       TEXT    NOT NULL,
    title_rank  INTEGER NOT NULL      -- 1 for the first moved note with this title, 2 next...
);
INSERT INTO moved_notes (note_id, project_id, title, title_rank)
    SELECT child.id, plan_notes.project_id, child.title,
           row_number() OVER (PARTITION BY plan_notes.project_id, lower(child.title)
                              ORDER BY plan_notes.sort_day, plan_notes.note_id, child.id)
    FROM notes AS child JOIN plan_notes ON plan_notes.note_id = child.parent_id
    WHERE child.deleted_at IS NULL AND child.title_shared = 0
      AND child.id NOT IN (SELECT note_id FROM plan_notes);

-- Every plain title in use under each project once the notes have moved.
CREATE TEMP TABLE taken (
    project_id  INTEGER NOT NULL,
    title       TEXT    NOT NULL COLLATE NOCASE
);
INSERT INTO taken (project_id, title)
    SELECT DISTINCT moved_notes.project_id, notes.title
    FROM moved_notes JOIN notes ON notes.parent_id = moved_notes.project_id
    WHERE notes.deleted_at IS NULL AND notes.title_shared = 0;
INSERT INTO taken (project_id, title) SELECT project_id, title FROM moved_notes;

-- nth: which free number a renamed note takes within its title (1: the first free one).
CREATE TEMP TABLE renames (
    note_id     INTEGER PRIMARY KEY,
    project_id  INTEGER NOT NULL,
    title       TEXT    NOT NULL,
    nth         INTEGER NOT NULL
);
INSERT INTO renames (note_id, project_id, title, nth)
    SELECT note_id, project_id, title,
           title_rank - 1 + EXISTS (SELECT 1 FROM notes
                              WHERE notes.parent_id = moved_notes.project_id AND notes.deleted_at IS NULL
                                AND notes.title_shared = 0 AND notes.title = moved_notes.title COLLATE NOCASE)
    FROM moved_notes;
DELETE FROM renames WHERE nth = 0;

CREATE TEMP TABLE free_numbers (
    project_id  INTEGER NOT NULL,
    title_key   TEXT    NOT NULL,
    number      INTEGER NOT NULL,
    nth         INTEGER NOT NULL
);
WITH RECURSIVE counting (value) AS (
        SELECT 2
        UNION ALL
        SELECT value + 1 FROM counting
        WHERE value < (SELECT count(*) FROM taken) + (SELECT count(*) FROM renames) + 2),
    titles AS (SELECT DISTINCT project_id, lower(title) AS title_key FROM renames)
INSERT INTO free_numbers (project_id, title_key, number, nth)
    SELECT titles.project_id, titles.title_key, counting.value,
           row_number() OVER (PARTITION BY titles.project_id, titles.title_key ORDER BY counting.value)
    FROM titles, counting
    WHERE NOT EXISTS (SELECT 1 FROM taken
                      WHERE taken.project_id = titles.project_id
                        AND taken.title = titles.title_key || ' (' || counting.value || ')');

UPDATE notes SET title = (
        SELECT renames.title || ' (' || free_numbers.number || ')'
        FROM renames JOIN free_numbers
          ON free_numbers.project_id = renames.project_id AND free_numbers.title_key = lower(renames.title)
             AND free_numbers.nth = renames.nth
        WHERE renames.note_id = notes.id)
    WHERE id IN (SELECT note_id FROM renames);

-- 3. The phases and milestones go to the Trash the way NoteRepository.delete trashes a note
--    (deleted_at and updated_at stamped; the stamp is the Trash entry). They are plain notes
--    now, so a milestone no longer shares its title: a restore finds it a free one. Trashed
--    before the move below, so a milestone in a phase leaves it without meeting the
--    project's titles, and every phase is left with nothing under it.
UPDATE notes SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                 updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id IN (SELECT note_id FROM plan_notes);
UPDATE notes SET title_shared = 0 WHERE id IN (SELECT note_id FROM milestones);
-- Every note under a live phase moves (ones in the Trash too, so they come back to the project).
UPDATE notes SET parent_id = (SELECT project_id FROM plan_notes WHERE plan_notes.note_id = notes.parent_id)
    WHERE parent_id IN (SELECT note_id FROM plan_notes WHERE note_id IN (SELECT note_id FROM phases));

DROP TABLE free_numbers;
DROP TABLE renames;
DROP TABLE taken;
DROP TABLE moved_notes;
DROP TABLE moved_tasks;
DROP TABLE plan_notes;

-- 4. The drops, in an order the foreign keys allow: nothing may point at a table it drops.
--    No column elsewhere refers to them. Their indexes go with them.
DROP TABLE status_logs;
DROP TABLE schedule_changes;
DROP TABLE project_plans;
UPDATE plan_item_tasks SET parent_id = NULL;
DROP TABLE plan_item_tasks;
UPDATE plan_items SET phase_id = NULL, block_template_id = NULL;
DROP TABLE plan_items;
DROP TABLE plan_templates;
DROP TABLE milestones;
DROP TABLE phases;
