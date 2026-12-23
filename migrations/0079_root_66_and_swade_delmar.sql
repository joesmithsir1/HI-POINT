INSERT INTO stores (id, name, is_hi_pointe, address, latitude, longitude, miles_from_hi_pointe, serves_medical, has_pickup, has_delivery, google_rating, google_review_count, menu_captured_on, adult_use_tax_rate, medical_tax_rate, tax_area, feed_key) VALUES
  (7, 'Root 66 (Dogtown)', 0, '6660 Manchester Ave, St. Louis, MO 63139', 38.618649, -90.302050, 0.97, 1, 1, 0, 4.8, 994, NULL, 0.18679, 0.13679, 'St. Louis City', 'root-66-dogtown'),
  (8, 'SWADE (Delmar)', 0, '6166 Delmar Blvd, St. Louis, MO 63112', 38.655255, -90.298479, 1.61, 1, 1, 0, 4.7, 716, NULL, 0.18679, 0.13679, 'St. Louis City', 'swade-delmar');

UPDATE dispensaries SET store_id = 7 WHERE license = 'DIS000036';
UPDATE dispensaries SET store_id = 8 WHERE license = 'DIS000002';

ALTER TABLE stl_dispensaries ADD COLUMN is_read INTEGER NOT NULL DEFAULT 1;

INSERT INTO stl_dispensaries (position, name, store_name, ownership_group, store_id, promotion_percent, discount_low_percent, discount_high_percent, flower_strains, listings, captured_on, is_read) VALUES
  (25, 'Root 66 (Dogtown)', 'Root 66', 'St. Louis-area owned', 7, 0, NULL, NULL, 0, 0, '2026-12-19', 0),
  (26, 'SWADE (Delmar)', 'SWADE', 'St. Louis-area owned', 8, 0, NULL, NULL, 0, 0, '2026-12-19', 0);

INSERT INTO market_names (name_received, name) VALUES
  ('Root 66 - Dogtown', 'Root 66 (Dogtown)'),
  ('Swade Cannabis Dispensary - Delmar', 'SWADE (Delmar)');

INSERT INTO facts (id, slug, position, category, path, label, value, basis) VALUES
  (53, 'competitors-root-66-dogtown-google-rating', 53, 'Competitors', '/competitors', 'Google rating, Root 66 (Dogtown)', '4.8 stars', '994 Google reviews, as of December 23, 2026'),
  (54, 'competitors-root-66-dogtown-distance', 54, 'Competitors', '/competitors', 'Distance from Hi-Pointe, Root 66 (Dogtown)', '0.97 miles', 'Straight-line distance'),
  (55, 'competitors-swade-delmar-google-rating', 55, 'Competitors', '/competitors', 'Google rating, SWADE (Delmar)', '4.7 stars', '716 Google reviews, as of December 23, 2026'),
  (56, 'competitors-swade-delmar-distance', 56, 'Competitors', '/competitors', 'Distance from Hi-Pointe, SWADE (Delmar)', '1.61 miles', 'Straight-line distance');

UPDATE idea_cards SET idea = REPLACE(idea, 'on the five brands all five closest competitors carry', 'on five brands that all five competitors compared on December 19, 2026 carry') WHERE INSTR(idea, 'on the five brands all five closest competitors carry') > 0;
UPDATE idea_cards SET basis = REPLACE(basis, 'all five closest competitors', 'all five competitors compared') WHERE INSTR(basis, 'all five closest competitors') > 0;
UPDATE idea_cards SET basis = REPLACE(basis, 'five closest competitors', 'five competitors compared') WHERE INSTR(basis, 'five closest competitors') > 0;
UPDATE idea_cards SET basis = REPLACE(basis, 'the most of the six stores; the others list', 'the most of the six stores compared; the others list') WHERE INSTR(basis, 'the most of the six stores; the others list') > 0;

UPDATE review_findings SET detail = REPLACE(detail, 'at all six stores, and', 'at all six stores whose reviews were read, and') WHERE INSTR(detail, 'at all six stores, and') > 0;

UPDATE review_reads SET lead = REPLACE(lead, 'of the six', 'of the six stores read') WHERE INSTR(lead, 'of the six') > 0;
UPDATE review_points SET detail = REPLACE(detail, 'of the six', 'of the six stores read') WHERE INSTR(detail, 'of the six') > 0;

ALTER TABLE products ADD COLUMN package_size TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN edible_match TEXT NOT NULL DEFAULT '';

UPDATE products SET package_size = COALESCE((SELECT size.value || ' mg' FROM json_each('[2.5,5,10,15,20,25,30,40,50,60,75,100,120,150,200,250,300,400,500,600,750,800,1000,1500,2000]') AS size
    WHERE products.weight_or_size LIKE '% mg' AND ABS(size.value - CAST(products.weight_or_size AS REAL)) <= 0.15 * size.value
    ORDER BY (' ' || REPLACE(LOWER(products.product_name), ' mg', 'mg') || ' ') GLOB '*[^0-9.]' || size.value || 'mg*' DESC, ABS(size.value - CAST(products.weight_or_size AS REAL)) LIMIT 1), products.weight_or_size) WHERE products.category = 'Edibles';

UPDATE products SET edible_match = CASE
    WHEN products.form_weight = '' AND products.form LIKE 'Ratio%' THEN ''
    WHEN products.form IN ('', 'Form not stated') OR products.form_weight LIKE 'Form not stated%' OR products.weight_or_size NOT LIKE '% mg' THEN ''
    WHEN products.form LIKE 'Ratio%' AND (SELECT GROUP_CONCAT(kind.value, '/') FROM json_each('["CBC","CBD","CBG","CBN","THCV"]') AS kind WHERE (' ' || LOWER(products.product_name) || ' ') LIKE '%' || kind.value || '%') IS NULL THEN ''
    ELSE CASE WHEN products.form_weight = '' THEN products.form || ', ' || products.package_size ELSE REPLACE(products.form_weight, products.weight_or_size, products.package_size) END
      || CASE WHEN products.form LIKE 'Ratio%' THEN ', ' || COALESCE((SELECT ratio.value ->> 1 || ' ' FROM json_each('[["1:1:1:1","1:1:1:1"],["1:1","1:1"],["2:1","2:1"],["1:2","2:1"],["3:1","3:1"],["1:3","3:1"],["4:1","4:1"],["1:4","4:1"],["5:1","5:1"],["1:5","5:1"],["6:1","6:1"],["1:6","6:1"],["7:1","7:1"],["1:7","7:1"],["8:1","8:1"],["1:8","8:1"],["9:1","9:1"],["1:9","9:1"],["10:1","10:1"],["1:10","10:1"],["11:1","11:1"],["1:11","11:1"],["12:1","12:1"],["1:12","12:1"],["13:1","13:1"],["1:13","13:1"],["14:1","14:1"],["1:14","14:1"],["15:1","15:1"],["1:15","15:1"],["16:1","16:1"],["1:16","16:1"],["17:1","17:1"],["1:17","17:1"],["18:1","18:1"],["1:18","18:1"],["19:1","19:1"],["1:19","19:1"],["20:1","20:1"],["1:20","20:1"],["21:1","21:1"],["1:21","21:1"],["22:1","22:1"],["1:22","22:1"],["23:1","23:1"],["1:23","23:1"],["24:1","24:1"],["1:24","24:1"],["25:1","25:1"],["1:25","25:1"],["26:1","26:1"],["1:26","26:1"],["27:1","27:1"],["1:27","27:1"],["28:1","28:1"],["1:28","28:1"],["29:1","29:1"],["1:29","29:1"],["30:1","30:1"],["1:30","30:1"],["1:1:1","1:1:1"],["2:1:1","2:1:1"],["1:2:1","2:1:1"],["1:1:2","2:1:1"],["3:1:1","3:1:1"],["1:3:1","3:1:1"],["1:1:3","3:1:1"],["4:1:1","4:1:1"],["1:4:1","4:1:1"],["1:1:4","4:1:1"],["5:1:1","5:1:1"],["1:5:1","5:1:1"],["1:1:5","5:1:1"],["6:1:1","6:1:1"],["1:6:1","6:1:1"],["1:1:6","6:1:1"],["7:1:1","7:1:1"],["1:7:1","7:1:1"],["1:1:7","7:1:1"],["8:1:1","8:1:1"],["1:8:1","8:1:1"],["1:1:8","8:1:1"],["9:1:1","9:1:1"],["1:9:1","9:1:1"],["1:1:9","9:1:1"],["10:1:1","10:1:1"],["1:10:1","10:1:1"],["1:1:10","10:1:1"],["1:2:2","2:2:1"],["1:2:3","3:2:1"],["1:2:4","4:2:1"],["1:2:5","5:2:1"],["1:3:2","3:2:1"],["1:3:3","3:3:1"],["1:3:4","4:3:1"],["1:3:5","5:3:1"],["1:4:2","4:2:1"],["1:4:3","4:3:1"],["1:4:4","4:4:1"],["1:4:5","5:4:1"],["1:5:2","5:2:1"],["1:5:3","5:3:1"],["1:5:4","5:4:1"],["1:5:5","5:5:1"],["2:1:2","2:2:1"],["2:1:3","3:2:1"],["2:1:4","4:2:1"],["2:1:5","5:2:1"],["2:2:1","2:2:1"],["2:2:2","2:2:2"],["2:2:3","3:2:2"],["2:2:4","4:2:2"],["2:2:5","5:2:2"],["2:3:1","3:2:1"],["2:3:2","3:2:2"],["2:3:3","3:3:2"],["2:3:4","4:3:2"],["2:3:5","5:3:2"],["2:4:1","4:2:1"],["2:4:2","4:2:2"],["2:4:3","4:3:2"],["2:4:4","4:4:2"],["2:4:5","5:4:2"],["2:5:1","5:2:1"],["2:5:2","5:2:2"],["2:5:3","5:3:2"],["2:5:4","5:4:2"],["2:5:5","5:5:2"],["3:1:2","3:2:1"],["3:1:3","3:3:1"],["3:1:4","4:3:1"],["3:1:5","5:3:1"],["3:2:1","3:2:1"],["3:2:2","3:2:2"],["3:2:3","3:3:2"],["3:2:4","4:3:2"],["3:2:5","5:3:2"],["3:3:1","3:3:1"],["3:3:2","3:3:2"],["3:3:3","3:3:3"],["3:3:4","4:3:3"],["3:3:5","5:3:3"],["3:4:1","4:3:1"],["3:4:2","4:3:2"],["3:4:3","4:3:3"],["3:4:4","4:4:3"],["3:4:5","5:4:3"],["3:5:1","5:3:1"],["3:5:2","5:3:2"],["3:5:3","5:3:3"],["3:5:4","5:4:3"],["3:5:5","5:5:3"],["4:1:2","4:2:1"],["4:1:3","4:3:1"],["4:1:4","4:4:1"],["4:1:5","5:4:1"],["4:2:1","4:2:1"],["4:2:2","4:2:2"],["4:2:3","4:3:2"],["4:2:4","4:4:2"],["4:2:5","5:4:2"],["4:3:1","4:3:1"],["4:3:2","4:3:2"],["4:3:3","4:3:3"],["4:3:4","4:4:3"],["4:3:5","5:4:3"],["4:4:1","4:4:1"],["4:4:2","4:4:2"],["4:4:3","4:4:3"],["4:4:4","4:4:4"],["4:4:5","5:4:4"],["4:5:1","5:4:1"],["4:5:2","5:4:2"],["4:5:3","5:4:3"],["4:5:4","5:4:4"],["4:5:5","5:5:4"],["5:1:2","5:2:1"],["5:1:3","5:3:1"],["5:1:4","5:4:1"],["5:1:5","5:5:1"],["5:2:1","5:2:1"],["5:2:2","5:2:2"],["5:2:3","5:3:2"],["5:2:4","5:4:2"],["5:2:5","5:5:2"],["5:3:1","5:3:1"],["5:3:2","5:3:2"],["5:3:3","5:3:3"],["5:3:4","5:4:3"],["5:3:5","5:5:3"],["5:4:1","5:4:1"],["5:4:2","5:4:2"],["5:4:3","5:4:3"],["5:4:4","5:4:4"],["5:4:5","5:5:4"],["5:5:1","5:5:1"],["5:5:2","5:5:2"],["5:5:3","5:5:3"],["5:5:4","5:5:4"],["5:5:5","5:5:5"]]') AS ratio WHERE (' ' || LOWER(products.product_name) || ' ') GLOB '*[^0-9:]' || (ratio.value ->> 0) || '[^0-9:]*' LIMIT 1), '') || (SELECT GROUP_CONCAT(kind.value, '/') FROM json_each('["CBC","CBD","CBG","CBN","THCV"]') AS kind WHERE (' ' || LOWER(products.product_name) || ' ') LIKE '%' || kind.value || '%') ELSE '' END || CASE WHEN products.form LIKE 'Ratio%' AND products.form_weight NOT LIKE '%chocolate%' AND (' ' || LOWER(products.product_name) || ' ') LIKE '%chocolate%' THEN ', chocolate' ELSE '' END || CASE WHEN (' ' || LOWER(products.product_name) || ' ') LIKE '%rosin%' OR (' ' || LOWER(products.product_name) || ' ') LIKE '%solventless%' THEN ', rosin' WHEN (' ' || LOWER(products.product_name) || ' ') LIKE '%live resin%' THEN ', live resin' ELSE '' END || CASE WHEN (' ' || LOWER(products.product_name) || ' ') GLOB '*[^a-z]mini[^a-z]*' THEN ', mini' WHEN (' ' || LOWER(products.product_name) || ' ') GLOB '*[^a-z]mega[^a-z]*' THEN ', mega' ELSE '' END
  END WHERE products.category = 'Edibles';
