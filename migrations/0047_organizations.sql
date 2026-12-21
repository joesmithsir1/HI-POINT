CREATE TABLE organizations (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('community', 'business', 'publication', 'cannabis', 'government')),
  name TEXT NOT NULL,
  about TEXT NOT NULL,
  place TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  link TEXT NOT NULL,
  source TEXT NOT NULL,
  as_of TEXT NOT NULL,
  updated_at INTEGER,
  updated_by TEXT NOT NULL DEFAULT '',
  removed_at INTEGER
) STRICT;

CREATE INDEX organizations_position ON organizations (position);

CREATE TABLE organization_changes (
  id INTEGER PRIMARY KEY,
  changed_at INTEGER NOT NULL,
  changed_by TEXT NOT NULL,
  account_id INTEGER NOT NULL,
  organization_id INTEGER NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('add', 'edit', 'remove')),
  before TEXT NOT NULL
) STRICT;
