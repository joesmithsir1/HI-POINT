INSERT INTO company_chapters (id, slug, position, title, point, kind, as_of) VALUES (1, 'company', 1, 'The company', 'Hi-Pointe Cannabis is the store of SLCC, LLC, a St. Louis company that holds a dispensary license, a cultivation license and a manufacturing license.', 'facts', '2026-12-08');

INSERT INTO company_items (id, chapter_id, position, label, value, detail, source, happened_on, headline, rows_title) VALUES
  (1, 1, 1, 'Legal name', 'SLCC, LLC, doing business as Hi-Pointe Cannabis', 'Press in 2024 called the company St. Louis Cannabis Company.', 'National Labor Relations Board cases 14-RC-330691 and 14-CA-334381; Greenway Magazine, February 21, 2024', '', 0, ''),
  (2, 1, 2, 'Licenses', 'Three: dispensary, cultivation and manufacturing', 'The dispensary license is DIS000210. The cultivation license grows Lush Gardens sun-grown flower. The manufacturing license makes Lush Labs.', 'Hi-Pointe Cannabis website; Leafly listing; STLtoday advertiser content, August 21, 2026', '', 1, ''),
  (3, 1, 3, 'Dispensary license number', 'DIS000210', '', 'Missouri Division of Cannabis Regulation Verified Dispensary Map, updated December 10, 2026', '', 1, ''),
  (4, 1, 4, 'Stores', 'One, at 1015 McCausland Ave', 'The store describes itself as independent and locally operated, and as the retail arm of a vertically integrated Missouri company.', 'Hi-Pointe Cannabis website, read December 8, 2026', '', 1, ''),
  (5, 1, 5, 'House brands', 'Three: Lush Gardens, Lush Labs and 1st Smoke', 'Lush Gardens is flower. Lush Labs is craft solventless rosin and hash. 1st Smoke is distillate vapes and pre-rolls.', 'Hi-Pointe Cannabis website; Greenway Magazine, April 2, 2025', '', 1, ''),
  (6, 1, 6, 'Ownership', 'St. Louis-area owned', 'The state does not publish owner names. The basis is that SLCC is a St. Louis company, as shown in National Labor Relations Board filings and Greenway Magazine coverage.', 'National Labor Relations Board filings; Greenway Magazine', '', 1, ''),
  (7, 1, 7, 'Chief executive', 'David Alport, named chief executive of SLCC, LLC in 2019', 'He opened two licensed dispensaries in Portland, Oregon, in 2014. No 2026 source confirms his current role.', 'Greenway Magazine, August 6, 2020', '', 0, ''),
  (8, 1, 8, 'Cultivation site', '7379 Pagedale Industrial Ct, St. Louis', 'SLCC, LLC is the original 2019 cultivation licensee at this address and operates it today, growing Lush Gardens.', 'Missouri cultivation license awards, December 26, 2019', '', 0, '');

INSERT INTO company_chapters (id, slug, position, title, point, kind, as_of) VALUES (2, 'history', 2, 'History', 'SLCC, LLC was an original Missouri cultivation licensee in December 2019. Its store traded as Blue Sage Cannabis Deli from February 23, 2024 under a management agreement, and trades under its own name again in 2026.', 'timeline', '2026-12-08');

INSERT INTO company_items (id, chapter_id, position, label, value, detail, source, happened_on, headline, rows_title) VALUES
  (9, 2, 1, '2019', 'David Alport is named chief executive of SLCC, LLC.', 'He opened two licensed dispensaries in Portland, Oregon, in 2014.', 'Greenway Magazine, August 6, 2020', '2019-01-01', 0, ''),
  (10, 2, 2, 'December 26, 2019', 'SLCC, LLC is awarded a Missouri cultivation license at 7379 Pagedale Industrial Ct.', 'It is one of 14 original cultivation licenses issued at St. Louis-area addresses, out of 60 statewide.', 'Missouri cultivation license awards, December 26, 2019', '2019-12-26', 0, ''),
  (11, 2, 3, 'November 27, 2023', 'United Food and Commercial Workers Local 655 petitions to represent the store''s budtenders.', 'The petition covered full-time and regular part-time budtenders at 1015 McCausland Ave. Three employees were eligible to vote.', 'National Labor Relations Board case 14-RC-330691', '2023-11-27', 0, ''),
  (12, 2, 4, 'January 8, 2024', 'Ballots in the union election are counted.', 'The tally records two votes against and two challenged ballots that could not change the result.', 'National Labor Relations Board case 14-RC-330691', '2024-01-08', 0, ''),
  (13, 2, 5, 'January 19, 2024', 'The election results are certified. No union is certified.', '', 'National Labor Relations Board case 14-RC-330691', '2024-01-19', 0, ''),
  (14, 2, 6, 'January 26, 2024', 'UFCW Local 655 files an unfair labor practice charge against the company.', 'The charge alleged discharge, changed terms of employment, and coercive statements and actions. It was amended on February 28, 2024.', 'National Labor Relations Board case 14-CA-334381', '2024-01-26', 0, ''),
  (15, 2, 7, 'February 23, 2024', 'The store opens as Blue Sage Cannabis Deli.', 'Show-Me Organics, a vertically integrated Kansas City company with the brands Vivid, Buoyant Bob and Missouri''s Own, ran the store under a management agreement with SLCC. The agreement also covered SLCC''s manufacturing (Lush Labs) and its cultivation license, which had not yet started. SLCC kept majority ownership of its licenses, and a supply agreement with Vivid supported the deal.', 'Greenway Magazine, February 21, 2024; Riverfront Times, 2024', '2024-02-23', 0, ''),
  (16, 2, 8, 'May 24, 2024', 'The National Labor Relations Board General Counsel dismisses the unfair labor practice charge.', '', 'National Labor Relations Board case 14-CA-334381', '2024-05-24', 0, ''),
  (17, 2, 9, 'April 2025', '1st Smoke launches: distillate vapes and pre-rolls.', '', 'Greenway Magazine, April 2, 2025', '2025-04-02', 0, ''),
  (18, 2, 10, 'May 2025', 'The store gives a share of sales to Forest Park Forever after the May 2025 tornado.', 'Show-Me Organics still operated the store as Blue Sage at this time.', 'Greenway Magazine, May 20, 2025', '2025-05-20', 0, ''),
  (19, 2, 11, 'By August 6, 2026', 'The store trades as Hi-Pointe Cannabis again.', 'No announcement of the change was found. The store''s website calls it Hi-Pointe Cannabis, formerly Blue Sage Cannabis Deli, and Blue Sage''s own website lists no St. Louis store. A customer review dated August 6, 2026 says the store had recently switched and that a purchase made under Blue Sage was not honored after the switch. Blue Sage operates a separate store in Valley Park, at 2093 Smizer Station Rd.', 'Hi-Pointe Cannabis website and Blue Sage Cannabis Deli website, read December 8, 2026', '2026-08-06', 0, ''),
  (20, 2, 12, 'August 21, 2026', 'STLtoday publishes the company''s advertiser content, "A Local Approach to Cannabis Retail."', '', 'STLtoday advertiser content, August 21, 2026', '2026-08-21', 0, ''),
  (21, 2, 13, 'September 19, 2026', 'The store runs a Forest Park Balloon Race special.', '', '', '2026-09-19', 0, ''),
  (22, 2, 14, 'October 2 to November 26, 2026', 'Playlist Live: an in-store DJ performance every Friday.', 'The series was announced on September 9, 2026 through advertiser content on STLtoday.', 'STLtoday advertiser content, September 9, 2026', '2026-10-02', 0, ''),
  (23, 2, 15, 'December 5, 2026', 'Playlist Live ends with a DJ battle.', '', 'STLtoday advertiser content, September 9, 2026', '2026-12-05', 0, '');

INSERT INTO company_chapters (id, slug, position, title, point, kind, as_of) VALUES (3, 'store', 3, 'The store', 'One store at 1015 McCausland Ave, at the southwest corner of Forest Park. It serves adult-use customers and medical patients, and its deli counter weighs flower to order from 1 gram.', 'facts', '2026-12-08');

INSERT INTO company_items (id, chapter_id, position, label, value, detail, source, happened_on, headline, rows_title) VALUES
  (24, 3, 1, 'Address', '1015 McCausland Ave, St. Louis, MO 63117', 'At Clayton Ave, in St. Louis City, at the southwest corner of Forest Park.', '', '', 0, ''),
  (25, 3, 2, 'Phone', '(314) 677-1110', '', 'Missouri Division of Cannabis Regulation Verified Dispensary Map, updated December 10, 2026', '', 0, ''),
  (26, 3, 3, 'Customers', 'Adult-use customers 21 and over, and registered Missouri medical patients', '', '', '', 0, ''),
  (27, 3, 4, 'Hours', 'Sunday to Wednesday 8 AM to 8 PM. Thursday to Saturday 8 AM to 10 PM', '', '', '', 0, ''),
  (28, 3, 5, 'Payment', 'Cash, an on-site ATM and Dutchie Pay. No credit cards', '', '', '', 0, ''),
  (29, 3, 6, 'Ordering', 'Online order for in-store pickup. No delivery', '', '', '', 0, ''),
  (30, 3, 7, 'Deli counter', 'Flower weighed to order from 1 gram', 'The format was kept from the Blue Sage period.', '', '', 0, ''),
  (31, 3, 8, 'Loyalty program', 'Hi-Pointe Cannabis Rewards: 20% off for joining and 3% back on every purchase', 'One point is $1 off. Points never expire. Members get double points in their birthday month and 20% off on their birthday.', 'Hi-Pointe Cannabis website, read December 8, 2026', '', 0, ''),
  (32, 3, 9, 'Standing discounts on the website', '25% off a first visit, 20% off every day from 9:00 to 11:59 AM, and 25% off for military veterans', 'Seniors, students, teachers, industry workers and low-income customers (shown on the medical card) get 15% off. The website says discounts do not combine and the best one applies.', 'Hi-Pointe Cannabis website, read December 8, 2026', '', 0, ''),
  (33, 3, 10, 'Name', 'The website explains that High Point, Hi Point and Hi-Pointe are the same store', 'The website also calls the store Hi-Pointe Cannabis, formerly Blue Sage Cannabis Deli.', 'Hi-Pointe Cannabis website, read December 8, 2026', '', 0, '');

INSERT INTO company_chapters (id, slug, position, title, point, kind, as_of) VALUES (4, 'brands', 4, 'House brands and cultivation', 'Three house brands: Lush Gardens flower, Lush Labs solventless concentrates, and 1st Smoke distillate vapes and pre-rolls. The company grows at 7379 Pagedale Industrial Ct.', 'facts', '2026-12-08');

INSERT INTO company_items (id, chapter_id, position, label, value, detail, source, happened_on, headline, rows_title) VALUES
  (34, 4, 1, 'Lush Gardens', 'Flower, grown under the company''s cultivation license', 'The store describes it as sun-grown flower. It is grown at 7379 Pagedale Industrial Ct, St. Louis.', 'Hi-Pointe Cannabis website; STLtoday advertiser content, August 21, 2026', '', 0, ''),
  (35, 4, 2, 'Lush Labs', 'Craft solventless rosin and hash, made under the company''s manufacturing license', '', 'Hi-Pointe Cannabis website', '', 0, ''),
  (36, 4, 3, '1st Smoke', 'Distillate vapes and pre-rolls, launched April 2025', '', 'Greenway Magazine, April 2, 2025', '', 0, ''),
  (37, 4, 4, 'Dispensaries carrying Lush Labs', '14 in Missouri, including Hi-Pointe', 'The list was last updated on December 5, 2026.', 'Headset store list, updated December 5, 2026', '', 0, 'The 14 Missouri dispensaries carrying Lush Labs'),
  (38, 4, 5, 'Lush Labs sales in Missouri', 'Under $50,000 in November 2026, an outside estimate', 'The estimate is down 75% from a year earlier. Lush Labs ranked 46th in Missouri concentrates, from a peak of 24th in November 2024. These are third-party estimates, not the company''s own figures.', 'Headset brand page, read December 8, 2026', '', 0, '');

INSERT INTO company_chapters (id, slug, position, title, point, kind, as_of) VALUES (5, 'marketing', 5, 'Marketing and community', 'In-store DJ nights, a ticket-stub pre-roll offer and Forest Park tie-ins.', 'facts', '2026-12-08');

INSERT INTO company_items (id, chapter_id, position, label, value, detail, source, happened_on, headline, rows_title) VALUES
  (39, 5, 1, 'Playlist Live', 'An in-store DJ performance every Friday from October 2 to November 26, 2026', 'The series ended in a DJ battle on December 5, 2026. It was promoted through paid advertiser content on STLtoday.', 'STLtoday advertiser content, September 9, 2026', '', 0, ''),
  (40, 5, 2, 'Ticket to Toke', 'A one-cent pre-roll for customers showing a ticket to a sporting event or concert', '', '', '', 0, ''),
  (41, 5, 3, 'Forest Park Balloon Race', 'A special on September 19, 2026', '', '', '', 0, ''),
  (42, 5, 4, 'Forest Park Forever', 'A share of sales after the May 2025 tornado, while the store traded as Blue Sage', '', 'Greenway Magazine, May 20, 2025', '', 0, ''),
  (43, 5, 5, 'Advertiser content', '"A Local Approach to Cannabis Retail," STLtoday, August 21, 2026', '', 'STLtoday advertiser content, August 21, 2026', '', 0, '');

INSERT INTO company_chapters (id, slug, position, title, point, kind, as_of) VALUES (6, 'reviews', 6, 'Customer reviews', 'Google rating 4.8 from 527 ratings. Staff is the most common subject of reviews. The low reviews are about price, wait times and a few service encounters.', 'facts', '2026-11-05');

INSERT INTO company_items (id, chapter_id, position, label, value, detail, source, happened_on, headline, rows_title) VALUES
  (44, 6, 1, 'Google rating', '4.8 stars from 527 ratings', '', '', '', 0, ''),
  (45, 6, 2, 'Google reviews read', '239, dated September 6, 2025 to November 5, 2026, averaging 4.84 stars', '', '', '', 0, ''),
  (46, 6, 3, 'One-star and two-star reviews', '8 of 239', 'August 2026 brought three: two on price and one on a leaking cartridge return. One of the price reviews said ounces cost $80 to $160 more than nearby stores, the other 20% to 30% more. Others concern a 30-minute wait for a pre-order (February 2026), stems in an ounce (March 2026), the change from Blue Sage (August 2026) and the door locked after the posted 8 AM opening (October 2026).', '', '', 0, ''),
  (47, 6, 4, 'Owner replies', '73 of 239 reviews', '', '', '', 0, ''),
  (48, 6, 5, 'Most common subjects', 'Staff in 78 reviews, price in 31, products in 28', 'Wait is the subject of 12 reviews, quality of 7 and the loyalty program of 7.', '', '', 0, ''),
  (49, 6, 6, 'Staff named in reviews', 'One staff member is named in 35 reviews', 'Nine other staff members are named in 1 to 7 reviews each.', '', '', 0, '');

INSERT INTO company_chapters (id, slug, position, title, point, kind, as_of) VALUES (7, 'labor', 7, 'Labor record', 'A union petition in November 2023 ended in January 2024 with no union certified. An unfair labor practice charge filed that month was dismissed on May 24, 2024.', 'facts', '2026-12-08');

INSERT INTO company_items (id, chapter_id, position, label, value, detail, source, happened_on, headline, rows_title) VALUES
  (50, 7, 1, 'Union petition', 'UFCW Local 655 petitioned on November 27, 2023 to represent the store''s budtenders', 'The petition covered full-time and regular part-time budtenders at 1015 McCausland Ave. Three employees were eligible to vote.', 'National Labor Relations Board case 14-RC-330691', '', 0, ''),
  (51, 7, 2, 'Election', 'Ballots were counted on January 8, 2024: two votes against', 'Two challenged ballots could not change the result. The results were certified on January 19, 2024, so no union was certified.', 'National Labor Relations Board case 14-RC-330691', '', 0, ''),
  (52, 7, 3, 'Unfair labor practice charge', 'Filed by UFCW Local 655 on January 26, 2024 and dismissed on May 24, 2024', 'The charge alleged discharge, changed terms of employment, and coercive statements and actions. It was amended on February 28, 2024. The National Labor Relations Board General Counsel dismissed it.', 'National Labor Relations Board case 14-CA-334381', '', 0, '');

INSERT INTO company_chapters (id, slug, position, title, point, kind, as_of) VALUES (8, 'market', 8, 'Place in the St. Louis market', 'One of ten St. Louis-area owned companies, and one of five St. Louis-area retailers that grow their own flower.', 'facts', '2026-12-10');

INSERT INTO company_items (id, chapter_id, position, label, value, detail, source, happened_on, headline, rows_title) VALUES
  (53, 8, 1, 'Ownership group', 'St. Louis-area owned, one of ten such companies', 'The ten companies run 26 of the 77 St. Louis-area dispensaries that have an address on the state map, 34%. They are Kind Goods (7 stores), SWADE (6), Root 66 (5), North (2), Hi-Pointe, Heya, Luxury Leaf, Current Cannabis, Feel State Florissant and VIBE City.', 'Missouri Division of Cannabis Regulation Verified Dispensary Map, updated December 10, 2026; company statements and press coverage', '', 0, ''),
  (54, 8, 2, 'Grows its own flower', 'One of five St. Louis-area retailers that do', 'The five are Hi-Pointe (SLCC), Kind Goods (High Fidelity), SWADE (BeLeaf), Heya and VIBE. Root 66 says it grows its own brand; the location is not published.', 'Missouri Division of Cannabis Regulation Verified Dispensary Map, updated December 10, 2026; company statements and press coverage', '', 0, ''),
  (55, 8, 3, 'Original cultivation license', 'One of 14 issued at St. Louis-area addresses, out of 60 statewide', 'The licenses were awarded on December 26, 2019. Nine of the 14 are tied to a named operator today.', 'Missouri cultivation license awards, December 26, 2019', '', 0, ''),
  (56, 8, 4, 'Area counted', 'St. Louis City and St. Louis, St. Charles, Jefferson, Franklin, Lincoln and Warren counties', 'Ownership comes from company statements, press coverage and court filings. The state does not publish owner names.', 'Missouri Division of Cannabis Regulation Verified Dispensary Map, updated December 10, 2026; company statements and press coverage', '', 0, '');

INSERT INTO company_item_rows (item_id, position, name, place, note) VALUES
  (37, 1, 'Blue Sage Cannabis Deli - Valley Park (Scramble Partners, LLC)', 'Valley Park, Missouri', 'Concentrates, Flower, Tincture & Sublingual'),
  (37, 2, 'Feel State - Florissant, MO', 'Florissant, Missouri', 'Concentrates, Flower, Pre-Roll, Tincture & Sublingual'),
  (37, 3, 'Hi-Pointe Cannabis', 'St. Louis, Missouri', 'Concentrates, Pre-Roll, Tincture & Sublingual'),
  (37, 4, 'ReLeaf Resources', 'Grandview, Missouri', 'Concentrates'),
  (37, 5, 'Blue Sage Cannabis Deli - Farmington', 'Farmington, Missouri', 'Concentrates, Pre-Roll, Tincture & Sublingual'),
  (37, 6, 'Vertical Dispensary - Saint Joseph', 'Saint Joseph, Missouri', 'Concentrates, Pre-Roll, Tincture & Sublingual'),
  (37, 7, 'Blue Sage Cannabis Deli - Lebanon', 'Lebanon, Missouri', 'Concentrates'),
  (37, 8, 'Blue Sage Cannabis Deli - Carthage', 'Carthage, Missouri', 'Concentrates, Pre-Roll, Tincture & Sublingual'),
  (37, 9, 'Fresh Karma Dispensary - Columbia', 'Columbia, Missouri', 'Concentrates, Pre-Roll'),
  (37, 10, 'Blue Sage Cannabis Deli - Belton', 'Belton, Missouri', 'Concentrates, Tincture & Sublingual'),
  (37, 11, 'Stairway Cannabis Blue Springs', 'Blue Springs, Missouri', 'Concentrates'),
  (37, 12, 'The Heights Cannabis', 'Maryland Heights, Missouri', 'Concentrates'),
  (37, 13, 'Fresh Karma - Warrensburg', 'Warrensburg, Missouri', 'Concentrates'),
  (37, 14, 'Stairway Cannabis Branson', 'Branson, Missouri', 'Concentrates, Pre-Roll');
