CREATE TABLE own_ideas (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX own_ideas_owner ON own_ideas (owner_id);

CREATE TABLE own_idea_projects (
  idea_id INTEGER NOT NULL REFERENCES own_ideas (id) ON DELETE CASCADE,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  PRIMARY KEY (idea_id, project_id)
) STRICT;

CREATE INDEX own_idea_projects_project ON own_idea_projects (project_id);

CREATE TABLE plans (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  goal TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX plans_owner ON plans (owner_id);

CREATE TABLE plan_steps (
  id INTEGER PRIMARY KEY,
  plan_id INTEGER NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  period TEXT NOT NULL
) STRICT;

CREATE INDEX plan_steps_plan ON plan_steps (plan_id, position);

CREATE TABLE plan_items (
  id INTEGER PRIMARY KEY,
  step_id INTEGER NOT NULL REFERENCES plan_steps (id) ON DELETE CASCADE,
  idea_id INTEGER REFERENCES own_ideas (id) ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects (id) ON DELETE CASCADE,
  CHECK ((idea_id IS NULL) <> (project_id IS NULL))
) STRICT;

CREATE INDEX plan_items_step ON plan_items (step_id);

CREATE INDEX plan_items_idea ON plan_items (idea_id);

CREATE INDEX plan_items_project ON plan_items (project_id);

CREATE TABLE project_shapes (
  project_id INTEGER PRIMARY KEY REFERENCES projects (id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  scale TEXT NOT NULL,
  reach TEXT NOT NULL,
  purposes TEXT NOT NULL,
  parts TEXT NOT NULL
) STRICT;

CREATE TABLE project_shape_changes (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  changed_at INTEGER NOT NULL
) STRICT;

CREATE INDEX project_shape_changes_project ON project_shape_changes (project_id);
