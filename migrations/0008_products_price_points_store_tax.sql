ALTER TABLE stores ADD COLUMN adult_use_tax_rate REAL NOT NULL DEFAULT 0;
ALTER TABLE stores ADD COLUMN medical_tax_rate REAL NOT NULL DEFAULT 0;
ALTER TABLE stores ADD COLUMN tax_area TEXT NOT NULL DEFAULT '';

UPDATE stores SET adult_use_tax_rate = 0.18679, medical_tax_rate = 0.13679, tax_area = 'St. Louis City'
WHERE name IN ('Hi-Pointe Cannabis', 'CODES (Hampton Avenue)', 'Kind Goods (Hampton Avenue)', 'Good Day Farm (Central West End)');

UPDATE stores SET adult_use_tax_rate = 0.18488, medical_tax_rate = 0.13488, tax_area = 'Richmond Heights'
WHERE name = 'Key Missouri (Richmond Heights)';

UPDATE stores SET adult_use_tax_rate = 0.18488, medical_tax_rate = 0.13488, tax_area = 'Clayton'
WHERE name = 'Good Day Farm (Clayton)';

CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES stores (id),
  captured_on TEXT NOT NULL,
  category TEXT NOT NULL,
  category_order INTEGER NOT NULL,
  form TEXT NOT NULL,
  weight_or_size TEXT NOT NULL,
  extract_tier TEXT NOT NULL,
  flower_grade TEXT NOT NULL,
  brand TEXT NOT NULL,
  product_name TEXT NOT NULL,
  strain_type TEXT NOT NULL,
  thc REAL,
  thc_unit TEXT NOT NULL,
  is_single INTEGER NOT NULL,
  pack_count INTEGER,
  list_cents INTEGER NOT NULL,
  promo_cents INTEGER,
  list_out_the_door_adult_use_cents INTEGER NOT NULL,
  list_out_the_door_medical_cents INTEGER NOT NULL,
  promo_out_the_door_adult_use_cents INTEGER,
  promo_out_the_door_medical_cents INTEGER
) STRICT;

CREATE INDEX products_store_category ON products (store_id, category_order);

CREATE TABLE price_points (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES stores (id),
  captured_on TEXT NOT NULL,
  category TEXT NOT NULL,
  category_order INTEGER NOT NULL,
  form_weight TEXT NOT NULL,
  is_promotional INTEGER NOT NULL,
  price_cents INTEGER NOT NULL,
  product_count INTEGER NOT NULL
) STRICT;

CREATE INDEX price_points_store_category ON price_points (store_id, category_order);
