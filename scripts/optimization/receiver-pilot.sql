-- Isolated Philadelphia D1, never the forms database.
-- Epoch seconds, one run per database. Empty tables authorize nothing.
CREATE TABLE phl_run (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  approval TEXT NOT NULL UNIQUE CHECK (length(trim(approval)) BETWEEN 1 AND 100),
  starts INTEGER NOT NULL,
  ends INTEGER NOT NULL CHECK (ends > starts AND ends - starts <= 14 * 86400),
  purge_at INTEGER NOT NULL CHECK (purge_at >= ends),
  stopped INTEGER NOT NULL DEFAULT 1 CHECK (stopped IN (0, 1))
) STRICT;

-- Server issues grants only for the enabled US policy and run.
CREATE TABLE phl_grant (
  visitor TEXT PRIMARY KEY NOT NULL,
  approval TEXT NOT NULL REFERENCES phl_run(approval) ON DELETE CASCADE,
  proof_hash TEXT NOT NULL UNIQUE CHECK (length(proof_hash) = 64),
  granted_at INTEGER NOT NULL,
  expires INTEGER NOT NULL CHECK (expires > granted_at)
) STRICT;

-- Bound stored volume even if a non-browser client impersonates a page.
CREATE TRIGGER phl_grant_limit AFTER INSERT ON phl_grant WHEN NEW.rowid > 75000
BEGIN
  SELECT RAISE(ABORT,'grant limit');
END;

CREATE VIEW phl_active AS
-- Returning browsers keep their original expiration. Reject pre-restart page loads.
SELECT visitor, proof_hash, max(granted_at, starts) AS granted_at
FROM phl_grant JOIN phl_run USING (approval)
WHERE stopped = 0 AND starts <= unixepoch() AND granted_at <= unixepoch()
  AND unixepoch() < expires AND expires <= ends;

CREATE TABLE phl_snapshot (
  snapshot TEXT PRIMARY KEY NOT NULL,
  visitor TEXT GENERATED ALWAYS AS (json_extract(snapshot, '$.visitor')) NOT NULL
    REFERENCES phl_grant(visitor) ON DELETE CASCADE,
  journey TEXT GENERATED ALWAYS AS (json_extract(snapshot, '$.journey')) NOT NULL,
  handoff TEXT GENERATED ALWAYS AS (json_extract(snapshot, '$.handoff')),
  digest TEXT GENERATED ALWAYS AS (json_extract(snapshot, '$.digest')),
  received INTEGER NOT NULL DEFAULT (unixepoch()),
  disputed INTEGER NOT NULL DEFAULT 0 CHECK (disputed IN (0, 1))
);

CREATE INDEX phl_visitor ON phl_snapshot(visitor);

CREATE INDEX phl_journey ON phl_snapshot(journey);

CREATE INDEX phl_handoff ON phl_snapshot(handoff) WHERE handoff IS NOT NULL;

CREATE INDEX phl_digest ON phl_snapshot(digest) WHERE digest IS NOT NULL;

-- Mark both sides permanently. Withdrawal must never resurrect a disputed claim.
CREATE TRIGGER phl_quarantine AFTER INSERT ON phl_snapshot
BEGIN
  SELECT RAISE(ABORT,'snapshot limit') WHERE NEW.rowid > 150000 OR
    (SELECT COUNT(*) FROM phl_snapshot WHERE visitor = NEW.visitor) > 100;
  UPDATE phl_snapshot SET disputed = 1
  WHERE (journey = NEW.journey OR handoff = NEW.handoff OR digest = NEW.digest)
    AND EXISTS (SELECT 1 FROM phl_snapshot
      WHERE (journey = NEW.journey OR handoff = NEW.handoff OR digest = NEW.digest)
        AND snapshot <> NEW.snapshot);
END;

-- Read full sets including disputed rows for quality checks. Only pass undisputed rows
-- to passive.paths after separately accounting for disputes and consent withdrawals.
CREATE VIEW phl_review AS
SELECT snapshot, received, disputed FROM phl_snapshot JOIN phl_grant USING (visitor)
JOIN phl_run USING (approval)
WHERE received >= starts AND received < ends AND unixepoch() < purge_at AND stopped = 0;
