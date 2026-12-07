-- One row per agent site search (/.well-known/search). Stores the agent name
-- read from the user agent, never the raw user agent or the caller's IP. The
-- query is kept with email addresses and long digit runs removed. Rows older
-- than 180 days are deleted by the search function.
CREATE TABLE IF NOT EXISTS agent_search_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  day TEXT NOT NULL,
  agent TEXT NOT NULL,
  method TEXT NOT NULL,
  query TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT '',
  result_count INTEGER NOT NULL,
  top_path TEXT NOT NULL DEFAULT '',
  keyword_matches INTEGER NOT NULL,
  best_similarity REAL
);
CREATE INDEX IF NOT EXISTS agent_search_log_day ON agent_search_log (day);
