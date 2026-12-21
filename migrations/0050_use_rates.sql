CREATE TABLE use_rate_source (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  survey_year INTEGER NOT NULL,
  published_on TEXT NOT NULL,
  covers TEXT NOT NULL,
  url TEXT NOT NULL
) STRICT;

CREATE TABLE use_rates (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('all', 'age', 'sex', 'education', 'race')),
  label TEXT NOT NULL UNIQUE,
  current_use REAL NOT NULL,
  daily_use REAL NOT NULL,
  smoke REAL NOT NULL,
  eat REAL NOT NULL,
  vape REAL NOT NULL,
  dab REAL NOT NULL
) STRICT;
