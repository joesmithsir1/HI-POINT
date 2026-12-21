ALTER TABLE project_tasks ADD COLUMN state TEXT NOT NULL DEFAULT 'not_started' CHECK (state IN ('not_started', 'in_progress', 'waiting'));

ALTER TABLE projects ADD COLUMN budget_cents INTEGER;

CREATE TABLE project_milestones (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  on_date TEXT NOT NULL,
  done_at INTEGER,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX project_milestones_project ON project_milestones (project_id);

CREATE TABLE project_costs (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  paid_at INTEGER,
  note TEXT NOT NULL,
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX project_costs_project ON project_costs (project_id);

CREATE TABLE project_panels_next (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'tasks', 'ideas', 'materials', 'material', 'partners', 'shopping', 'picture', 'timeline', 'budget')),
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
