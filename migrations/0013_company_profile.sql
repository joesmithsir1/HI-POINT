CREATE TABLE company_chapters (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  point TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('facts', 'timeline')),
  as_of TEXT NOT NULL
) STRICT;

CREATE TABLE company_items (
  id INTEGER PRIMARY KEY,
  chapter_id INTEGER NOT NULL REFERENCES company_chapters (id),
  position INTEGER NOT NULL,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  detail TEXT NOT NULL,
  source TEXT NOT NULL,
  happened_on TEXT NOT NULL,
  headline INTEGER NOT NULL,
  rows_title TEXT NOT NULL
) STRICT;

CREATE INDEX company_items_chapter ON company_items (chapter_id, position);

CREATE TABLE company_item_rows (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES company_items (id),
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  place TEXT NOT NULL,
  note TEXT NOT NULL
) STRICT;

CREATE INDEX company_item_rows_item ON company_item_rows (item_id, position);
