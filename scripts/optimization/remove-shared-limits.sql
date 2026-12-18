-- One-time migration for the original US pilot. Do not run on a fresh schema.
DROP TRIGGER phl_grant_limit;
DROP TRIGGER phl_quarantine;
CREATE TRIGGER phl_quarantine AFTER INSERT ON phl_snapshot
BEGIN
  SELECT RAISE(ABORT,'snapshot limit') WHERE (SELECT COUNT(*) FROM phl_snapshot WHERE visitor = NEW.visitor) > 100;
  UPDATE phl_snapshot SET disputed = 1
  WHERE (journey = NEW.journey OR handoff = NEW.handoff OR digest = NEW.digest)
    AND EXISTS (SELECT 1 FROM phl_snapshot
      WHERE (journey = NEW.journey OR handoff = NEW.handoff OR digest = NEW.digest)
        AND snapshot <> NEW.snapshot);
END;
