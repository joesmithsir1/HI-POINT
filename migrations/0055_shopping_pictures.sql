CREATE TABLE project_shopping (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  price_cents INTEGER,
  quantity INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  bought_at INTEGER,
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX project_shopping_project ON project_shopping (project_id);

CREATE TABLE pictures (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX pictures_owner ON pictures (owner_id);

CREATE TABLE project_panels_next (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'tasks', 'ideas', 'materials', 'material', 'partners', 'shopping', 'picture')),
  ref_key TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  col INTEGER NOT NULL,
  row INTEGER NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

INSERT INTO project_panels_next (id, project_id, kind, ref_key, title, body, col, row, width, height, created_at)
SELECT id, project_id, kind, ref_key, title, body, col, row, width, height, created_at FROM project_panels;

DROP TABLE project_panels;

ALTER TABLE project_panels_next RENAME TO project_panels;

CREATE INDEX project_panels_project ON project_panels (project_id);
