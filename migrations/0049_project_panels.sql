CREATE TABLE project_panels (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'tasks', 'ideas', 'materials', 'material', 'partners')),
  ref_key TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  col INTEGER NOT NULL,
  row INTEGER NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX project_panels_project ON project_panels (project_id);

ALTER TABLE projects ADD COLUMN copy_seen_at INTEGER;

UPDATE projects SET copy_seen_at = created_at WHERE copied_from <> '';
