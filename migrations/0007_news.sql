CREATE TABLE news_items (
  id INTEGER PRIMARY KEY,
  source_id TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('national', 'missouri')),
  title TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  published_at INTEGER NOT NULL,
  first_seen_at INTEGER NOT NULL
) STRICT;

CREATE INDEX news_items_scope_published_at ON news_items (scope, published_at);

CREATE TABLE news_checks (
  source_id TEXT PRIMARY KEY,
  attempted_at INTEGER NOT NULL,
  ok INTEGER NOT NULL,
  items_found INTEGER NOT NULL,
  error TEXT NOT NULL
) STRICT, WITHOUT ROWID;
