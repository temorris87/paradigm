-- Sick time and time off dropped on a time of the Week: a time block on one day, from start_min
-- to end_min (minutes after midnight). NULL in both: untimed, a whole day or some hours of each
-- day, as every row before this. A timed row has first = last and start_min < end_min, and its
-- minutes are the working hours it covers (lunch left out).
ALTER TABLE time_off ADD COLUMN start_min INTEGER;
ALTER TABLE time_off ADD COLUMN end_min INTEGER;
