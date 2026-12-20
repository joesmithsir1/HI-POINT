CREATE TABLE facts (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL,
  category TEXT NOT NULL,
  path TEXT NOT NULL,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  basis TEXT NOT NULL
) STRICT;

CREATE TABLE pins (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  path TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  done_at INTEGER,
  UNIQUE (account_id, item_key)
) STRICT;

CREATE TABLE todos (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  done_at INTEGER
) STRICT;

CREATE INDEX todos_account_id ON todos (account_id);
