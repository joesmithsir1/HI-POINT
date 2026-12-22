CREATE TABLE group_sources (
  id TEXT PRIMARY KEY,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  covers TEXT NOT NULL,
  url TEXT NOT NULL
) STRICT;

CREATE TABLE generation_spending (
  position INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  born TEXT NOT NULL,
  age_from INTEGER NOT NULL,
  age_to INTEGER NOT NULL,
  spending_share REAL NOT NULL,
  flower REAL NOT NULL,
  vape REAL NOT NULL,
  pre_rolls REAL NOT NULL,
  concentrates REAL NOT NULL,
  edibles REAL NOT NULL,
  same_brand_again REAL NOT NULL,
  visit_dollars REAL,
  visit_items REAL
) STRICT;

CREATE TABLE adults_by_age (
  position INTEGER PRIMARY KEY,
  age_group TEXT NOT NULL,
  thousands REAL NOT NULL
) STRICT;

CREATE TABLE older_adult_reasons (
  position INTEGER PRIMARY KEY,
  reason TEXT NOT NULL,
  share REAL NOT NULL
) STRICT;

CREATE TABLE group_offers (
  matches TEXT NOT NULL CHECK (matches IN ('age', 'category')),
  value TEXT NOT NULL,
  promotion_id INTEGER NOT NULL REFERENCES house_promotions (id),
  PRIMARY KEY (matches, value, promotion_id)
) STRICT;

INSERT INTO group_sources (id, position, name, covers, url) VALUES
  ('headset-spending', 1, 'Headset, Cannabis Consumer Demographics', 'Register sales at licensed dispensaries in 15 states, Missouri among them, for the 12 months ending September 2026.', 'https://www.headset.io/data/cannabis-consumer-demographics'),
  ('headset-loyalty', 2, 'Headset, Cannabis Brand Loyalty', 'Register sales in 17 markets in the United States and Canada, July 2026.', 'https://www.headset.io/data/cannabis-brand-loyalty'),
  ('flowhub', 3, 'Flowhub, Cannabis Retail Trends 2026', 'Sales in 2025 at dispensaries that use Flowhub registers. The report does not say how many. It gives one figure for baby boomers and older together, over $62 and 3.2 to 3.3 items, and none for Generation X.', 'https://www.flowhub.com/learn/cannabis-retail-trends'),
  ('older-adults', 4, 'University of Michigan, National Poll on Healthy Aging', '3,379 adults aged 50 and older across the country, February and March 2024. The reasons are from those who used cannabis in the past year.', 'https://ihpi.umich.edu/national-poll-healthy-aging/reports-and-resources/how-older-adults-use-think-about-and-discuss'),
  ('adults', 5, 'U.S. Bureau of Labor Statistics, Current Population Survey', 'Adults in the United States by age, 2025.', 'https://www.bls.gov/cps/cpsaat03.htm');

INSERT INTO generation_spending (position, name, born, age_from, age_to, spending_share, flower, vape, pre_rolls, concentrates, edibles, same_brand_again, visit_dollars, visit_items) VALUES
  (1, 'Generation Z', '1997 to 2012', 21, 29, 21.7, 31.5, 38.6, 15.9, 6.1, 6.6, 37.1, 44.95, 2.3),
  (2, 'Millennials', '1981 to 1996', 30, 45, 42.7, 39.4, 25.9, 17.0, 5.8, 9.7, 39.1, 52.68, 2.9),
  (3, 'Generation X', '1965 to 1980', 46, 61, 23.3, 40.6, 20.0, 17.5, 3.5, 15.2, 40.8, NULL, NULL),
  (4, 'Baby boomers', '1946 to 1964', 62, 80, 12.4, 44.1, 12.9, 16.4, 2.6, 20.1, 42.7, 62, 3.2);

INSERT INTO adults_by_age (position, age_group, thousands) VALUES
  (1, '20 to 24', 21924),
  (2, '25 to 29', 22014),
  (3, '30 to 34', 23341),
  (4, '35 to 44', 45371),
  (5, '45 to 49', 20426),
  (6, '50 to 54', 19930),
  (7, '55 to 59', 20006),
  (8, '60 to 64', 21131),
  (9, '65 to 69', 19524),
  (10, '70 to 74', 16232),
  (11, '75 and older', 25912);

INSERT INTO older_adult_reasons (position, reason, share) VALUES
  (1, 'To relax', 81),
  (2, 'To help with sleep', 68),
  (3, 'To enjoy the effects or feel good', 64),
  (4, 'To help with pain', 63),
  (5, 'To help with mental health or mood', 53),
  (6, 'To treat a medical condition', 40),
  (7, 'To make a gathering more fun or connect with others', 31),
  (8, 'To celebrate', 26),
  (9, 'To experiment', 18);

INSERT INTO group_offers (matches, value, promotion_id)
SELECT 'age', '21 to 34', id FROM house_promotions WHERE name = 'Seniors, students, teachers and industry workers';

INSERT INTO group_offers (matches, value, promotion_id)
SELECT 'age', '65 and older', id FROM house_promotions WHERE name = 'Seniors, students, teachers and industry workers';

INSERT INTO group_offers (matches, value, promotion_id)
SELECT 'category', 'Concentrates', id FROM house_promotions WHERE name = 'Solventless Sundays';

INSERT INTO group_offers (matches, value, promotion_id)
SELECT 'category', 'Pre-Rolls', id FROM house_promotions WHERE name = 'Ticket to Toke';

INSERT INTO group_offers (matches, value, promotion_id)
SELECT 'category', 'Flower', id FROM house_promotions WHERE kind = 'bulk';
