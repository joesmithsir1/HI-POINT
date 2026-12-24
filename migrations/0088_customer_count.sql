ALTER TABLE accounts ADD COLUMN counts_only INTEGER NOT NULL DEFAULT 0 CHECK (counts_only IN (0, 1));

CREATE TABLE customer_counts (
  on_date TEXT NOT NULL,
  used TEXT NOT NULL CHECK (used IN ('first', 'under-1', '1-to-5', 'over-5')),
  first_visit INTEGER NOT NULL CHECK (first_visit IN (0, 1)),
  bought TEXT NOT NULL,
  heard TEXT NOT NULL,
  people INTEGER NOT NULL CHECK (people > 0),
  PRIMARY KEY (on_date, used, first_visit, bought, heard)
) STRICT, WITHOUT ROWID;
