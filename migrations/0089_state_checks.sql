CREATE TABLE license_changes (
  id INTEGER PRIMARY KEY,
  on_date TEXT NOT NULL,
  license TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('new', 'moved', 'renamed', 'gone', 'back')),
  name TEXT NOT NULL,
  place TEXT NOT NULL,
  in_area INTEGER NOT NULL CHECK (in_area IN (0, 1)),
  before TEXT NOT NULL,
  now TEXT NOT NULL
) STRICT;

ALTER TABLE area_dispensaries ADD COLUMN off_state_map_on TEXT;

CREATE TABLE state_documents (
  link TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  first_seen_on TEXT NOT NULL,
  is_first_read INTEGER NOT NULL CHECK (is_first_read IN (0, 1)),
  gone_on TEXT
) STRICT, WITHOUT ROWID;

CREATE TABLE state_rules (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  effective_on TEXT NOT NULL,
  link TEXT NOT NULL,
  draft TEXT NOT NULL,
  proposed TEXT NOT NULL,
  read_on TEXT NOT NULL
) STRICT;
