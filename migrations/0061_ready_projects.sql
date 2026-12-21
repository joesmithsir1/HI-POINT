CREATE TABLE ready_projects (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('event', 'project')),
  title TEXT NOT NULL,
  goal TEXT NOT NULL,
  sections TEXT NOT NULL,
  materials TEXT NOT NULL
) STRICT;

CREATE TABLE ready_project_uses (
  ready_id INTEGER NOT NULL REFERENCES ready_projects (id),
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (ready_id, account_id)
) STRICT;

INSERT INTO ready_projects (id, position, kind, title, goal, sections, materials) VALUES
  (1, 1, 'project', 'Highway 40 and Skinker traffic jam', 'Reach the drivers held in the weekday traffic jam on Highway 40 (I-64) at Skinker Boulevard and McCausland Avenue, next to the store.', '[{"heading":"The idea","body":"On weekdays, traffic on Highway 40 (I-64) backs up at Skinker Boulevard and McCausland Avenue at set hours. The store is just south of the McCausland Avenue ramps, next to the Hi-Pointe Drive-In. The idea is to reach the drivers who sit in that traffic jam."},{"heading":"Vehicles a day at the interchange, 2025","body":"Highway 40 (I-64), McCausland Ave to Hampton Ave: 167,766 a day. Eastbound 86,590, westbound 81,176.\nHighway 40 (I-64), Big Bend Blvd to McCausland Ave: 168,247 a day. Eastbound 87,312, westbound 80,935.\nI-64 westbound exit to Skinker Blvd: 12,313 a day.\nMcCausland Ave entrance to I-64 westbound: 12,261 a day.\nI-64 eastbound exit to McCausland Ave, northbound: 10,335 a day.\nI-64 eastbound exit to McCausland Ave, southbound: 9,536 a day.\nSkinker Blvd entrance to I-64 eastbound: 8,125 a day.\nMcCausland Ave, the I-64 ramps to Clayton Ave, past the store: 24,417 a day. Northbound 13,754, southbound 10,663.\nSkinker Blvd, Clayton Rd to Forest Park Pkwy: 26,195 a day. Northbound 13,052, southbound 13,143.\nSource: Missouri Department of Transportation, annual average daily traffic by direction, 2025. Each figure is the count for an average day of the year."},{"heading":"The hours","body":"The counts above are not broken down by hour or by day of the week. Counts by hour and by day of the week exist for the federal continuous counter on I-64 about 3.8 miles west of the store. They come into the site when that counter''s monthly station files are added."}]', '[{"itemKey":"traffic:highway","title":"Highway 40 (I-64) past the store: 167,766 vehicles a day","detail":"Eastbound 86,590, Westbound 81,176. 2025.","path":"/local-demographics"},{"itemKey":"company:64","title":"Hi-Pointe Cannabis: Getting there","detail":"Just south of I-64/US-40, next to the Hi-Pointe Drive-In at 1033 McCausland Ave","path":"/hi-pointe"},{"itemKey":"company:27","title":"Hi-Pointe Cannabis: Hours","detail":"Sunday to Wednesday 8 AM to 8 PM. Thursday to Saturday 8 AM to 10 PM","path":"/hi-pointe"},{"itemKey":"company:63","title":"Hi-Pointe Cannabis: Parking","detail":"A free lot at the store","path":"/hi-pointe"},{"itemKey":"company:29","title":"Hi-Pointe Cannabis: Ordering","detail":"Online order for in-store pickup. No delivery","path":"/hi-pointe"}]');
