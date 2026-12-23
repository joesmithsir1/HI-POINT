ALTER TABLE stores ADD COLUMN google_rating_on TEXT;

UPDATE stores SET google_rating = read.value ->> 1, google_review_count = read.value ->> 2, google_rating_on = '2026-12-23'
FROM json_each('[["hi-pointe",4.8,590],["codes-hampton",4.8,2131],["key-richmond-heights",4.7,787],["kind-goods-hampton",4.7,447],["good-day-farm-clayton",4.9,206],["good-day-farm-cwe",4.6,1591],["root-66-dogtown",4.8,995],["swade-delmar",4.7,716]]') AS read
WHERE stores.feed_key = read.value ->> 0;

UPDATE stores SET adult_use_tax_rate = 0.19679, medical_tax_rate = 0.14679, tax_area = 'St. Louis City, special tax district' WHERE feed_key IN ('good-day-farm-cwe', 'swade-delmar');

UPDATE products SET
  list_out_the_door_adult_use_cents = CAST(ROUND(products.list_cents * (1 + stores.adult_use_tax_rate)) AS INTEGER),
  list_out_the_door_medical_cents = CAST(ROUND(products.list_cents * (1 + stores.medical_tax_rate)) AS INTEGER),
  promo_out_the_door_adult_use_cents = CAST(ROUND(products.promo_cents * (1 + stores.adult_use_tax_rate)) AS INTEGER),
  promo_out_the_door_medical_cents = CAST(ROUND(products.promo_cents * (1 + stores.medical_tax_rate)) AS INTEGER)
FROM stores WHERE stores.id = products.store_id AND stores.feed_key IN ('good-day-farm-cwe', 'swade-delmar');

UPDATE promotions SET
  promo_out_the_door_adult_use_cents = CAST(ROUND(promotions.promo_cents * (1 + stores.adult_use_tax_rate)) AS INTEGER),
  promo_out_the_door_medical_cents = CAST(ROUND(promotions.promo_cents * (1 + stores.medical_tax_rate)) AS INTEGER)
FROM stores WHERE stores.id = promotions.store_id AND stores.feed_key IN ('good-day-farm-cwe', 'swade-delmar');

INSERT INTO market_names (name_received, name) VALUES ('The Forest - St. Ann', 'The Forest (St. Ann)');

ALTER TABLE stl_market DROP COLUMN rating_low;
ALTER TABLE stl_market DROP COLUMN rating_high;

DELETE FROM facts WHERE slug LIKE 'competitors-%-google-rating' OR slug LIKE 'competitors-%-products' OR slug LIKE 'competitors-%-strains' OR slug LIKE 'competitors-%-promo'
  OR slug IN ('hi-pointe-google-rating', 'hi-pointe-products-listed', 'hi-pointe-flower-strains', 'hi-pointe-on-promotion');

UPDATE company_items SET value = '{Google rating}' WHERE id = 44 AND label = 'Google rating' AND updated_at IS NULL;
UPDATE company_chapters SET point = REPLACE(point, 'Google rating 4.8 from 527 ratings. ', '') WHERE id = 6;

UPDATE idea_cards SET basis = REPLACE(basis, 'tax adds 18.679% for adult-use customers and 13.679% for medical patients', 'tax adds 5 points more for adult-use customers than for medical patients') WHERE id = 19;
UPDATE idea_cards SET basis = REPLACE(basis, 'Hi-Pointe has 4.8 stars from 527 Google ratings. CODES has 2,107 ratings, Good Day Farm (Central West End) 1,585 and Key Missouri 774. As of December 19, 2026.', 'CODES, Good Day Farm (Central West End), Root 66 (Dogtown), Key Missouri and SWADE (Delmar) each have more Google reviews than Hi-Pointe. As of December 23, 2026.') WHERE id = 32;

DELETE FROM head_to_head_categories WHERE category = 'Edibles' AND store_id IN (SELECT id FROM stores WHERE is_hi_pointe = 0) AND NOT EXISTS (SELECT 1 FROM products AS fed WHERE fed.listing_key <> '');
DELETE FROM lower_priced_products WHERE category = 'Edibles' AND store_id IN (SELECT id FROM stores WHERE is_hi_pointe = 0) AND NOT EXISTS (SELECT 1 FROM products AS fed WHERE fed.listing_key <> '');

INSERT INTO head_to_head_categories (store_id, captured_on, category, category_order, shared_products, hi_pointe_lower, same_price, competitor_lower)
  WITH lowest AS (
    SELECT store_id, LOWER(brand) AS brand_key, MIN(brand) AS brand, category_order, edible_match, MIN(list_cents) AS cents, pack_count AS pieces
    FROM products WHERE category = 'Edibles' AND weight_agrees = 1 AND TRIM(brand) <> '' AND edible_match <> ''
    GROUP BY store_id, category_order, LOWER(brand), edible_match
  ),
  pairs AS (
    SELECT theirs.store_id AS store_id, MIN(home.menu_captured_on, stores.menu_captured_on) AS captured_on, ours.category_order AS category_order, ours.brand AS brand, ours.edible_match AS form_weight,
      ours.cents AS ours, theirs.cents AS theirs, ours.pieces AS our_pieces, theirs.pieces AS their_pieces
    FROM stores AS home JOIN lowest AS ours ON ours.store_id = home.id JOIN lowest AS theirs ON theirs.brand_key = ours.brand_key AND theirs.edible_match = ours.edible_match
    JOIN stores ON stores.id = theirs.store_id WHERE home.is_hi_pointe = 1 AND stores.is_hi_pointe = 0
  )
  SELECT store_id, captured_on, 'Edibles', category_order, COUNT(*), SUM(theirs - ours > 100), SUM(ABS(theirs - ours) <= 100), SUM(ours - theirs > 100) FROM pairs WHERE store_id IN (SELECT id FROM stores WHERE is_hi_pointe = 0) AND NOT EXISTS (SELECT 1 FROM products AS fed WHERE fed.listing_key <> '') GROUP BY store_id, captured_on, category_order;

INSERT INTO lower_priced_products (store_id, captured_on, category, category_order, brand, form_weight, hi_pointe_list_cents, competitor_list_cents, hi_pointe_pieces, competitor_pieces)
  WITH lowest AS (
    SELECT store_id, LOWER(brand) AS brand_key, MIN(brand) AS brand, category_order, edible_match, MIN(list_cents) AS cents, pack_count AS pieces
    FROM products WHERE category = 'Edibles' AND weight_agrees = 1 AND TRIM(brand) <> '' AND edible_match <> ''
    GROUP BY store_id, category_order, LOWER(brand), edible_match
  ),
  pairs AS (
    SELECT theirs.store_id AS store_id, MIN(home.menu_captured_on, stores.menu_captured_on) AS captured_on, ours.category_order AS category_order, ours.brand AS brand, ours.edible_match AS form_weight,
      ours.cents AS ours, theirs.cents AS theirs, ours.pieces AS our_pieces, theirs.pieces AS their_pieces
    FROM stores AS home JOIN lowest AS ours ON ours.store_id = home.id JOIN lowest AS theirs ON theirs.brand_key = ours.brand_key AND theirs.edible_match = ours.edible_match
    JOIN stores ON stores.id = theirs.store_id WHERE home.is_hi_pointe = 1 AND stores.is_hi_pointe = 0
  )
  SELECT store_id, captured_on, 'Edibles', category_order, brand, form_weight, ours, theirs, our_pieces, their_pieces FROM pairs WHERE ours - theirs > 100 AND store_id IN (SELECT id FROM stores WHERE is_hi_pointe = 0) AND NOT EXISTS (SELECT 1 FROM products AS fed WHERE fed.listing_key <> '');

CREATE TABLE edible_amounts (mg INTEGER PRIMARY KEY) STRICT;
INSERT INTO edible_amounts (mg) WITH RECURSIVE amounts (mg) AS (SELECT 1 UNION ALL SELECT mg + CASE WHEN mg < 200 THEN 1 ELSE 5 END FROM amounts WHERE mg < 4000) SELECT mg FROM amounts;

CREATE TABLE answers_version (id INTEGER PRIMARY KEY CHECK (id = 1), number INTEGER NOT NULL) STRICT;
INSERT INTO answers_version (id, number) VALUES (1, 1);

CREATE TABLE saved_answers (
  path TEXT PRIMARY KEY,
  made_for TEXT NOT NULL,
  body TEXT NOT NULL
) STRICT;

CREATE INDEX price_changes_store_date ON price_changes (store_id, on_date);
