CREATE TABLE store_sales (
  month TEXT PRIMARY KEY CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  dollars INTEGER NOT NULL CHECK (dollars > 0),
  entered_by TEXT NOT NULL,
  entered_at INTEGER NOT NULL
) STRICT;
