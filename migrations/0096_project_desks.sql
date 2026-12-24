CREATE TABLE project_panels_next (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'plan', 'tasks', 'ideas', 'materials', 'material', 'partners', 'shopping', 'picture', 'timeline', 'budget')),
  ref_key TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  col INTEGER NOT NULL,
  row INTEGER NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  x INTEGER NOT NULL DEFAULT 0,
  y INTEGER NOT NULL DEFAULT 0,
  w INTEGER NOT NULL DEFAULT 360,
  h INTEGER NOT NULL DEFAULT 240,
  z INTEGER NOT NULL DEFAULT 0
) STRICT;

INSERT INTO project_panels_next (id, project_id, kind, ref_key, title, body, col, row, width, height, created_at, x, y, w, h, z)
SELECT id, project_id, kind, ref_key, title, body, col, row, width, height, created_at, x, y, w, h, z FROM project_panels;

DROP TABLE project_panels;

ALTER TABLE project_panels_next RENAME TO project_panels;

CREATE INDEX project_panels_project ON project_panels (project_id);

INSERT INTO project_panels (project_id, kind, ref_key, title, body, col, row, width, height, x, y, w, h, z, created_at)
  SELECT projects.id, seed.column1, '', '', '', seed.column2, seed.column3, seed.column4, seed.column5, seed.column6, seed.column7, seed.column8, seed.column9, seed.column10, projects.updated_at
  FROM projects, (VALUES
    ('plan', 1, 1, 6, 15, 24, 24, 480, 720, 1),
    ('timeline', 7, 1, 6, 6, 520, 24, 632, 300, 2),
    ('tasks', 7, 7, 6, 9, 520, 340, 632, 404, 3),
    ('ideas', 1, 16, 4, 10, 24, 760, 366, 480, 4),
    ('materials', 5, 16, 4, 10, 406, 760, 366, 480, 5),
    ('partners', 9, 16, 4, 10, 788, 760, 364, 480, 6)) AS seed
  WHERE projects.id NOT IN (SELECT project_id FROM project_panels)
    AND (EXISTS (SELECT 1 FROM project_sections WHERE project_id = projects.id) OR EXISTS (SELECT 1 FROM project_tasks WHERE project_id = projects.id))
    AND (seed.column1 <> 'materials' OR EXISTS (SELECT 1 FROM project_materials WHERE project_id = projects.id))
    AND (seed.column1 <> 'partners' OR EXISTS (SELECT 1 FROM project_partners WHERE project_id = projects.id));
