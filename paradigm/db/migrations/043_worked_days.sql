-- The days you worked on something: a note's body (or a meeting's agenda) or a task's title
-- or notes edited on that local day. Only the day is kept: no times, counts or text history.
-- ref_id is notes.id for kind 'note' and tasks.id for kind 'task'; a purge takes the rows.
CREATE TABLE worked_days (
  day    TEXT NOT NULL,
  kind   TEXT NOT NULL CHECK (kind IN ('note', 'task')),
  ref_id INTEGER NOT NULL,
  PRIMARY KEY (day, kind, ref_id)
) WITHOUT ROWID;
CREATE INDEX worked_days_ref ON worked_days (kind, ref_id);
