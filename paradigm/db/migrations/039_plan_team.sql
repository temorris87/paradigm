-- Each one's capacity on a project (080-gantt-queue). No row: 100%.
CREATE TABLE plan_team (
    id          INTEGER PRIMARY KEY,
    project_id  INTEGER NOT NULL REFERENCES notes (id),
    person_id   INTEGER REFERENCES notes (id),
    role_id     INTEGER REFERENCES plan_roles (id),
    you         INTEGER NOT NULL DEFAULT 0,          -- 1: you yourself (no note stands for you)
    capacity    INTEGER NOT NULL DEFAULT 100 CHECK (capacity BETWEEN 1 AND 100),
    CHECK ((person_id IS NOT NULL) + (role_id IS NOT NULL) + (you = 1) = 1)
);
CREATE UNIQUE INDEX plan_team_person ON plan_team (project_id, person_id) WHERE person_id IS NOT NULL;
CREATE UNIQUE INDEX plan_team_role   ON plan_team (role_id) WHERE role_id IS NOT NULL;
CREATE UNIQUE INDEX plan_team_you    ON plan_team (project_id) WHERE you = 1;
-- The first working day a step could have started had its worker been free ('' = it never
-- waited, or not worked out yet): the "waiting in the queue" span.
ALTER TABLE tasks ADD COLUMN plan_ready TEXT NOT NULL DEFAULT '';
