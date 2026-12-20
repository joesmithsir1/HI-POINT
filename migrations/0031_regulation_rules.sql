CREATE TABLE regulation_rule_source (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  published_on TEXT NOT NULL,
  effective_on TEXT NOT NULL,
  url TEXT NOT NULL
) STRICT;

CREATE TABLE regulation_rules (
  number TEXT PRIMARY KEY,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  purpose TEXT NOT NULL,
  authority TEXT NOT NULL,
  page INTEGER NOT NULL
) STRICT;

CREATE TABLE regulation_rule_blocks (
  id INTEGER PRIMARY KEY,
  rule TEXT NOT NULL REFERENCES regulation_rules (number),
  position INTEGER NOT NULL,
  level INTEGER NOT NULL,
  cite TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('text', 'note', 'table')),
  text TEXT NOT NULL,
  page INTEGER NOT NULL
) STRICT;

CREATE INDEX regulation_rule_blocks_rule ON regulation_rule_blocks (rule, position);
