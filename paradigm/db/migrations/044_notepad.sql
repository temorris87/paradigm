-- The notepad (110-window-layout): one Inbox note that opens beside the app at launch,
-- recorded in special_hubs under role 'notepad' (special_hubs_repo.py, Notepad).
--
-- A CHECK can't be changed in place, so special_hubs is rebuilt with its rows. Nothing points
-- at it, so the old table can be dropped straight away.
CREATE TABLE special_hubs_new (
    role     TEXT    PRIMARY KEY CHECK (role IN ('templates', 'notepad')),
    note_id  INTEGER NOT NULL REFERENCES notes (id)
);

INSERT INTO special_hubs_new (role, note_id) SELECT role, note_id FROM special_hubs;

DROP TABLE special_hubs;

ALTER TABLE special_hubs_new RENAME TO special_hubs;
