ALTER TABLE adults_by_age ADD COLUMN women REAL NOT NULL DEFAULT 0;
ALTER TABLE adults_by_age ADD COLUMN men REAL NOT NULL DEFAULT 0;

UPDATE adults_by_age SET
  women = CASE position WHEN 1 THEN 10926 WHEN 2 THEN 11047 WHEN 3 THEN 11715 WHEN 4 THEN 22767 WHEN 5 THEN 10318 WHEN 6 THEN 10092 WHEN 7 THEN 10145 WHEN 8 THEN 10883 WHEN 9 THEN 10182 WHEN 10 THEN 8683 WHEN 11 THEN 14655 END,
  men = CASE position WHEN 1 THEN 10998 WHEN 2 THEN 10967 WHEN 3 THEN 11626 WHEN 4 THEN 22604 WHEN 5 THEN 10108 WHEN 6 THEN 9837 WHEN 7 THEN 9862 WHEN 8 THEN 10247 WHEN 9 THEN 9342 WHEN 10 THEN 7549 WHEN 11 THEN 11258 END;

ALTER TABLE generation_spending ADD COLUMN women_share REAL NOT NULL DEFAULT 0;

UPDATE generation_spending SET women_share = CASE position WHEN 1 THEN 7.4 WHEN 2 THEN 14.2 WHEN 3 THEN 8.3 WHEN 4 THEN 4.4 END;

UPDATE group_sources SET covers = 'Adults in the United States by age and sex, 2025.' WHERE id = 'adults';

INSERT INTO group_sources (id, position, name, covers, url) VALUES
  ('women', 6, 'YouGov, Cannabis Trends: Understanding Female Consumers', 'Women aged 21 and older in the United States who use cannabis, November 2024. The number who answered is not printed.', 'https://yougov.com/en-us/articles/50909-cannabis-trends-understanding-female-consumers-motivations-and-preferences'),
  ('ever-used', 7, 'YouGov, Marijuana Use and Legalization', '1,163 adult citizens in the United States, May 13 to 15, 2025. The reasons are from the 684 who have ever used it.', 'https://d3nkl3psvxxpe9.cloudfront.net/documents/Marijuana_Use_and_Legalization_poll_results.pdf'),
  ('medical-reasons', 8, 'Azcarate and others, Medical Reasons for Marijuana Use, Journal of General Internal Medicine, 2020', '9,003 adults across the country, September and October 2017. The reasons are from the 591 who used it for a medical reason in the past year.', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7352011/'),
  ('first-use', 9, 'SAMHSA, National Survey on Drug Use and Health, 2024', 'People in the United States who used cannabis for the first time in 2024. Only adults are counted here.', 'https://www.samhsa.gov/data/sites/default/files/reports/rpt56484/NSDUHDetailedTabs2024/NSDUHDetailedTabs2024/2024-nsduh-detailed-tables-sect4pe.htm'),
  ('first-visit', 10, 'Headset, The Retention Gap', 'Register records from 1,060 dispensaries in 9 states, May 2026. Every customer is followed for six months after a first visit to that store. It counts people new to the store, whether or not they are new to cannabis.', 'https://www.headset.io/industry-reports/the-retention-gap-why-two-in-three-cannabis-customers-never-return'),
  ('new-canada', 11, 'Deloitte, Cannabis Consumer Survey', '1,000 Canadian adults, January 2021. New means a first use within about four months of the survey.', 'https://deloitte.com/content/dam/Deloitte/ca/Documents/consumer-business/ca_cannabis_consumer_survey_en_aoda.pdf'),
  ('new-choices', 12, 'BDSA, Unveiling Today’s Modern U.S. Cannabis Consumer', 'Consumers in legal states, Spring 2023. New means a first use within the past year.', 'https://bdsa.com/industry-growth-amp-transformation-unveiling-todays-modern-u-s-cannabis-consumer/'),
  ('first-product', 13, 'Pollfish, 4/20 Cannabis Insights Poll, 2022', '1,100 adults aged 21 and older in the United States. The answers are from those who do not use cannabis.', 'https://benzinga.com/z/26669176'),
  ('spending-survey', 14, 'National survey of cannabis spending, January 2025', '1,524 cannabis consumers in the United States.', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13334504/');

CREATE TABLE group_answers (
  who TEXT NOT NULL CHECK (who IN ('all', 'women', 'men', 'new')),
  topic TEXT NOT NULL,
  position INTEGER NOT NULL,
  answer TEXT NOT NULL,
  share REAL NOT NULL,
  compared REAL,
  source_id TEXT NOT NULL REFERENCES group_sources (id),
  PRIMARY KEY (who, topic, position)
) STRICT;

INSERT INTO group_answers (who, topic, position, answer, share, compared, source_id) VALUES
  ('women', 'mix', 1, 'Flower', 35.0, NULL, 'headset-spending'),
  ('women', 'mix', 2, 'Vape', 25.5, NULL, 'headset-spending'),
  ('women', 'mix', 3, 'Pre-Rolls', 18.9, NULL, 'headset-spending'),
  ('women', 'mix', 4, 'Concentrates', 3.8, NULL, 'headset-spending'),
  ('women', 'mix', 5, 'Edibles', 13.9, NULL, 'headset-spending'),
  ('men', 'mix', 1, 'Flower', 40.4, NULL, 'headset-spending'),
  ('men', 'mix', 2, 'Vape', 25.8, NULL, 'headset-spending'),
  ('men', 'mix', 3, 'Pre-Rolls', 15.7, NULL, 'headset-spending'),
  ('men', 'mix', 4, 'Concentrates', 5.5, NULL, 'headset-spending'),
  ('men', 'mix', 5, 'Edibles', 10.3, NULL, 'headset-spending'),
  ('women', 'reason', 1, 'To relax', 70, NULL, 'women'),
  ('women', 'reason', 2, 'To sleep better', 69, NULL, 'women'),
  ('women', 'reason', 3, 'To relieve pain', 53, NULL, 'women'),
  ('women', 'reason', 4, 'For depression or anxiety', 51, NULL, 'women'),
  ('women', 'reason', 5, 'In place of a medication', 41, NULL, 'women'),
  ('women', 'reason', 6, 'For enjoyment', 39, NULL, 'women'),
  ('women', 'reason', 7, 'To focus', 29, NULL, 'women'),
  ('women', 'reason', 8, 'To make time with others better', 29, NULL, 'women'),
  ('women', 'reason', 9, 'For mindfulness', 22, NULL, 'women'),
  ('women', 'reason', 10, 'For exercise', 9, NULL, 'women'),
  ('women', 'choice', 1, 'Price', 70, NULL, 'women'),
  ('women', 'choice', 2, 'A detailed description of the effects', 49, NULL, 'women'),
  ('women', 'choice', 3, 'Premium ingredients', 36, NULL, 'women'),
  ('women', 'choice', 4, 'A promotion or sale', 36, NULL, 'women'),
  ('women', 'choice', 5, 'A recommendation from a professional', 26, NULL, 'women'),
  ('women', 'choice', 6, 'The look of the brand and package', 15, NULL, 'women'),
  ('women', 'month', 1, 'Under $50', 34, NULL, 'women'),
  ('women', 'month', 2, '$50 to $99.99', 20, NULL, 'women'),
  ('women', 'month', 3, '$100 to $149.99', 14, NULL, 'women'),
  ('women', 'month', 4, 'Over $250', 5, NULL, 'women'),
  ('men', 'reason', 1, 'For pain that does not go away', 45.0, 39.3, 'medical-reasons'),
  ('men', 'reason', 2, 'For anxiety', 41.3, 57.7, 'medical-reasons'),
  ('men', 'reason', 3, 'To sleep', 39.7, 55.2, 'medical-reasons'),
  ('men', 'reason', 4, 'To steady their mood', 38.1, 25.8, 'medical-reasons'),
  ('men', 'reason', 5, 'For depression', 36.8, 42.4, 'medical-reasons'),
  ('men', 'reason', 6, 'For arthritis', 20.6, 25.5, 'medical-reasons'),
  ('all', 'reason', 1, 'To relax or reduce stress', 51, NULL, 'ever-used'),
  ('all', 'reason', 2, 'For enjoyment', 51, NULL, 'ever-used'),
  ('all', 'reason', 3, 'To relieve pain', 36, NULL, 'ever-used'),
  ('all', 'reason', 4, 'To help with sleep', 35, NULL, 'ever-used'),
  ('all', 'reason', 5, 'Out of curiosity', 34, NULL, 'ever-used'),
  ('all', 'reason', 6, 'To make time with others better', 24, NULL, 'ever-used'),
  ('new', 'reason', 1, 'To relax or sleep', 44, 70, 'new-canada'),
  ('new', 'reason', 2, 'To reduce stress or anxiety', 37, 59, 'new-canada'),
  ('new', 'reason', 3, 'For a medical reason', 27, 33, 'new-canada'),
  ('new', 'reason', 4, 'To improve their mood', 21, 38, 'new-canada'),
  ('new', 'reason', 5, 'For fun and time with friends', 14, 29, 'new-canada'),
  ('new', 'reason', 6, 'For general wellness', 13, 27, 'new-canada'),
  ('new', 'reason', 7, 'In place of alcohol', 6, 23, 'new-canada'),
  ('new', 'product', 1, 'Edibles', 40, 52, 'new-canada'),
  ('new', 'product', 2, 'Oils', 38, 36, 'new-canada'),
  ('new', 'product', 3, 'Pre-Rolls', 17, 35, 'new-canada'),
  ('new', 'product', 4, 'Topicals', 17, 13, 'new-canada'),
  ('new', 'product', 5, 'Capsules', 14, 17, 'new-canada'),
  ('new', 'product', 6, 'Drinks', 13, 12, 'new-canada'),
  ('new', 'product', 7, 'Flower', 11, 56, 'new-canada'),
  ('new', 'product', 8, 'Vape', 9, 21, 'new-canada'),
  ('new', 'product', 9, 'Concentrates', 7, 13, 'new-canada'),
  ('new', 'first-product', 1, 'Edibles', 32.7, NULL, 'first-product'),
  ('new', 'first-product', 2, 'Not sure', 27.8, NULL, 'first-product'),
  ('new', 'first-product', 3, 'Something to smoke', 17.6, NULL, 'first-product'),
  ('new', 'first-product', 4, 'Vape', 6.9, NULL, 'first-product'),
  ('new', 'first-product', 5, 'Tincture', 3.9, NULL, 'first-product'),
  ('new', 'first-product', 6, 'Tablet', 3.6, NULL, 'first-product'),
  ('new', 'first-product', 7, 'Drink', 3.0, NULL, 'first-product'),
  ('new', 'would-try', 1, 'Women', 9, NULL, 'ever-used'),
  ('new', 'would-try', 2, 'Men', 6, NULL, 'ever-used'),
  ('new', 'would-try', 3, 'Ages 18 to 29', 10, NULL, 'ever-used'),
  ('new', 'would-try', 4, 'Ages 30 to 44', 9, NULL, 'ever-used'),
  ('new', 'would-try', 5, 'Ages 45 to 64', 4, NULL, 'ever-used'),
  ('new', 'would-try', 6, 'Ages 65 and older', 7, NULL, 'ever-used'),
  ('new', 'comes-back', 1, 'Concentrates', 37.4, NULL, 'first-visit'),
  ('new', 'comes-back', 2, 'Vape', 36.8, NULL, 'first-visit'),
  ('new', 'comes-back', 3, 'Flower', 33.7, NULL, 'first-visit');

CREATE TABLE group_figures (
  key TEXT PRIMARY KEY,
  value REAL NOT NULL,
  source_id TEXT NOT NULL REFERENCES group_sources (id)
) STRICT;

INSERT INTO group_figures (key, value, source_id) VALUES
  ('womenVisitDollars', 54.37, 'flowhub'),
  ('womenVisitItems', 3.0, 'flowhub'),
  ('menVisitDollars', 53.29, 'flowhub'),
  ('menVisitItems', 2.7, 'flowhub'),
  ('womenMedicalCard', 23, 'women'),
  ('firstUseShare', 0.6, 'first-use'),
  ('firstUse21To25', 444, 'first-use'),
  ('firstUse26AndOlder', 1004, 'first-use'),
  ('firstUseWomen', 1148, 'first-use'),
  ('firstUseMen', 880, 'first-use'),
  ('neverTried', 37, 'ever-used'),
  ('wouldTry', 7, 'ever-used'),
  ('newInStore', 82, 'new-canada'),
  ('newByReputation', 13, 'new-choices'),
  ('newByClinician', 18, 'new-choices'),
  ('knownByPrice', 5, 'new-choices'),
  ('neverReturn', 67.1, 'first-visit'),
  ('oneVisitDollars', 56, 'first-visit'),
  ('returningDollars', 316, 'first-visit'),
  ('returnWithDiscount', 36.8, 'first-visit'),
  ('returnWithoutDiscount', 26.9, 'first-visit'),
  ('smallDiscountReturn', 35.6, 'first-visit'),
  ('largeDiscountReturn', 38.2, 'first-visit'),
  ('smallDiscountDollars', 193, 'first-visit'),
  ('largeDiscountDollars', 109, 'first-visit'),
  ('monthlyMean', 136.76, 'spending-survey'),
  ('monthlyDegree', -85.43, 'spending-survey'),
  ('monthlyPerYear', -1.03, 'spending-survey'),
  ('monthlyWomen', -2.95, 'spending-survey');

CREATE TABLE first_visit_offers (
  promotion_id INTEGER PRIMARY KEY REFERENCES house_promotions (id)
) STRICT;

INSERT INTO first_visit_offers (promotion_id)
SELECT id FROM house_promotions WHERE name IN ('First visit', 'Joining Hi-Pointe Cannabis Rewards', 'Second visit');
