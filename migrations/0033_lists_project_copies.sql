ALTER TABLE projects ADD COLUMN copied_from TEXT NOT NULL DEFAULT '';

CREATE TABLE lists (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('collaborators', 'events')),
  title TEXT NOT NULL,
  copied_from TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX lists_owner ON lists (owner_id);

CREATE TABLE list_items (
  id INTEGER PRIMARY KEY,
  list_id INTEGER NOT NULL REFERENCES lists (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  about TEXT NOT NULL,
  contact TEXT NOT NULL,
  place TEXT NOT NULL,
  held TEXT NOT NULL,
  attendance TEXT NOT NULL,
  audience TEXT NOT NULL,
  link TEXT NOT NULL,
  note TEXT NOT NULL,
  done_at INTEGER,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX list_items_list ON list_items (list_id);
