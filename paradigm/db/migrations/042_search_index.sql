-- Full-text search (103): the words inside note bodies, meetings' agendas and task notes,
-- indexed by trigrams so a word matches inside longer ones (fiscal_per finds fiscal_period).
-- Rows: kind 'note' + field 'body' (ref_id = notes.id), 'meeting' + 'agenda'
-- (ref_id = meetings.note_id), 'task' + 'notes' (ref_id = tasks.id). Empty text has no row.
-- Titles are not indexed. Trash, restore and archive leave the index alone: search_repo.py
-- joins back to notes and tasks and skips what is trashed or removed. The triggers below keep
-- it in step with every write path; purge deletes the rows, so their rows go too.
-- Each row's rowid is ref_id * 4 + 0 (note), 1 (meeting) or 2 (task): a trigger then finds its
-- row by rowid instead of reading the whole table (kind and ref_id are not indexed).
-- Needs SQLite 3.34+ (the trigram tokenizer).
CREATE VIRTUAL TABLE search_text USING fts5(
    text, kind UNINDEXED, ref_id UNINDEXED, field UNINDEXED, tokenize = 'trigram');

INSERT INTO search_text (rowid, text, kind, ref_id, field)
    SELECT id * 4, body, 'note', id, 'body' FROM notes WHERE body <> '';

INSERT INTO search_text (rowid, text, kind, ref_id, field)
    SELECT note_id * 4 + 1, agenda, 'meeting', note_id, 'agenda' FROM meetings WHERE agenda <> '';

INSERT INTO search_text (rowid, text, kind, ref_id, field)
    SELECT id * 4 + 2, notes, 'task', id, 'notes' FROM tasks WHERE notes <> '';

CREATE TRIGGER search_notes_insert AFTER INSERT ON notes WHEN new.body <> '' BEGIN
    INSERT INTO search_text (rowid, text, kind, ref_id, field) VALUES (new.id * 4, new.body, 'note', new.id, 'body');
END;

CREATE TRIGGER search_notes_body AFTER UPDATE OF body ON notes BEGIN
    DELETE FROM search_text WHERE rowid = old.id * 4 + 0;
    INSERT INTO search_text (rowid, text, kind, ref_id, field)
        SELECT new.id * 4, new.body, 'note', new.id, 'body' WHERE new.body <> '';
END;

CREATE TRIGGER search_notes_delete AFTER DELETE ON notes BEGIN
    DELETE FROM search_text WHERE rowid = old.id * 4 + 0;
END;

CREATE TRIGGER search_meetings_insert AFTER INSERT ON meetings WHEN new.agenda <> '' BEGIN
    INSERT INTO search_text (rowid, text, kind, ref_id, field) VALUES (new.note_id * 4 + 1, new.agenda, 'meeting', new.note_id, 'agenda');
END;

CREATE TRIGGER search_meetings_agenda AFTER UPDATE OF agenda ON meetings BEGIN
    DELETE FROM search_text WHERE rowid = old.note_id * 4 + 1;
    INSERT INTO search_text (rowid, text, kind, ref_id, field)
        SELECT new.note_id * 4 + 1, new.agenda, 'meeting', new.note_id, 'agenda' WHERE new.agenda <> '';
END;

CREATE TRIGGER search_meetings_delete AFTER DELETE ON meetings BEGIN
    DELETE FROM search_text WHERE rowid = old.note_id * 4 + 1;
END;

CREATE TRIGGER search_tasks_insert AFTER INSERT ON tasks WHEN new.notes <> '' BEGIN
    INSERT INTO search_text (rowid, text, kind, ref_id, field) VALUES (new.id * 4 + 2, new.notes, 'task', new.id, 'notes');
END;

CREATE TRIGGER search_tasks_notes AFTER UPDATE OF notes ON tasks BEGIN
    DELETE FROM search_text WHERE rowid = old.id * 4 + 2;
    INSERT INTO search_text (rowid, text, kind, ref_id, field)
        SELECT new.id * 4 + 2, new.notes, 'task', new.id, 'notes' WHERE new.notes <> '';
END;

CREATE TRIGGER search_tasks_delete AFTER DELETE ON tasks BEGIN
    DELETE FROM search_text WHERE rowid = old.id * 4 + 2;
END;
