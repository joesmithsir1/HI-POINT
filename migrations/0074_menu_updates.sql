ALTER TABLE stores ADD COLUMN feed_key TEXT;

UPDATE stores SET feed_key = 'hi-pointe' WHERE name = 'Hi-Pointe Cannabis';
UPDATE stores SET feed_key = 'codes-hampton' WHERE name = 'CODES (Hampton Avenue)';
UPDATE stores SET feed_key = 'key-richmond-heights' WHERE name = 'Key Missouri (Richmond Heights)';
UPDATE stores SET feed_key = 'kind-goods-hampton' WHERE name = 'Kind Goods (Hampton Avenue)';
UPDATE stores SET feed_key = 'good-day-farm-clayton' WHERE name = 'Good Day Farm (Clayton)';
UPDATE stores SET feed_key = 'good-day-farm-cwe' WHERE name = 'Good Day Farm (Central West End)';

CREATE UNIQUE INDEX stores_feed_key ON stores (feed_key);

ALTER TABLE products ADD COLUMN listing_key TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN form_weight TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN infused INTEGER;
ALTER TABLE products ADD COLUMN on_promotion INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN weight_agrees INTEGER NOT NULL DEFAULT 1;

UPDATE products SET on_promotion = 1 WHERE promo_cents IS NOT NULL;

UPDATE products SET extract_tier = 'Liquid diamond' WHERE category = 'Vape' AND product_name LIKE '%diamond%';

UPDATE products SET weight_agrees = 0 WHERE category IN ('Vape', 'Concentrates') AND is_single = 1 AND (
  (weight_or_size = '0.5 g' AND product_name LIKE '% 1g') OR (weight_or_size = '1 g' AND product_name LIKE '% 2g')
);

ALTER TABLE promotions ADD COLUMN on_promotion INTEGER NOT NULL DEFAULT 1;

UPDATE promotions SET form_weight = REPLACE(REPLACE(REPLACE(form_weight, 'Live resin', 'Liquid diamond'), 'Cured resin', 'Liquid diamond'), 'Distillate', 'Liquid diamond')
WHERE category = 'Vape' AND product_name LIKE '%diamond%';

DELETE FROM price_points WHERE category = 'Vape';

INSERT INTO price_points (store_id, captured_on, category, category_order, form_weight, is_promotional, price_cents, product_count)
SELECT store_id, captured_on, category, category_order, REPLACE(form, ' (including pods)', '') || ', ' || extract_tier || ', ' || weight_or_size, 0, list_cents, COUNT(*)
FROM products WHERE category = 'Vape' AND is_single = 1 GROUP BY store_id, captured_on, category, category_order, form, extract_tier, weight_or_size, list_cents;

INSERT INTO price_points (store_id, captured_on, category, category_order, form_weight, is_promotional, price_cents, product_count)
SELECT store_id, captured_on, category, category_order, REPLACE(form, ' (including pods)', '') || ', ' || extract_tier || ', ' || weight_or_size, 1, promo_cents, COUNT(*)
FROM products WHERE category = 'Vape' AND is_single = 1 AND promo_cents IS NOT NULL GROUP BY store_id, captured_on, category, category_order, form, extract_tier, weight_or_size, promo_cents;

DELETE FROM lower_priced_products WHERE category = 'Vape';

INSERT INTO lower_priced_products (store_id, captured_on, category, category_order, brand, form_weight, hi_pointe_list_cents, competitor_list_cents)
WITH lowest AS (
  SELECT store_id, captured_on, category, category_order, LOWER(brand) AS brand_key, MIN(brand) AS brand, REPLACE(form, ' (including pods)', '') || ', ' || extract_tier || ', ' || weight_or_size AS label, MIN(list_cents) AS cents
  FROM products WHERE category = 'Vape' AND is_single = 1 AND weight_agrees = 1 AND TRIM(brand) <> '' GROUP BY store_id, captured_on, category, category_order, LOWER(brand), form, extract_tier, weight_or_size
)
SELECT theirs.store_id, theirs.captured_on, theirs.category, theirs.category_order, ours.brand, ours.label, ours.cents, theirs.cents
FROM lowest AS ours JOIN lowest AS theirs ON theirs.brand_key = ours.brand_key AND theirs.label = ours.label
WHERE ours.store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) AND theirs.store_id <> ours.store_id AND ours.cents - theirs.cents > 100;

DELETE FROM head_to_head_categories WHERE category = 'Vape';

INSERT INTO head_to_head_categories (store_id, captured_on, category, category_order, shared_products, hi_pointe_lower, same_price, competitor_lower)
WITH lowest AS (
  SELECT store_id, captured_on, category, category_order, LOWER(brand) AS brand_key, REPLACE(form, ' (including pods)', '') || ', ' || extract_tier || ', ' || weight_or_size AS label, MIN(list_cents) AS cents
  FROM products WHERE category = 'Vape' AND is_single = 1 AND weight_agrees = 1 AND TRIM(brand) <> '' GROUP BY store_id, captured_on, category, category_order, LOWER(brand), form, extract_tier, weight_or_size
)
SELECT theirs.store_id, theirs.captured_on, theirs.category, theirs.category_order, COUNT(*), SUM(theirs.cents - ours.cents > 100), SUM(ABS(theirs.cents - ours.cents) <= 100), SUM(ours.cents - theirs.cents > 100)
FROM lowest AS ours JOIN lowest AS theirs ON theirs.brand_key = ours.brand_key AND theirs.label = ours.label
WHERE ours.store_id = (SELECT id FROM stores WHERE is_hi_pointe = 1) AND theirs.store_id <> ours.store_id
GROUP BY theirs.store_id, theirs.captured_on, theirs.category, theirs.category_order;

DELETE FROM lower_priced_products WHERE hi_pointe_list_cents - competitor_list_cents <= 100;

UPDATE head_to_head_categories SET hi_pointe_lower = 2, same_price = 4, competitor_lower = 3 WHERE store_id = (SELECT id FROM stores WHERE name = 'CODES (Hampton Avenue)') AND category = 'Flower';
UPDATE head_to_head_categories SET hi_pointe_lower = 1, same_price = 4, competitor_lower = 2 WHERE store_id = (SELECT id FROM stores WHERE name = 'CODES (Hampton Avenue)') AND category = 'Pre-Rolls';
UPDATE head_to_head_categories SET hi_pointe_lower = 1, same_price = 4, competitor_lower = 4 WHERE store_id = (SELECT id FROM stores WHERE name = 'Key Missouri (Richmond Heights)') AND category = 'Flower';
UPDATE head_to_head_categories SET hi_pointe_lower = 1, same_price = 2, competitor_lower = 0 WHERE store_id = (SELECT id FROM stores WHERE name = 'Key Missouri (Richmond Heights)') AND category = 'Pre-Rolls';
UPDATE head_to_head_categories SET hi_pointe_lower = 8, same_price = 7, competitor_lower = 27 WHERE store_id = (SELECT id FROM stores WHERE name = 'Kind Goods (Hampton Avenue)') AND category = 'Flower';
UPDATE head_to_head_categories SET hi_pointe_lower = 0, same_price = 2, competitor_lower = 5 WHERE store_id = (SELECT id FROM stores WHERE name = 'Kind Goods (Hampton Avenue)') AND category = 'Concentrates';
UPDATE head_to_head_categories SET hi_pointe_lower = 0, same_price = 4, competitor_lower = 0 WHERE store_id = (SELECT id FROM stores WHERE name = 'Kind Goods (Hampton Avenue)') AND category = 'Edibles';
UPDATE head_to_head_categories SET hi_pointe_lower = 1, same_price = 3, competitor_lower = 2 WHERE store_id = (SELECT id FROM stores WHERE name = 'Good Day Farm (Clayton)') AND category = 'Flower';
UPDATE head_to_head_categories SET hi_pointe_lower = 1, same_price = 4, competitor_lower = 2 WHERE store_id = (SELECT id FROM stores WHERE name = 'Good Day Farm (Clayton)') AND category = 'Pre-Rolls';
UPDATE head_to_head_categories SET hi_pointe_lower = 2, same_price = 4, competitor_lower = 3 WHERE store_id = (SELECT id FROM stores WHERE name = 'Good Day Farm (Central West End)') AND category = 'Flower';
UPDATE head_to_head_categories SET hi_pointe_lower = 1, same_price = 4, competitor_lower = 2 WHERE store_id = (SELECT id FROM stores WHERE name = 'Good Day Farm (Central West End)') AND category = 'Pre-Rolls';

CREATE TABLE menu_incoming (
  store_id INTEGER PRIMARY KEY REFERENCES stores (id),
  body TEXT NOT NULL
) STRICT;

CREATE TABLE tracked_products (
  store_id INTEGER NOT NULL REFERENCES stores (id),
  listing_key TEXT NOT NULL,
  category TEXT NOT NULL,
  brand TEXT NOT NULL,
  product_name TEXT NOT NULL,
  form_weight TEXT NOT NULL,
  list_cents INTEGER NOT NULL,
  promo_cents INTEGER,
  first_seen_on TEXT NOT NULL,
  gone_on TEXT,
  PRIMARY KEY (store_id, listing_key)
) STRICT, WITHOUT ROWID;

CREATE TABLE price_changes (
  store_id INTEGER NOT NULL REFERENCES stores (id),
  listing_key TEXT NOT NULL,
  on_date TEXT NOT NULL,
  list_cents INTEGER NOT NULL,
  promo_cents INTEGER,
  PRIMARY KEY (store_id, listing_key, on_date)
) STRICT, WITHOUT ROWID;

CREATE TABLE market_names (
  name_received TEXT PRIMARY KEY,
  name TEXT NOT NULL
) STRICT, WITHOUT ROWID;

INSERT INTO market_names (name_received, name) VALUES
  ('3Fifteen Primo - St. Louis', '3Fifteen Primo (St. Louis)'),
  ('Bloc Dispensary-St Louis (Vendeventer)', 'Bloc (Vandeventer Avenue)'),
  ('Blue Sage Cannabis Deli - Valley Park (Scramble Partners, LLC)', 'Blue Sage Cannabis Deli (Valley Park)'),
  ('CODES - St. Louis', 'CODES (South Lindbergh Boulevard)'),
  ('CODES - St. Louis (Hampton Ave)', 'CODES (Hampton Avenue)'),
  ('Flora Farms Chippewa', 'Flora Farms (Chippewa)'),
  ('Flora Farms Rock Hill', 'Flora Farms (Rock Hill)'),
  ('GDF - Arnold', 'Good Day Farm (Arnold)'),
  ('GDF - Clayton', 'Good Day Farm (Clayton)'),
  ('GDF - St. Louis (Broadway St)', 'Good Day Farm (South Broadway)'),
  ('GDF - St. Louis (Euclid Ave)', 'Good Day Farm (Central West End)'),
  ('Kind Goods - Affton', 'Kind Goods (Affton)'),
  ('Kind Goods - Fenton', 'Kind Goods (Fenton)'),
  ('Kind Goods - Hampton', 'Kind Goods (Hampton Avenue)'),
  ('Kind Goods - Soulard', 'Kind Goods (Soulard)'),
  ('Nature Med - St. Louis', 'NatureMed (St. Louis)'),
  ('Proper Cannabis - Crestwood', 'Proper Cannabis (Crestwood)'),
  ('Proper Cannabis - Kirkwood', 'Proper Cannabis (Kirkwood)'),
  ('Proper Cannabis - South County', 'Proper Cannabis (South County)'),
  ('Swade Cannabis Dispensary - The Grove', 'SWADE (The Grove)'),
  ('The Forest St. Louis', 'The Forest (St. Ann)');

UPDATE stl_dispensaries SET promotion_percent = 2, discount_low_percent = 20, discount_high_percent = 25 WHERE name = '3Fifteen Primo (St. Louis)';

UPDATE stl_dispensaries SET promotion_percent = 0, discount_low_percent = NULL, discount_high_percent = NULL WHERE name = 'Bloc (Vandeventer Avenue)';

UPDATE stl_dispensaries SET promotion_percent = 28, discount_low_percent = 6, discount_high_percent = 30 WHERE name = 'Blue Sage Cannabis Deli (Valley Park)';

UPDATE stl_dispensaries SET promotion_percent = 7, discount_low_percent = 20, discount_high_percent = 50 WHERE name = 'CODES (Hampton Avenue)';

UPDATE stl_dispensaries SET promotion_percent = 3, discount_low_percent = 25, discount_high_percent = 30 WHERE name = 'CODES (South Lindbergh Boulevard)';

UPDATE stl_dispensaries SET promotion_percent = 11, discount_low_percent = 25, discount_high_percent = 30 WHERE name = 'Flora Farms (Chippewa)';

UPDATE stl_dispensaries SET promotion_percent = 5, discount_low_percent = 25, discount_high_percent = 30 WHERE name = 'Flora Farms (Rock Hill)';

UPDATE stl_dispensaries SET promotion_percent = 1, discount_low_percent = 20, discount_high_percent = 30 WHERE name = 'Good Day Farm (Arnold)';

UPDATE stl_dispensaries SET promotion_percent = 2, discount_low_percent = 20, discount_high_percent = 30 WHERE name = 'Good Day Farm (Central West End)';

UPDATE stl_dispensaries SET promotion_percent = 4, discount_low_percent = 20, discount_high_percent = 50 WHERE name = 'Good Day Farm (Clayton)';

UPDATE stl_dispensaries SET promotion_percent = 3, discount_low_percent = 20, discount_high_percent = 50 WHERE name = 'Good Day Farm (South Broadway)';

UPDATE stl_dispensaries SET promotion_percent = 30, discount_low_percent = 10, discount_high_percent = 45 WHERE name = 'Hi-Pointe Cannabis';

UPDATE stl_dispensaries SET promotion_percent = 45, discount_low_percent = 6, discount_high_percent = 50 WHERE name = 'Key Missouri (Richmond Heights)';

UPDATE stl_dispensaries SET promotion_percent = 30, discount_low_percent = 5, discount_high_percent = 50 WHERE name = 'Kind Goods (Affton)';

UPDATE stl_dispensaries SET promotion_percent = 31, discount_low_percent = 5, discount_high_percent = 50 WHERE name = 'Kind Goods (Fenton)';

UPDATE stl_dispensaries SET promotion_percent = 26, discount_low_percent = 5, discount_high_percent = 50 WHERE name = 'Kind Goods (Hampton Avenue)';

UPDATE stl_dispensaries SET promotion_percent = 28, discount_low_percent = 5, discount_high_percent = 50 WHERE name = 'Kind Goods (Soulard)';

UPDATE stl_dispensaries SET promotion_percent = 48, discount_low_percent = 20, discount_high_percent = 40 WHERE name = 'Luxury Leaf';

UPDATE stl_dispensaries SET promotion_percent = 35, discount_low_percent = 20, discount_high_percent = 40 WHERE name = 'NatureMed (St. Louis)';

UPDATE stl_dispensaries SET promotion_percent = 12, discount_low_percent = 8, discount_high_percent = 30 WHERE name = 'Proper Cannabis (Crestwood)';

UPDATE stl_dispensaries SET promotion_percent = 8, discount_low_percent = 7, discount_high_percent = 30 WHERE name = 'Proper Cannabis (Kirkwood)';

UPDATE stl_dispensaries SET promotion_percent = 6, discount_low_percent = 10, discount_high_percent = 30 WHERE name = 'Proper Cannabis (South County)';

UPDATE stl_dispensaries SET promotion_percent = 0, discount_low_percent = NULL, discount_high_percent = NULL WHERE name = 'SWADE (The Grove)';

UPDATE stl_dispensaries SET promotion_percent = 13, discount_low_percent = 30, discount_high_percent = 44 WHERE name = 'The Forest (St. Ann)';

DELETE FROM stl_flower_prices;

INSERT INTO stl_flower_prices (position, weight, cents, product, sold_at, standing) VALUES
  (1, '1 g', 600, 'Bloom Montana Chicken Waffles', 'Bloc (Vandeventer Avenue)', 'lowest'),
  (2, '1 g', 1500, 'Sinse Cannabis Stardawg Top Shelf', 'Proper Cannabis (Kirkwood)', 'highest'),
  (3, '3.5 g', 1800, 'Bloom Montana 8" Bagel', 'Bloc (Vandeventer Avenue)', 'lowest'),
  (4, '3.5 g', 5500, 'Vivid Special Smoke Alien Mintz', 'SWADE (The Grove)', 'highest'),
  (5, '7 g', 3249, 'Daybreak Cannabis Hawaiian Faanta', 'Kind Goods (Fenton)', 'lowest'),
  (6, '7 g', 9600, 'Vivid Special Smoke Alien Mintz', 'Hi-Pointe Cannabis', 'highest'),
  (7, '14 g', 5500, 'Flora Farms Jack Herer', 'Flora Farms (Rock Hill)', 'lowest'),
  (8, '14 g', 19000, 'Vivid Special Smoke Alien Mintz', 'Hi-Pointe Cannabis', 'highest'),
  (9, '28 g', 9375, 'Lush Labs Complex GMO', 'Blue Sage Cannabis Deli (Valley Park)', 'lowest'),
  (10, '28 g', 37000, 'Vivid Special Smoke Alien Mintz', 'Hi-Pointe Cannabis', 'highest');

UPDATE stl_categories SET percent = 32, listings = 7623 WHERE category = 'Flower';

UPDATE stl_categories SET percent = 20, listings = 4863 WHERE category = 'Vape';

UPDATE stl_categories SET percent = 21, listings = 5025 WHERE category = 'Pre-Rolls';

UPDATE stl_categories SET percent = 8, listings = 1927 WHERE category = 'Concentrates';

UPDATE stl_categories SET percent = 17, listings = 4077 WHERE category = 'Edibles';
