CREATE TABLE team_games_read (
  id INTEGER PRIMARY KEY,
  team_id INTEGER NOT NULL REFERENCES teams (id),
  game_key TEXT NOT NULL,
  on_date TEXT NOT NULL,
  at_time TEXT,
  opponent TEXT NOT NULL,
  home INTEGER NOT NULL CHECK (home IN (0, 1)),
  team_score INTEGER,
  opponent_score INTEGER,
  UNIQUE (team_id, game_key)
) STRICT;

INSERT INTO team_games_read (id, team_id, game_key, on_date, at_time, opponent, home, team_score, opponent_score)
  SELECT id, team_id, 'loaded-' || id, on_date, at_time, opponent, home, team_score, opponent_score FROM team_games;

DROP TABLE team_games;

ALTER TABLE team_games_read RENAME TO team_games;

CREATE INDEX team_games_on_date ON team_games (on_date);

ALTER TABLE teams ADD COLUMN season_keys TEXT NOT NULL DEFAULT '';

CREATE TABLE scheduled_reads (
  job TEXT PRIMARY KEY,
  last_ok_on TEXT,
  last_ok_at INTEGER,
  last_tried_at INTEGER,
  last_error TEXT NOT NULL DEFAULT ''
) STRICT;
