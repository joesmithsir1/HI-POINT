CREATE TABLE teams (
  id INTEGER PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sport TEXT NOT NULL CHECK (sport IN ('baseball', 'hockey', 'soccer')),
  league TEXT NOT NULL,
  venue TEXT NOT NULL,
  season TEXT NOT NULL,
  schedule_basis TEXT NOT NULL,
  schedule_url TEXT NOT NULL,
  standings_title TEXT NOT NULL,
  standings_read_on TEXT NOT NULL,
  standings_basis TEXT NOT NULL,
  ranked_by TEXT NOT NULL CHECK (ranked_by IN ('points', 'wins')),
  extra_label TEXT NOT NULL
) STRICT;

CREATE TABLE team_games (
  id INTEGER PRIMARY KEY,
  team_id INTEGER NOT NULL REFERENCES teams (id),
  on_date TEXT NOT NULL,
  at_time TEXT,
  opponent TEXT NOT NULL,
  home INTEGER NOT NULL CHECK (home IN (0, 1)),
  team_score INTEGER,
  opponent_score INTEGER,
  UNIQUE (team_id, on_date, opponent)
) STRICT;

CREATE INDEX team_games_on_date ON team_games (on_date);

CREATE TABLE team_standings (
  id INTEGER PRIMARY KEY,
  team_id INTEGER NOT NULL REFERENCES teams (id),
  position INTEGER NOT NULL,
  club TEXT NOT NULL,
  is_team INTEGER NOT NULL CHECK (is_team IN (0, 1)),
  wins INTEGER NOT NULL,
  losses INTEGER NOT NULL,
  extra INTEGER,
  points INTEGER,
  UNIQUE (team_id, position)
) STRICT;
