CREATE TABLE idea_cards (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  theme TEXT NOT NULL,
  title TEXT NOT NULL,
  idea TEXT NOT NULL,
  basis TEXT NOT NULL DEFAULT '',
  rule TEXT NOT NULL DEFAULT '',
  path TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL DEFAULT '',
  added_by TEXT,
  created_at INTEGER,
  set_aside_at INTEGER
) STRICT;
