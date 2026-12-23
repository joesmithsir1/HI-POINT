CREATE TABLE target_findings (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  topic TEXT NOT NULL CHECK (topic IN ('choose', 'avoid', 'when', 'reach')),
  sex TEXT NOT NULL CHECK (sex IN ('any', 'women', 'men')),
  age_from INTEGER NOT NULL,
  age_to INTEGER NOT NULL,
  finding TEXT NOT NULL,
  source_id TEXT NOT NULL REFERENCES group_sources (id)
) STRICT;

INSERT INTO group_sources (id, position, name, covers, url) VALUES
  ('shopper-2025', 15, 'Sweed and Wired Research, Cannabis Shopper Experience Report', '955 adults aged 21 and older in the United States, October 6 to 10, 2025.', 'https://info.sweedpos.com/hubfs/Sweed%20Guides/The-2025-Cannabis-Shopper-Experience%20Report-Sweed.pdf'),
  ('loyalty-2026', 16, 'Sweed, Loyalty Benchmark', '2.1 million shoppers at dispensaries in the United States, January to March 2026.', 'https://www.sweedpos.com/cannabis-loyalty-program-benchmark-report'),
  ('price-response', 17, 'Hollenbeck and Uetake, Taxation and Market Power in the Legal Marijuana Industry', 'Every legal cannabis sale in Washington State. When one store changes its price in a category by 1%, the amount it sells there changes the other way by 2.5% to 3.6%, depending on how it is estimated.', 'https://www.anderson.ucla.edu/sites/default/files/document/2025-08/Taxation%20and%20Market%20Power%20in%20the%20Legal%20Marijuana%20Industry.pdf'),
  ('store-choice', 18, 'Esri, How the Huff model works', 'The standard method retailers use to estimate which store people choose, from the distance to every store. Distance is raised to a power that usually falls between 1.5 and 2.', 'https://pro.arcgis.com/en/pro-app/tool-reference/business-analyst/understanding-huff-model.htm'),
  ('evening-hour', 19, 'MJBizDaily, from Headset register sales', 'Sales by hour in California, Colorado, Nevada, Oregon and Washington, early 2021.', 'https://mjbizdaily.com/?p=244669'),
  ('hours-by-age', 20, 'Forbes, from Headset register sales', 'Sales by hour and generation in California, Colorado, Nevada, Oregon and Washington, 2019.', 'https://www.forbes.com/sites/julieweed/2019/11/23/headsets-cannabis-retail-report-offers-look-into-consumer-preferences/'),
  ('days-of-week', 21, 'Flowhub, Cannabis Industry Statistics', 'Sales by day of the week at dispensaries that use Flowhub registers, 2026.', 'https://www.flowhub.com/cannabis-industry-statistics'),
  ('potency', 22, 'New Frontier Data, Consumer Survey, reported by GreenState', 'Cannabis consumers in the United States, 2023. The report does not say how many.', 'https://www.greenstate.com/business/dispensary-shopping-preference/'),
  ('women-2023', 23, 'The Harris Poll for MedMen', 'Women aged 21 and older in the United States, 2023.', 'https://www.barchart.com/story/news/14893450/national-survey-reveals-more-than-one-third-of-u-s-women-consume-cannabis-but-stigmas-linger'),
  ('alcohol', 24, 'DRINKS, national consumer survey', '550 adults in the United States, January 2026.', 'https://drinks.com/drinks-in-the-news/drinks-survey-finds-40b-gap-between-how-consumers-discover-alcohol-and-how-they-can-buy-it-as-demand-for-embedded-commerce-and-ai-recommendations-surges'),
  ('comfort', 25, 'Quinn Thomas and DHM Research, reported by 9News', 'Cannabis consumers in Oregon, Washington and Colorado. The report gives no percentages.', 'https://www.9news.com/article/money/business/study-how-shopping-for-cannabis-is-different-for-women-vs-men/73-43bd7ccb-8746-4977-b377-8d25737e9cb5');

INSERT INTO target_findings (position, topic, sex, age_from, age_to, finding, source_id) VALUES
  (1, 'choose', 'men', 21, 120, '33% of men say the THC level is the most useful thing to know when they choose a product, against 26% of women.', 'potency'),
  (2, 'choose', 'women', 21, 120, '35% of women who buy at dispensaries prefer to be helped by a woman.', 'women-2023'),
  (3, 'choose', 'any', 55, 120, '33% of consumers aged 55 and older say the THC level is the most useful thing to know when they choose a product.', 'potency'),
  (4, 'choose', 'any', 21, 34, '52% of adults aged 21 to 34 have bought cannabis or THC products in place of alcohol, and 22% do so regularly.', 'alcohol'),
  (5, 'choose', 'any', 21, 120, '74% of shoppers say location is the main reason they choose a dispensary, and 77% say promotions decide where they shop.', 'shopper-2025'),
  (6, 'choose', 'any', 21, 120, '89% are more likely to come back when prices are competitive. 53% say it matters that a store is locally owned.', 'shopper-2025'),
  (7, 'choose', 'any', 21, 120, '76% say what a budtender tells them changes what they buy.', 'shopper-2025'),
  (10, 'avoid', 'women', 21, 120, 'Women are less likely than men to feel comfortable in a dispensary.', 'comfort'),
  (11, 'avoid', 'men', 21, 120, 'Men prefer to shop alone, by a wide margin over women.', 'comfort'),
  (12, 'avoid', 'any', 21, 120, '49% feel overwhelmed by too many products, and 60% want to look on their own before staff help.', 'shopper-2025'),
  (13, 'avoid', 'any', 21, 120, '41% have left a dispensary because its promotions were confusing. 57% stop going when visits are not consistent.', 'shopper-2025'),
  (20, 'when', 'any', 21, 34, 'More than 30% of what Generation Z spends is spent after 7 PM.', 'hours-by-age'),
  (21, 'when', 'any', 21, 45, 'Younger adults start to arrive around 4 PM.', 'hours-by-age'),
  (22, 'when', 'any', 46, 61, 'Generation X shops between the two: later than baby boomers and earlier than younger adults.', 'hours-by-age'),
  (23, 'when', 'any', 62, 120, 'Baby boomers buy more in the morning than any younger group.', 'hours-by-age'),
  (24, 'when', 'any', 21, 120, 'Friday brings in 18% of the week, Saturday 15%, and Sunday the least at 12%.', 'days-of-week'),
  (30, 'reach', 'any', 21, 120, '41% find a new dispensary because someone told them about it.', 'shopper-2025'),
  (31, 'reach', 'any', 21, 34, '55% of Generation Z shoppers expect offers that match what they already buy.', 'shopper-2025'),
  (32, 'reach', 'any', 21, 120, '59.7% of rewards members buy again, against 24.1% of everyone else. Members open 28.2% of marketing emails.', 'loyalty-2026');

INSERT INTO group_figures (key, value, source_id) VALUES
  ('priceResponse', 2.71, 'price-response'),
  ('eveningHourShare', 5.85, 'evening-hour'),
  ('sundayShare', 12, 'days-of-week'),
  ('mondayShare', 13, 'days-of-week'),
  ('tuesdayShare', 13, 'days-of-week'),
  ('wednesdayShare', 14, 'days-of-week'),
  ('thursdayShare', 14, 'days-of-week'),
  ('fridayShare', 18, 'days-of-week'),
  ('saturdayShare', 15, 'days-of-week'),
  ('onlineOrderDollars', 68.01, 'flowhub'),
  ('walkInOrderDollars', 50.56, 'flowhub');
