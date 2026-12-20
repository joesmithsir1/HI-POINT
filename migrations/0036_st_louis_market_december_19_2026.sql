INSERT INTO stl_market (captured_on, listings, brands, common_brands, common_brand_dispensaries, rating_low, rating_high) VALUES ('2026-12-19', 24120, 246, 10, 22, 4.6, 4.9);

INSERT INTO stl_dispensaries (position, name, store_name, ownership_group, promotion_percent, discount_low_percent, discount_high_percent, flower_strains, listings) VALUES
  (1, 'Luxury Leaf', 'Luxury Leaf', 'St. Louis-area owned', 49, 20, 40, 122, 817),
  (2, 'Key Missouri (Richmond Heights)', 'Key Missouri', 'Multi-state, Missouri roots', 45, 0, 50, 102, 817),
  (3, 'NatureMed (St. Louis)', 'NatureMed', 'Owned outside Missouri', 35, 20, 40, 149, 1031),
  (4, 'Kind Goods (Soulard)', 'Kind Goods', 'St. Louis-area owned', 28, 0, 50, 55, 843),
  (5, 'Kind Goods (Affton)', 'Kind Goods', 'St. Louis-area owned', 27, 0, 50, 56, 900),
  (6, 'Kind Goods (Fenton)', 'Kind Goods', 'St. Louis-area owned', 27, 0, 50, 71, 1004),
  (7, 'Blue Sage Cannabis Deli (Valley Park)', 'Blue Sage Cannabis Deli', 'Missouri owned, based elsewhere', 26, 6, 30, 71, 935),
  (8, 'Kind Goods (Hampton Avenue)', 'Kind Goods', 'St. Louis-area owned', 24, 0, 50, 62, 1092),
  (9, 'The Forest (St. Ann)', 'The Forest', 'Owned outside Missouri', 13, NULL, NULL, 63, 500),
  (10, 'Proper Cannabis (Crestwood)', 'Proper Cannabis', 'Owned outside Missouri', 12, NULL, NULL, 119, 1022),
  (11, 'Flora Farms (Chippewa)', 'Flora Farms', 'Missouri owned, based elsewhere', 11, NULL, NULL, 138, 936),
  (12, 'Hi-Pointe Cannabis', 'Hi-Pointe Cannabis', 'St. Louis-area owned', 10, NULL, NULL, 81, 977),
  (13, 'Proper Cannabis (Kirkwood)', 'Proper Cannabis', 'Owned outside Missouri', 9, NULL, NULL, 115, 1080),
  (14, 'CODES (Hampton Avenue)', 'CODES', 'Good Day Farm network', 7, NULL, NULL, 187, 1401),
  (15, 'Proper Cannabis (South County)', 'Proper Cannabis', 'Owned outside Missouri', 6, NULL, NULL, 162, 1049),
  (16, 'Flora Farms (Rock Hill)', 'Flora Farms', 'Missouri owned, based elsewhere', 5, NULL, NULL, 112, 758),
  (17, 'Good Day Farm (Clayton)', 'Good Day Farm', 'Good Day Farm network', 4, NULL, NULL, 127, 1295),
  (18, 'CODES (South Lindbergh Boulevard)', 'CODES', 'Good Day Farm network', 3, NULL, NULL, 160, 1472),
  (19, 'Good Day Farm (South Broadway)', 'Good Day Farm', 'Good Day Farm network', 3, NULL, NULL, 151, 1311),
  (20, '3Fifteen Primo (St. Louis)', '3Fifteen Primo', NULL, 2, NULL, NULL, 133, 1118),
  (21, 'Good Day Farm (Central West End)', 'Good Day Farm', 'Good Day Farm network', 2, NULL, NULL, 157, 1311),
  (22, 'Good Day Farm (Arnold)', 'Good Day Farm', 'Good Day Farm network', 1, NULL, NULL, 190, 1527),
  (23, 'Bloc (Vandeventer Avenue)', 'Bloc', NULL, 0, NULL, NULL, 48, 233),
  (24, 'SWADE (The Grove)', 'SWADE', 'St. Louis-area owned', 0, NULL, NULL, 101, 691);

UPDATE stl_dispensaries SET store_id = (SELECT id FROM stores WHERE name = 'Key Missouri (Richmond Heights)') WHERE name = 'Key Missouri (Richmond Heights)';
UPDATE stl_dispensaries SET store_id = (SELECT id FROM stores WHERE name = 'Kind Goods (Hampton Avenue)') WHERE name = 'Kind Goods (Hampton Avenue)';
UPDATE stl_dispensaries SET store_id = (SELECT id FROM stores WHERE name = 'Hi-Pointe Cannabis') WHERE name = 'Hi-Pointe Cannabis';
UPDATE stl_dispensaries SET store_id = (SELECT id FROM stores WHERE name = 'CODES (Hampton Avenue)') WHERE name = 'CODES (Hampton Avenue)';
UPDATE stl_dispensaries SET store_id = (SELECT id FROM stores WHERE name = 'Good Day Farm (Clayton)') WHERE name = 'Good Day Farm (Clayton)';
UPDATE stl_dispensaries SET store_id = (SELECT id FROM stores WHERE name = 'Good Day Farm (Central West End)') WHERE name = 'Good Day Farm (Central West End)';

INSERT INTO stl_categories (category, category_order, percent, listings) VALUES
  ('Flower', 0, 32, 7623),
  ('Vape', 1, 20, NULL),
  ('Pre-Rolls', 2, 21, NULL),
  ('Concentrates', 3, 8, NULL),
  ('Edibles', 4, 17, NULL);

INSERT INTO stl_common_brands (position, brand) VALUES
  (1, 'Amaze Cannabis'),
  (2, 'Proper Cannabis'),
  (3, 'Vivid'),
  (4, 'Curio Wellness'),
  (5, 'Head Change'),
  (6, 'Illicit'),
  (7, 'Jeeter'),
  (8, 'Keef'),
  (9, 'Vertical Cannabis');

INSERT INTO stl_flower_prices (position, weight, cents, product, sold_at, standing) VALUES
  (1, '3.5 g', 1800, 'Bloom Montana', 'Bloc (Vandeventer Avenue)', 'lowest'),
  (2, '3.5 g', 2000, 'Not named', 'Flora Farms and NatureMed', 'between'),
  (3, '3.5 g', 5500, 'Vivid Special Smoke', 'Good Day Farm and CODES', 'highest'),
  (4, '28 g', 9400, 'Lush Labs Complex GMO', 'Blue Sage Cannabis Deli (Valley Park)', 'lowest'),
  (5, '28 g', 9900, 'Not named', '3Fifteen Primo (St. Louis)', 'between'),
  (6, '28 g', 12000, 'Not named', 'Proper Cannabis', 'between'),
  (7, '28 g', 30000, 'Sinse Stardawg', 'Proper Cannabis (Kirkwood)', 'between'),
  (8, '28 g', 30000, 'Peak', 'Blue Sage Cannabis Deli (Valley Park)', 'between'),
  (9, '28 g', 37000, 'Vivid Special Smoke', 'Hi-Pointe Cannabis', 'highest');

INSERT INTO stl_review_counts (position, name, reviews, rounded) VALUES
  (1, 'Bloc (Vandeventer Avenue)', 2140, 1),
  (2, 'Luxury Leaf', 2140, 1),
  (3, 'CODES (Hampton Avenue)', 2107, 0),
  (4, 'Kind Goods (Fenton)', 1748, 0);
