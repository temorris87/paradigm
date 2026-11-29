-- A phase can be marked done (059-phase-dashboard): the day it was, '' while it is not.
-- Its state on the dashboard (done, late, current, upcoming) is worked out from this and its dates.
ALTER TABLE phases ADD COLUMN done_day TEXT NOT NULL DEFAULT '';
