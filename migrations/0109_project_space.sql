CREATE TABLE project_spots (
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  spot INTEGER NOT NULL CHECK (spot > 0),
  kind TEXT NOT NULL CHECK (kind IN ('who', 'where', 'do', 'promotion', 'hear', 'cost', 'other')),
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (project_id, spot)
) STRICT;

CREATE TABLE project_things (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  spot INTEGER,
  kind TEXT NOT NULL CHECK (kind IN ('material', 'picture', 'words')),
  ref_key TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX project_things_project ON project_things (project_id);

CREATE INDEX project_things_ref ON project_things (ref_key);

CREATE UNIQUE INDEX project_things_once ON project_things (project_id, kind, ref_key) WHERE ref_key <> '';

INSERT INTO project_spots (project_id, spot, kind, name, position)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column1 FROM projects, (VALUES
    (1, 'who', 'Who'), (2, 'where', 'Where'), (3, 'do', 'What we do'), (4, 'promotion', 'Promotion'), (5, 'hear', 'How people hear'), (6, 'cost', 'What it costs')) AS seed;

INSERT INTO project_spots (project_id, spot, kind, name, position)
  SELECT project_shapes.project_id, 7 + part.key, 'other', part.value, 7 + part.key FROM project_shapes, json_each(project_shapes.parts) AS part
  WHERE part.value NOT IN ('Artists', 'Another business', 'Our staff', 'Our customers', 'A public event', 'Something free or discounted', 'Press and social media');
