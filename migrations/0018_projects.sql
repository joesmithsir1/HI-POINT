CREATE TABLE projects (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES accounts (id),
  kind TEXT NOT NULL CHECK (kind IN ('event', 'project')),
  title TEXT NOT NULL,
  goal TEXT NOT NULL,
  stage TEXT NOT NULL CHECK (stage IN ('brainstorm', 'plan', 'final')),
  event_date TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  archived_at INTEGER
) STRICT;

CREATE TABLE project_members (
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, account_id)
) STRICT;

CREATE INDEX project_members_account ON project_members (account_id);

CREATE TABLE project_partners (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  organization TEXT NOT NULL,
  role TEXT NOT NULL,
  contact TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX project_partners_project ON project_partners (project_id);

CREATE TABLE project_ideas (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'kept', 'set_aside')),
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX project_ideas_project ON project_ideas (project_id);

CREATE TABLE project_materials (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  path TEXT NOT NULL,
  note TEXT NOT NULL,
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (project_id, item_key)
) STRICT;

CREATE TABLE project_sections (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  heading TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX project_sections_project ON project_sections (project_id, position);

CREATE TABLE project_tasks (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  due_on TEXT NOT NULL,
  done_at INTEGER,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX project_tasks_project ON project_tasks (project_id);
