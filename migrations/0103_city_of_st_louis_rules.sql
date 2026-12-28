INSERT INTO regulation_areas (id, slug, position, title, point, basis) VALUES (15, 'city-of-st-louis', 0, 'City of St. Louis', 'The city controls the store’s hours, signs, windows, lighting and cameras. State rules do not replace these.', 'From a published copy of Chapter 26.70 of the city code, read December 27, 2026. The city passed it in Ordinance 70982 (June 25, 2019) and changed it in Ordinances 71633 (February 16, 2023) and 71897 (October 11, 2024). Ask the Zoning Section, 314-622-3666, before paying for a sign, a window or a change to the building.');

INSERT INTO regulation_topics (id, area_id, slug, position, title, point, basis, notes, columns, checkable) VALUES
  (30, 15, 'walk-the-store', 1, 'Walk the store', 'Fifteen things the city requires of a dispensary. Walk the store and check off each one that is in place.', '', '["The code does not say whether a sidewalk board or a banner counts as a temporary sign. Ask before using one."]', '["What the city requires", "Where it is written"]', 1),
  (31, 15, 'city-and-state', 2, 'City rules beside state rules', 'Where the city and the state both have a rule, the store has to meet both.', '', '[]', '["Subject", "City of St. Louis", "State of Missouri", "What it means for the store", "Source"]', 0),
  (32, 15, 'zoning', 3, 'Zoning, sales windows and curbside', 'A dispensary is allowed by right in six of the city’s zoning districts. A sales window or curbside pickup needs a hearing in every district.', '', '[]', '["Subject", "Rule", "Source"]', 0),
  (33, 15, 'public-events', 4, 'Events on city streets and parks', 'An event entirely on private property needs no special event permit. One that is open to the public and uses a street, sidewalk or park does.', '', '[]', '["Subject", "Rule", "Source"]', 0),
  (34, 15, 'possession', 5, 'Possession and smoking in the city', 'The city stopped ticketing adults for small amounts in 2021. State law now sets the limits.', '', '[]', '["Subject", "Rule", "Source"]', 0),
  (35, 15, 'ask-the-city', 6, 'What to ask the city', 'Four answers the published rules do not give.', '', '[]', '["Question", "Who answers it"]', 1);

INSERT INTO regulation_rows (id, topic_id, position, cells) VALUES
  (229, 30, 1, '["The store is open only between 8:00 AM and 10:00 PM, any day of the week.", "City Code 26.70.040(B)(5)"]'),
  (230, 30, 2, '["Every sign is on a wall, no higher than 15 feet above the ground and not above the roof.", "City Code 26.70.040(B)(7)"]'),
  (231, 30, 3, '["There are no freestanding signs and no temporary signs.", "City Code 26.70.040(B)(6)"]'),
  (232, 30, 4, '["Every sign had a city permit before it went up.", "City Code 26.70.040(B)(6)"]'),
  (233, 30, 5, '["No rope or cord LED lights frame the windows or doors.", "City Code 26.70.040(B)(9)"]'),
  (234, 30, 6, '["Windows and doors are covered only by blinds or curtains, not by boards, mesh or grates.", "City Code 26.70.040(B)(8)"]'),
  (235, 30, 7, '["A sign inside says that medical purchases need a patient or caregiver ID, and that adult purchases need a photo ID showing age 21 or older.", "City Code 26.70.040(B)(3)"]'),
  (236, 30, 8, '["The state license is posted inside where the public can see it.", "City Code 26.70.040(A)(10)"]'),
  (237, 30, 9, '["Cameras run at all times, and recordings are kept for at least 90 days and given to police on request.", "City Code 26.70.040(A)(2)"]'),
  (238, 30, 10, '["Cash and marijuana are kept in a fireproof vault or safe that is built into the building.", "City Code 26.70.040(A)(3)"]'),
  (239, 30, 11, '["Fire and burglar alarms are watched by a central monitoring company.", "City Code 26.70.040(A)(4)"]'),
  (240, 30, 12, '["Outside and parking lot lights are on from dusk to dawn, at 1.5 foot-candles or brighter.", "City Code 26.70.040(A)(5)"]');

INSERT INTO regulation_rows (id, topic_id, position, cells) VALUES
  (241, 30, 13, '["Marijuana waste is in secured containers that only the store can open.", "City Code 26.70.040(A)(7)"]'),
  (242, 30, 14, '["Nobody consumes marijuana on the property, including in a parked car.", "City Code 26.70.040(A)(11) and (B)(4)"]'),
  (243, 30, 15, '["Marijuana cannot be seen from outside, and all of it is stored, shown and sold inside the building.", "City Code 26.70.040(A)(13)"]'),
  (244, 31, 1, '["Opening hours", "8:00 AM to 10:00 PM, every day.", "No limit.", "The city limit applies.", "City Code 26.70.040(B)(5); 19 CSR 100-1.180"]'),
  (245, 31, 2, '["Windows", "May be covered only by blinds or curtains.", "Windows onto the sales floor must be obscured.", "Use blinds or curtains. They meet both.", "City Code 26.70.040(B)(8); 1.100(4)(B); DCR Facility FAQ"]'),
  (246, 31, 3, '["State license", "Posted inside where the public can see it.", "Posted within 20 feet of the main entrance.", "Post it inside, within 20 feet of the entrance, facing the public.", "City Code 26.70.040(A)(10); 1.100(4)(A)"]'),
  (247, 31, 4, '["Signs and advertising", "Wall signs only at the store, with permits.", "No limit on where or in what medium an ad runs. Four limits on what it says.", "The city limits signs on the building only. Ask the Zoning Section about billboards.", "City Code 26.70.040(B)(6)-(7); 1.100(5)"]'),
  (248, 31, 5, '["Distance from schools, child care centers and churches", "No distance required.", "1,000 feet for a new facility, unless the local government allows less.", "Matters only for a new or moved store.", "City Code 26.70.040(C); Art. XIV §2.5(4)"]'),
  (249, 31, 6, '["Odor", "None that can be noticed past the property line.", "Odor plans apply to cultivation and manufacturing.", "Keep odor on the property. The grow follows its own city’s rules.", "City Code 26.70.040(A)(6) and (A)(8); 1.160(2)(B)"]'),
  (250, 32, 1, '["Where a dispensary is allowed", "By right in districts G, H, I, J, K and L. In district F it needs a conditional use permit. It is not allowed in districts A through E.", "City Code 26.70.030"]'),
  (251, 32, 2, '["Curbside pickup, a sales window or extended hours", "A conditional use permit is needed in districts F through L. The code does not say what counts as extended hours.", "City Code 26.70.030"]'),
  (252, 32, 3, '["Conditional use permit", "The Zoning Section holds a hearing where neighbors can speak. The Board of Public Service makes the final decision. It can be appealed to the Board of Adjustment.", "City of St. Louis, Conditional Use Hearings"]');

INSERT INTO regulation_rows (id, topic_id, position, cells) VALUES
  (253, 33, 1, '["When a permit is needed", "For a parade, run, street fair, festival or concert that is open to the public and on city property. Any use of a street or sidewalk needs a street permit too.", "City of St. Louis, Special Event Permit"]'),
  (254, 33, 2, '["How early to apply", "At least 30 days ahead on the current city page. An older city page says 60 days. Plan for 60.", "City of St. Louis, Special Event Permit; Obtain a Special Event Permit"]'),
  (255, 33, 3, '["Insurance", "General liability insurance that names the City of St. Louis, for as long as the permit lasts.", "City of St. Louis, Requirements for All Special Event Permits"]'),
  (256, 33, 4, '["Tents", "A tent on city property needs a Board of Public Service permit, 314-622-4627.", "City of St. Louis, Tent and Temporary Structure Policies"]'),
  (257, 33, 5, '["Marijuana at a city event", "None may be sold, given away or stored there. State rules keep every sale and free product inside the dispensary.", "DCR guidance, February 9, 2023; 1.140(3)"]'),
  (258, 34, 1, '["Possession and home growing", "City police no longer write tickets for 2 ounces or less, or for up to six plants. State law lets adults 21 and older have up to 3 ounces.", "Board Bill 132, signed December 2021; Art. XIV §2.10(1)(a)"]'),
  (259, 34, 2, '["Smoking in public", "A civil penalty of up to $100 under state law, outside an area licensed for it.", "Art. XIV §2.10(4)"]'),
  (260, 34, 3, '["Consumption lounges and cannabis cafes", "No city license for them was found as of December 20, 2026. A bill to allow cafes was announced in 2024. Lounges here run as private clubs.", "KFVS, May 1, 2024; Art. XIV §2.5(6)"]'),
  (261, 35, 1, '["Which zoning district is 1015 McCausland Avenue in, and does the store have any conditions on its permit?", "Zoning Section, 314-622-3666"]'),
  (262, 35, 2, '["Do a sidewalk board, a banner and a flag count as temporary signs?", "Zoning Section, 314-622-3666"]'),
  (263, 35, 3, '["Does the city allow a marijuana event at a bar or restaurant that has filed the state notice?", "City Excise Division"]'),
  (264, 35, 4, '["Can neighbors hold an event with the store on the store’s own lot without a city permit?", "Office of Special Events, 314-589-6640"]');

INSERT INTO regulation_row_factors (row_id, factor) VALUES (229, 'local'), (230, 'local'), (230, 'ads'), (231, 'local'), (231, 'ads'), (231, 'event'), (232, 'local'), (232, 'ads'), (233, 'local'), (233, 'ads'), (234, 'local'), (235, 'local'), (235, 'patients'), (236, 'local'), (237, 'local'), (237, 'incident'), (238, 'local'), (238, 'money'), (238, 'product'), (239, 'local'), (239, 'incident'), (240, 'local'), (241, 'local'), (241, 'product'), (242, 'local'), (242, 'consumption'), (242, 'event'), (243, 'local'), (243, 'product'), (243, 'event'), (244, 'local'), (245, 'local'), (245, 'ads'), (246, 'local'), (247, 'local'), (247, 'ads'), (247, 'media'), (248, 'local'), (248, 'ownership'), (249, 'local');

INSERT INTO regulation_row_factors (row_id, factor) VALUES (249, 'growing'), (250, 'local'), (250, 'ownership'), (251, 'local'), (251, 'delivery'), (252, 'local'), (252, 'ownership'), (253, 'local'), (253, 'event'), (254, 'local'), (254, 'event'), (255, 'local'), (255, 'event'), (255, 'money'), (256, 'local'), (256, 'event'), (257, 'local'), (257, 'event'), (257, 'product'), (258, 'local'), (258, 'consumption'), (259, 'local'), (259, 'consumption'), (259, 'event'), (260, 'local'), (260, 'consumption'), (261, 'local'), (261, 'ownership'), (262, 'local'), (262, 'ads'), (262, 'event'), (263, 'local'), (263, 'event'), (263, 'alcohol'), (263, 'consumption'), (264, 'local'), (264, 'event');

UPDATE regulation_rows SET cells = '["Hours", "Not set by state rule. The City of St. Louis allows a dispensary to open from 8:00 AM to 10:00 PM, every day (City Code 26.70.040(B)(5), last amended by Ordinance 71897, effective October 11, 2024).", "19 CSR 100-1.180; St. Louis Ord. 71897"]' WHERE id = 9;
