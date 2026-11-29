-- The templates area: one area holds every text and plan template (special_hubs_repo.py).
--
-- Hubs with a job: the one area that holds the templates.
CREATE TABLE special_hubs (
    role     TEXT    PRIMARY KEY CHECK (role IN ('templates')),
    note_id  INTEGER NOT NULL REFERENCES notes (id)
);

-- A plan item can now be a block: another plan template placed at `start` (its `end` is
-- worked out when read, from that template's length), and a phase or milestone can bring a
-- note made from a text template. The kind CHECK can't be changed in place, so plan_items is
-- rebuilt with the same ids, and plan_item_tasks with it: it points at plan_items, and with
-- foreign keys on, the old table can only be dropped once nothing points at it. The new
-- tables point at each other's *_new names; the renames below turn those into the real ones.
CREATE TABLE plan_items_new (
    id                INTEGER PRIMARY KEY,
    template_id       INTEGER NOT NULL REFERENCES plan_templates (id),
    kind              TEXT    NOT NULL CHECK (kind IN ('phase', 'milestone', 'block')),
    title             TEXT    NOT NULL,
    start             INTEGER NOT NULL,                       -- working days from the start, from 0
    end               INTEGER NOT NULL,                       -- a phase's last working day; a milestone's = start
    phase_id          INTEGER REFERENCES plan_items_new (id), -- a milestone inside a phase
    position          INTEGER NOT NULL DEFAULT 0,
    block_template_id INTEGER REFERENCES plan_templates (id), -- a block: the template it places
    note_template_id  INTEGER REFERENCES notes (id)           -- a phase's or milestone's text template
);

INSERT INTO plan_items_new (id, template_id, kind, title, start, end, phase_id, position)
    SELECT id, template_id, kind, title, start, end, phase_id, position FROM plan_items;

CREATE TABLE plan_item_tasks_new (
    id          INTEGER PRIMARY KEY,
    item_id     INTEGER NOT NULL REFERENCES plan_items_new (id),
    parent_id   INTEGER REFERENCES plan_item_tasks_new (id),
    title       TEXT    NOT NULL,
    position    INTEGER NOT NULL DEFAULT 0
);

INSERT INTO plan_item_tasks_new (id, item_id, parent_id, title, position)
    SELECT id, item_id, parent_id, title, position FROM plan_item_tasks;

DROP TABLE plan_item_tasks;

DROP TABLE plan_items;

ALTER TABLE plan_items_new RENAME TO plan_items;

ALTER TABLE plan_item_tasks_new RENAME TO plan_item_tasks;
