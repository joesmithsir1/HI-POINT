CREATE TABLE flower_strains (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES stores (id),
  captured_on TEXT NOT NULL,
  strain TEXT NOT NULL,
  listings INTEGER NOT NULL
) STRICT;

CREATE INDEX flower_strains_store ON flower_strains (store_id);

CREATE TABLE head_to_head_categories (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES stores (id),
  captured_on TEXT NOT NULL,
  category TEXT NOT NULL,
  category_order INTEGER NOT NULL,
  shared_products INTEGER NOT NULL,
  hi_pointe_lower INTEGER NOT NULL,
  same_price INTEGER NOT NULL,
  competitor_lower INTEGER NOT NULL
) STRICT;

CREATE TABLE lower_priced_products (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES stores (id),
  captured_on TEXT NOT NULL,
  category TEXT NOT NULL,
  category_order INTEGER NOT NULL,
  brand TEXT NOT NULL,
  form_weight TEXT NOT NULL,
  hi_pointe_list_cents INTEGER NOT NULL,
  competitor_list_cents INTEGER NOT NULL
) STRICT;

CREATE TABLE review_months (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES stores (id),
  month TEXT NOT NULL,
  reviews_to_date INTEGER NOT NULL,
  rating_to_date REAL NOT NULL
) STRICT;

CREATE INDEX review_months_store ON review_months (store_id, month);

CREATE TABLE cultivation_brands (
  brand TEXT PRIMARY KEY
) STRICT;

INSERT INTO cultivation_brands (brand) VALUES ('Lush Gardens');
