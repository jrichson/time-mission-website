-- Operator approval US-ROLLER-20261228-14D. Run once after verifying the US release.
UPDATE phl_run
SET extended_until=1799817217, purge_at=1799890744
WHERE id=1 AND starts=1797398017 AND ends=1798607617 AND purge_at=1798681144
  AND extended_until IS NULL AND stopped=0 AND unixepoch() < ends;
