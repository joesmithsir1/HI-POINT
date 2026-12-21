CREATE TABLE scenarios (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  situation TEXT NOT NULL,
  factors TEXT NOT NULL,
  notes TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX scenarios_owner ON scenarios (owner_id);

CREATE TABLE scenario_items (
  id INTEGER PRIMARY KEY,
  scenario_id INTEGER NOT NULL REFERENCES scenarios (id) ON DELETE CASCADE,
  list TEXT NOT NULL CHECK (list IN ('practice', 'documents', 'questions')),
  text TEXT NOT NULL,
  done_at INTEGER,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX scenario_items_scenario ON scenario_items (scenario_id);
