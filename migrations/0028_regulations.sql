CREATE TABLE regulation_overview (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  overview TEXT NOT NULL,
  citing TEXT NOT NULL,
  as_of TEXT NOT NULL
) STRICT;

CREATE TABLE regulation_areas (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  point TEXT NOT NULL,
  basis TEXT NOT NULL
) STRICT;

CREATE TABLE regulation_topics (
  id INTEGER PRIMARY KEY,
  area_id INTEGER NOT NULL REFERENCES regulation_areas (id),
  slug TEXT NOT NULL,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  point TEXT NOT NULL,
  basis TEXT NOT NULL,
  notes TEXT NOT NULL,
  columns TEXT NOT NULL,
  checkable INTEGER NOT NULL DEFAULT 0,
  UNIQUE (area_id, slug)
) STRICT;

CREATE TABLE regulation_rows (
  id INTEGER PRIMARY KEY,
  topic_id INTEGER NOT NULL REFERENCES regulation_topics (id),
  position INTEGER NOT NULL,
  cells TEXT NOT NULL,
  done_at INTEGER,
  done_by TEXT NOT NULL DEFAULT ''
) STRICT;

CREATE INDEX regulation_rows_topic ON regulation_rows (topic_id, position);

CREATE TABLE regulation_terms (
  position INTEGER PRIMARY KEY,
  term TEXT NOT NULL,
  meaning TEXT NOT NULL,
  cited_as TEXT NOT NULL
) STRICT;
