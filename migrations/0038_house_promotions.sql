CREATE TABLE house_promotions (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('schedule', 'customer', 'rewards', 'bulk', 'program')),
  name TEXT NOT NULL,
  gives TEXT NOT NULL,
  days TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  who TEXT NOT NULL,
  rules TEXT NOT NULL,
  source TEXT NOT NULL,
  as_of TEXT NOT NULL,
  updated_at INTEGER,
  updated_by TEXT NOT NULL DEFAULT '',
  removed_at INTEGER
) STRICT;

CREATE INDEX house_promotions_position ON house_promotions (position);

CREATE TABLE house_promotion_rules (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  rule TEXT NOT NULL,
  source TEXT NOT NULL,
  as_of TEXT NOT NULL
) STRICT;

CREATE TABLE house_promotion_changes (
  id INTEGER PRIMARY KEY,
  changed_at INTEGER NOT NULL,
  changed_by TEXT NOT NULL,
  account_id INTEGER NOT NULL,
  promotion_id INTEGER NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('add', 'edit', 'remove')),
  before TEXT NOT NULL
) STRICT;
