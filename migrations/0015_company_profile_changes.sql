ALTER TABLE company_items ADD COLUMN updated_at INTEGER;
ALTER TABLE company_items ADD COLUMN updated_by TEXT NOT NULL DEFAULT '';
ALTER TABLE company_items ADD COLUMN removed_at INTEGER;
ALTER TABLE company_chapters ADD COLUMN updated_at INTEGER;
ALTER TABLE company_chapters ADD COLUMN updated_by TEXT NOT NULL DEFAULT '';

CREATE TABLE company_changes (
  id INTEGER PRIMARY KEY,
  changed_at INTEGER NOT NULL,
  changed_by TEXT NOT NULL,
  account_id INTEGER NOT NULL,
  target TEXT NOT NULL CHECK (target IN ('chapter', 'item')),
  target_id INTEGER NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('add', 'edit', 'remove')),
  before TEXT NOT NULL
) STRICT;

CREATE INDEX company_changes_target ON company_changes (target, target_id, changed_at);
