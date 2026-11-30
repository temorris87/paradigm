-- Pare down the plan (085-pare-down-plan): the Gantt goes back to a bar per phase and a diamond
-- per milestone. Stories, steps, waits, roles, the team and Scope Finalized go, and so do the
-- tasks' lengths. Step tasks stay as ordinary tasks on their phase notes (trashed ones too).
--
-- 1. Step tasks become ordinary tasks. A story with more than one live step task: each one's
--    title gets " · {step}" so they are not duplicates.
UPDATE tasks SET title = title || ' · ' || step
    WHERE story_id IS NOT NULL AND removed_at IS NULL AND step != ''
      AND (SELECT count(*) FROM tasks AS steps
           WHERE steps.story_id = tasks.story_id AND steps.removed_at IS NULL) > 1;
-- The story's text and acceptance criteria go at the top of its first step task's notes, each
-- under its own line, a blank line between the parts (each part starts with two newlines,
-- then substr drops the first two).
UPDATE tasks SET notes = (
        SELECT substr(
            CASE WHEN plan_stories.story_text != '' THEN char(10, 10) || 'Story:' || char(10) || plan_stories.story_text
                 ELSE '' END ||
            CASE WHEN plan_stories.criteria != '' THEN char(10, 10) || 'Acceptance criteria:' || char(10) || plan_stories.criteria
                 ELSE '' END ||
            CASE WHEN tasks.notes != '' THEN char(10, 10) || tasks.notes ELSE '' END, 3)
        FROM plan_stories WHERE plan_stories.id = tasks.story_id)
    WHERE story_id IS NOT NULL AND removed_at IS NULL
      AND id = (SELECT steps.id FROM tasks AS steps WHERE steps.story_id = tasks.story_id AND steps.removed_at IS NULL
                ORDER BY steps.step_pos, steps.id LIMIT 1)
      AND story_id IN (SELECT id FROM plan_stories WHERE story_text != '' OR criteria != '');
-- The scheduler wrote the due dates of open tasks with a length; they were never chosen. Done
-- tasks keep everything.
UPDATE tasks SET due = '' WHERE plan_days IS NOT NULL AND done = 0;

-- 2. Who becomes delegation: a person, directly or through a filled role, unless the task is
--    already delegated. An unfilled role or You: simply yours.
UPDATE tasks SET delegate_id = coalesce(assignee_id,
                                        (SELECT person_id FROM plan_roles WHERE plan_roles.id = tasks.plan_role_id))
    WHERE delegate_id IS NULL
      AND (assignee_id IS NOT NULL
           OR plan_role_id IN (SELECT id FROM plan_roles WHERE person_id IS NOT NULL));

-- 3. The drops, in an order the foreign keys allow: nothing may point at a table it drops.
--    DROP COLUMN needs SQLite 3.35+, which Python 3.11 bundles; no index, trigger or view
--    uses these columns.
DROP TABLE plan_story_waits;
ALTER TABLE tasks DROP COLUMN story_id;
ALTER TABLE tasks DROP COLUMN step;
ALTER TABLE tasks DROP COLUMN step_pos;
ALTER TABLE tasks DROP COLUMN plan_days;
ALTER TABLE tasks DROP COLUMN assignee_id;
ALTER TABLE tasks DROP COLUMN plan_role_id;
ALTER TABLE tasks DROP COLUMN plan_after_id;
ALTER TABLE tasks DROP COLUMN plan_start;
ALTER TABLE tasks DROP COLUMN plan_end;
ALTER TABLE tasks DROP COLUMN plan_ready;
DROP INDEX plan_team_person;
DROP INDEX plan_team_role;
DROP INDEX plan_team_you;
DROP TABLE plan_team;
DROP TABLE plan_roles;
DROP TABLE plan_stories;
DROP TABLE plan_settings;
ALTER TABLE plan_item_tasks DROP COLUMN plan_days;
ALTER TABLE plan_item_tasks DROP COLUMN role_name;
ALTER TABLE plan_item_tasks DROP COLUMN after_task_id;
ALTER TABLE notes DROP COLUMN scope_final_day;
-- 4. schedule_changes rows with the reason "Worked out from its tasks" stay as history.
