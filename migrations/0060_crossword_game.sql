CREATE TABLE crossword_games (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  theme TEXT NOT NULL,
  rules TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  closed_at INTEGER
) STRICT;

CREATE TABLE crossword_boards (
  id INTEGER PRIMARY KEY,
  game_id INTEGER NOT NULL REFERENCES crossword_games(id) ON DELETE CASCADE,
  lines TEXT NOT NULL,
  player TEXT NOT NULL,
  added_by TEXT NOT NULL,
  added_at INTEGER NOT NULL
) STRICT;

CREATE INDEX crossword_boards_game ON crossword_boards (game_id, added_at);

INSERT INTO crossword_games (id, title, theme, rules, created_by, created_at) VALUES
  (1, 'The Hi-Pointe crossword', '', '{"maxLetters":null,"minWords":null,"maxWords":null,"noRepeatWords":false,"noRepeatLetters":false,"rhyme":"none"}', 'Hi-Pointe', 1797840000);

INSERT INTO crossword_boards (game_id, lines, player, added_by, added_at) VALUES
  (1, '[{"text":"technically","at":3},{"text":"the highest","at":5},{"text":"pointe","at":0},{"text":"in st louis...","at":7},{"text":"its","at":0},{"text":"not","at":0},{"text":"a contest...","at":5},{"text":"but we win","at":5}]', '', 'Hi-Pointe', 1797840000);
