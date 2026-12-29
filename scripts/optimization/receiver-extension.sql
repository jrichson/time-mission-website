-- One-time, inert migration. A separate operator update sets the approved deadline.
ALTER TABLE phl_run ADD COLUMN extended_until INTEGER
  CHECK (extended_until IS NULL OR
    (extended_until > ends AND extended_until <= ends + 14 * 86400 AND extended_until <= purge_at));

CREATE VIEW phl_window AS
SELECT id, approval, starts, ends AS original_end, coalesce(extended_until, ends) AS ends, purge_at, stopped
FROM phl_run;

DROP VIEW phl_active;

-- Only full-window grants carry forward. Never renew an earlier or interrupted grant.
CREATE VIEW phl_active AS
SELECT visitor, proof_hash, max(granted_at, starts) AS granted_at,
       CASE WHEN expires = original_end THEN ends ELSE expires END AS valid_until
FROM phl_grant JOIN phl_window USING (approval)
WHERE stopped = 0 AND starts <= unixepoch() AND granted_at <= unixepoch()
  AND unixepoch() < valid_until AND valid_until <= ends;

DROP VIEW phl_review;

CREATE VIEW phl_review AS
SELECT snapshot, received, disputed FROM phl_snapshot JOIN phl_grant USING (visitor)
JOIN phl_window USING (approval)
WHERE received >= starts AND received < ends AND unixepoch() < purge_at AND stopped = 0;
