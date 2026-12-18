-- Daily counts of page requests from named AI agents and search crawlers
-- (functions/_middleware.js). Keeps the bot's name, never the raw user agent,
-- the caller's IP or the query string. Rows older than 180 days are deleted by
-- the middleware.
CREATE TABLE IF NOT EXISTS agent_visit_daily (
  day TEXT NOT NULL,
  bot TEXT NOT NULL,
  operator TEXT NOT NULL,
  purpose TEXT NOT NULL,
  path TEXT NOT NULL,
  kind TEXT NOT NULL,
  status INTEGER NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  first_at TEXT NOT NULL,
  last_at TEXT NOT NULL,
  PRIMARY KEY (day, bot, path, status)
);
CREATE INDEX IF NOT EXISTS agent_visit_daily_day ON agent_visit_daily (day);
