-- Operator maintenance on the isolated pilot database. Keep the run approval for audit.
DELETE FROM phl_grant
WHERE approval IN (SELECT approval FROM phl_run WHERE unixepoch() >= purge_at);
