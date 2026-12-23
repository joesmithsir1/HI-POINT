CREATE TABLE menu_changes (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES stores (id),
  on_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('lower', 'higher', 'sale-started', 'sale-changed', 'sale-ended', 'new', 'back', 'gone')),
  category TEXT NOT NULL,
  category_order INTEGER NOT NULL,
  brand TEXT NOT NULL,
  product_name TEXT NOT NULL,
  form_weight TEXT NOT NULL,
  cents_before INTEGER,
  cents_now INTEGER,
  list_cents INTEGER NOT NULL,
  hi_pointe_cents INTEGER
) STRICT;

CREATE INDEX menu_changes_store_date ON menu_changes (store_id, on_date);

ALTER TABLE stores ADD COLUMN previous_menu_on TEXT;
