CREATE TABLE traffic_basis (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  count_year INTEGER NOT NULL,
  source TEXT NOT NULL,
  read_on TEXT NOT NULL
) STRICT;

CREATE TABLE traffic_counts (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('highway', 'ramp', 'street')),
  road TEXT NOT NULL,
  stretch TEXT NOT NULL,
  miles_from_store REAL NOT NULL,
  passes_store INTEGER NOT NULL,
  vehicles_per_day INTEGER NOT NULL,
  first_direction TEXT NOT NULL,
  first_count INTEGER NOT NULL,
  second_direction TEXT NOT NULL,
  second_count INTEGER
) STRICT;

CREATE INDEX traffic_counts_position ON traffic_counts (position);
