CREATE TABLE review_reads (
  store_id INTEGER PRIMARY KEY REFERENCES stores (id),
  through_on TEXT NOT NULL,
  reviews_read INTEGER NOT NULL,
  positive INTEGER NOT NULL,
  negative INTEGER NOT NULL,
  naming_staff INTEGER NOT NULL,
  praised_most TEXT NOT NULL,
  complained_most TEXT NOT NULL,
  lead TEXT NOT NULL
) STRICT;

CREATE TABLE review_points (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES stores (id),
  tone TEXT NOT NULL CHECK (tone IN ('praise', 'complaint')),
  position INTEGER NOT NULL,
  subject TEXT NOT NULL,
  mentions INTEGER,
  detail TEXT NOT NULL
) STRICT;

CREATE INDEX review_points_store ON review_points (store_id, tone, position);

CREATE TABLE review_examples (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES stores (id),
  tone TEXT NOT NULL CHECK (tone IN ('praise', 'complaint')),
  position INTEGER NOT NULL,
  summary TEXT NOT NULL,
  excerpt TEXT NOT NULL
) STRICT;

CREATE INDEX review_examples_store ON review_examples (store_id, tone, position);

CREATE TABLE review_findings (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('all', 'differs')),
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL
) STRICT;
