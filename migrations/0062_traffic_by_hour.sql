CREATE TABLE traffic_counter (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  road TEXT NOT NULL,
  place TEXT NOT NULL,
  miles_from_store REAL NOT NULL,
  stations TEXT NOT NULL,
  first_day TEXT NOT NULL,
  last_day TEXT NOT NULL,
  days INTEGER NOT NULL,
  months_missing TEXT NOT NULL,
  source TEXT NOT NULL
) STRICT;

CREATE TABLE traffic_hours (
  direction TEXT NOT NULL CHECK (direction IN ('Eastbound', 'Westbound')),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  days INTEGER NOT NULL,
  vehicle_sums TEXT NOT NULL,
  PRIMARY KEY (direction, weekday)
) STRICT;

INSERT INTO traffic_counter (id, road, place, miles_from_store, stations, first_day, last_day, days, months_missing, source) VALUES
  (1, 'I-64', '0.6 miles west of McKnight Road', 3.7, '006002 eastbound, 006004 westbound', '2025-01-11', '2025-12-30', 284, 'March', 'Federal Highway Administration, Travel Monitoring Analysis System, continuous count stations, 2025');

INSERT INTO traffic_hours (direction, weekday, days, vehicle_sums) VALUES
  ('Eastbound', 1, 41, '[12317,6927,5361,8139,20878,85747,180377,259396,240670,205757,182871,185704,189996,184167,200627,235670,251516,230508,166439,121743,92484,65745,43428,25078]'),
  ('Eastbound', 2, 40, '[11830,7481,5755,8956,22412,91610,197823,265011,246310,216712,192152,194358,196830,186951,205682,241181,261796,243859,184831,130804,100121,75922,48676,29994]'),
  ('Eastbound', 3, 40, '[13605,8100,6057,9082,22106,91133,196080,269550,246792,220158,194674,201366,198238,190649,208688,244092,261830,243985,185629,135211,105156,77256,50026,29576]'),
  ('Eastbound', 4, 41, '[14883,9028,6750,9828,22564,90069,193992,268902,255154,222640,197718,204340,204314,197291,215870,255520,267940,245639,192019,139906,109549,83732,56156,33516]'),
  ('Eastbound', 5, 40, '[15409,9299,6700,9382,20169,78864,164592,244624,230752,209298,193275,201655,204863,204516,217418,245536,243748,223506,188022,141764,109260,94993,74520,50197]'),
  ('Eastbound', 6, 40, '[25665,14075,8442,8165,9881,23882,53554,79891,115302,151353,177205,193338,199927,195854,193785,195683,200075,204074,183388,136066,103667,91559,75619,53185]'),
  ('Eastbound', 7, 42, '[29932,16277,9544,8053,8044,16880,41464,59544,81187,127506,156643,175548,191064,186552,182508,178910,171954,157940,141689,113424,85979,66949,44756,26392]'),
  ('Westbound', 1, 41, '[13287,8118,6426,8102,19171,54808,151927,244048,219824,172274,171048,183014,196290,203790,243370,256078,260681,243742,171098,117602,90102,71730,45102,26919]'),
  ('Westbound', 2, 40, '[12500,7381,5896,7824,19579,59871,168642,264555,235320,187406,178635,190556,201869,211200,244887,256512,255482,242806,188425,130065,100939,88542,61375,32350]'),
  ('Westbound', 3, 40, '[14007,7806,6078,8190,19786,60507,169688,267571,237669,187211,178591,192002,201734,213399,247204,252084,252791,244744,188015,134365,109178,86862,59849,33466]'),
  ('Westbound', 4, 41, '[17601,9900,7218,8893,20168,60224,167295,264583,237699,189395,182489,198584,211508,220121,252609,263704,262532,246186,191605,139682,114454,93906,71437,39812]'),
  ('Westbound', 5, 40, '[18176,10179,7431,8915,18795,55083,146700,235696,210215,177193,181126,201959,216018,224808,240682,243076,236190,218743,174209,131648,110296,105532,96388,62647]'),
  ('Westbound', 6, 40, '[30603,19356,12843,10813,12610,23405,58331,86681,118474,144925,169004,188200,195827,197465,197396,194456,183931,168985,152292,123879,109156,119379,101609,64434]'),
  ('Westbound', 7, 42, '[36663,24258,16537,12890,11998,17486,44258,61140,83402,117768,146504,172245,190340,191113,188399,188548,179610,156393,130808,103856,87006,63825,43488,26943]');

UPDATE ready_projects SET sections = '[{"heading":"The idea","body":"On weekdays, traffic on Highway 40 (I-64) backs up at Skinker Boulevard and McCausland Avenue at set hours. The store is just south of the McCausland Avenue ramps, next to the Hi-Pointe Drive-In. The idea is to reach the drivers who sit in that traffic jam."},{"heading":"Vehicles a day at the interchange, 2025","body":"Highway 40 (I-64), McCausland Ave to Hampton Ave: 167,766 a day. Eastbound 86,590, westbound 81,176.\nHighway 40 (I-64), Big Bend Blvd to McCausland Ave: 168,247 a day. Eastbound 87,312, westbound 80,935.\nI-64 westbound exit to Skinker Blvd: 12,313 a day.\nMcCausland Ave entrance to I-64 westbound: 12,261 a day.\nI-64 eastbound exit to McCausland Ave, northbound: 10,335 a day.\nI-64 eastbound exit to McCausland Ave, southbound: 9,536 a day.\nSkinker Blvd entrance to I-64 eastbound: 8,125 a day.\nMcCausland Ave, the I-64 ramps to Clayton Ave, past the store: 24,417 a day. Northbound 13,754, southbound 10,663.\nSkinker Blvd, Clayton Rd to Forest Park Pkwy: 26,195 a day. Northbound 13,052, southbound 13,143.\nSource: Missouri Department of Transportation, annual average daily traffic by direction, 2025. Each figure is the count for an average day of the year."},{"heading":"The hours","body":"On weekdays, eastbound traffic on I-64 is heaviest from 7 AM to 8 AM, 6,473 vehicles, and from 4 PM to 5 PM, 6,370 vehicles. Westbound it is heaviest from 7 AM to 8 AM, 6,319 vehicles, and from 3 PM to 4 PM, 6,294 vehicles.\nVehicles a day, both directions: Monday 155,612. Tuesday 167,991. Wednesday 169,546. Thursday 169,973. Friday 167,852. Saturday 134,442. Sunday 108,910.\nSource: Federal Highway Administration continuous counter on I-64, 0.6 miles west of McKnight Road, 3.7 miles west of the store. Each figure is the average over the days counted in 2025; March is not in the files. The counter is not at the Skinker interchange; it shows when this stretch of I-64 carries the most traffic."}]' WHERE id = 1;

UPDATE project_sections SET body = 'On weekdays, eastbound traffic on I-64 is heaviest from 7 AM to 8 AM, 6,473 vehicles, and from 4 PM to 5 PM, 6,370 vehicles. Westbound it is heaviest from 7 AM to 8 AM, 6,319 vehicles, and from 3 PM to 4 PM, 6,294 vehicles.
Vehicles a day, both directions: Monday 155,612. Tuesday 167,991. Wednesday 169,546. Thursday 169,973. Friday 167,852. Saturday 134,442. Sunday 108,910.
Source: Federal Highway Administration continuous counter on I-64, 0.6 miles west of McKnight Road, 3.7 miles west of the store. Each figure is the average over the days counted in 2025; March is not in the files. The counter is not at the Skinker interchange; it shows when this stretch of I-64 carries the most traffic.'
WHERE heading = 'The hours' AND body = 'The counts above are not broken down by hour or by day of the week. Counts by hour and by day of the week exist for the federal continuous counter on I-64 about 3.8 miles west of the store. They come into the site when that counter''s monthly station files are added.' AND project_id IN (SELECT project_id FROM ready_project_uses WHERE ready_id = 1);
