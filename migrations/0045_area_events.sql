CREATE TABLE area_events (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  held TEXT NOT NULL,
  starts_on TEXT NOT NULL,
  ends_on TEXT NOT NULL,
  place TEXT NOT NULL,
  attendance TEXT NOT NULL,
  audience TEXT NOT NULL,
  about TEXT NOT NULL,
  organizer TEXT NOT NULL,
  cost TEXT NOT NULL,
  link TEXT NOT NULL,
  source TEXT NOT NULL,
  as_of TEXT NOT NULL,
  updated_at INTEGER,
  updated_by TEXT NOT NULL DEFAULT '',
  removed_at INTEGER
) STRICT;

CREATE INDEX area_events_position ON area_events (position);

CREATE TABLE area_event_changes (
  id INTEGER PRIMARY KEY,
  changed_at INTEGER NOT NULL,
  changed_by TEXT NOT NULL,
  account_id INTEGER NOT NULL,
  event_id INTEGER NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('add', 'edit', 'remove')),
  before TEXT NOT NULL
) STRICT;
