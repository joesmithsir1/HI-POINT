CREATE TABLE organizations_next (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('business', 'person', 'community', 'school', 'culture', 'cannabis', 'publication', 'government')),
  name TEXT NOT NULL,
  about TEXT NOT NULL,
  place TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  link TEXT NOT NULL,
  source TEXT NOT NULL,
  as_of TEXT NOT NULL,
  updated_at INTEGER,
  updated_by TEXT NOT NULL DEFAULT '',
  removed_at INTEGER,
  tie TEXT NOT NULL DEFAULT '' CHECK (tie IN ('', 'worked', 'tied', 'unknown')),
  tie_text TEXT NOT NULL DEFAULT '',
  way_in TEXT NOT NULL DEFAULT ''
) STRICT;

INSERT INTO organizations_next (id, position, kind, name, about, place, phone, email, link, source, as_of, updated_at, updated_by, removed_at)
SELECT id, position, kind, name, about, place, phone, email, link, source, as_of, updated_at, updated_by, removed_at FROM organizations;

DROP TABLE organizations;

ALTER TABLE organizations_next RENAME TO organizations;

CREATE INDEX organizations_position ON organizations (position);

UPDATE organizations SET kind = 'culture' WHERE name IN ('Forest Park Forever', 'Hi-Pointe Theatre');

UPDATE organizations SET tie = 'worked' WHERE kind = 'business' AND updated_at IS NULL;

UPDATE organizations SET tie = 'unknown' WHERE kind = 'business' AND updated_at IS NOT NULL;

UPDATE organizations SET tie = 'worked' WHERE kind = 'cannabis';

UPDATE organizations SET tie = 'unknown', tie_text = '', way_in = 'The store’s website says it takes part in Dogtown events. Ask what the St. Patrick’s Day festival still needs.' WHERE name = 'Dogtown United';

UPDATE organizations SET tie = 'unknown', tie_text = 'The store pledged it a share of sales from May 19 to 31, 2025.', way_in = 'Ask what came of the 2025 gift, then offer a volunteer day with customers.' WHERE name = 'Forest Park Forever';

UPDATE organizations SET tie = 'unknown', tie_text = '', way_in = 'It is on the same street. Ask about renting it for a film night before asking about a sponsorship.' WHERE name = 'Hi-Pointe Theatre';

UPDATE organizations SET tie = 'unknown', tie_text = '', way_in = 'A food drive at the store needs no money from a cannabis company.' WHERE name = 'St. Louis Area Foodbank';

UPDATE organizations SET tie = 'unknown', tie_text = '', way_in = 'A food drive at the store needs no money from a cannabis company.' WHERE name = 'Operation Food Search';

UPDATE organizations SET tie = 'unknown', tie_text = 'Key Cannabis sponsors another charity’s dog festival.', way_in = 'Write to the sponsorship address and ask for its policy on cannabis companies.' WHERE name = 'Stray Rescue of St. Louis';

UPDATE organizations SET tie = 'tied', tie_text = 'Named by the state cannabis trade association.', way_in = 'Ask about a record-clearing day near the store.' WHERE name = '3 Daughters and 1000 Sons';

UPDATE organizations SET tie = 'worked', tie_text = 'From The Earth, a Kansas City dispensary company, rounds up purchases for it.', way_in = 'Ask how the round-up is set up at the register.' WHERE name = 'Canna Convict Project';

UPDATE organizations SET tie = 'tied', tie_text = 'Named by the state cannabis trade association.', way_in = 'It is national. Ask what it does in Missouri.' WHERE name = 'Last Prisoner Project';

UPDATE organizations SET tie = 'tied', tie_text = 'Named by the state cannabis trade association.', way_in = 'Ask what a work day at its St. Louis village looks like.' WHERE name = 'Veterans Community Project';

UPDATE organizations SET tie = 'worked', tie_text = 'SWADE presents its podcast.', way_in = 'Pitch a story about the food and drink side, not the store.' WHERE name = 'Sauce Magazine';

UPDATE organizations SET tie = 'worked', tie_text = 'Runs a cannabis section. Proper and Kind Goods have paid for stories in it.', way_in = 'Send events to the monthly cannabis events list. It is free.' WHERE name = 'St. Louis Magazine';

UPDATE organizations SET tie = 'worked', tie_text = 'Covers the Missouri cannabis industry.', way_in = 'Send it every store event and announcement.' WHERE name = 'Greenway Magazine';

UPDATE organizations SET tie = 'tied', tie_text = 'Its community calendar lists dispensary events.', way_in = 'Add store events to the calendar.' WHERE name = 'St. Louis Public Radio';

UPDATE organizations SET tie = 'unknown', tie_text = '', way_in = '' WHERE name = 'The St. Louis American';

UPDATE organizations SET tie = 'tied', tie_text = 'Bret Narayan sponsored the 2021 city law that ended city penalties for 2 ounces or less, and voted for longer dispensary hours in 2024.', way_in = 'He represents the store’s ward. Introduce the new general manager and invite him in.' WHERE name = 'Alderman, Ward 4';

INSERT INTO organizations (position, kind, name, about, place, phone, email, link, source, as_of, tie, tie_text, way_in)
SELECT (SELECT MAX(position) FROM organizations) + ROW_NUMBER() OVER (), column1, column2, column3, column4, column5, column6, column7, column8, '2026-12-27', column9, column10, column11 FROM (VALUES
  ('person', 'Steve Ewing', 'Lead singer of The Urge, the St. Louis band formed in 1987, and owner of Steve’s Hot Dogs on South Grand.', '3145 S. Grand Blvd, St. Louis, MO 63118', '314-932-5953', '', 'https://www.stl.org/stories/steveewing', 'STL.org profile; KSDK, April 2023; Steve’s Hot Dogs ordering page', 'worked', 'Steve’s Hot Dogs and Proper Cannabis held a day-long 4/20 celebration in 2023.', 'Ask about food and a short acoustic set at a store event.'),
  ('person', 'Bob Brazell', 'Chef and owner of Byrd & Barrel, Tamm Avenue Bar, Nick’s Pub, SOHA Bar & Grill and The Tenderloin Room.', '1221 Tamm Ave, St. Louis, MO 63139', '', '', 'https://byrdandbarrelstl.com', 'Feast Magazine, August 2025; Riverfront Times; St. Louis Magazine, March 2025', 'worked', 'Wrote the recipes for Sinse’s gummies.', 'Byrd & Barrel is in Dogtown, the next neighborhood. Ask about a dinner or food at a store event.'),
  ('person', 'Murphy Lee and Kyjuan', 'St. Louis rappers and brothers from the St. Lunatics. They produce Smokes and Jokes, a stand-up comedy show for cannabis consumers.', 'St. Louis', '', '', 'https://comedycalendar.com/event/murphy-lee-kyjuan-present-smokes-jokes-eve-live-at-the-pageant/', 'Comedy Calendar; The Kansas City Star opinion column on AOL', 'tied', 'Their show was made for cannabis consumers and has played The Pageant on the eve of 4/20.', 'Ask whether the next show has a dispensary sponsor.'),
  ('person', 'Darius Bradford', 'St. Louis stand-up comedian for more than 25 years. Headlined City Winery St. Louis on May 17, 2026.', 'St. Louis', '', '', 'https://www.ksdk.com/article/news/local/marijuana/420-st-louis-missouri-recreational-marijuana/63-d488c7af-9fa3-48f9-9403-66abf720db14', 'City Winery St. Louis; KSDK, April 2023', 'tied', 'Hosted Comedy in the Clouds, a cannabis comedy show, in 2023.', 'Ask about a comedy night at the Hi-Pointe Theatre.'),
  ('person', 'Brennan England', 'Founder of the St. Louis Cannabis Club and The Cola Lounge. Missouri director of Minorities for Medical Marijuana. He has organized cannabis reform here since 2014.', '2834 Cherokee St, St. Louis', '', 'info@cannabisclubstl.com', 'https://colalounge.com', 'Missouri Independent, June 20, 2025; Greenway Magazine, August 20, 2025', 'worked', 'Runs a monthly dinner and comedy night at SWADE’s event space.', 'He knows everyone in local cannabis. Ask him who else the store should meet.'),
  ('person', 'Abrahama Keys', 'Founder of We Cann and a board member of JAINE. She runs a free cannabis education fair, The Know Green Event.', 'St. Louis', '', '', 'https://www.wearejaine.com/abrahama-keys', 'JAINE website; Greenway Magazine, August 20, 2025', 'worked', 'Organizes cannabis education events, and helped run a 2025 comedy benefit for tornado relief.', 'Ask for a table at The Know Green Event.'),
  ('person', 'Dan Viets', 'Lawyer in Columbia who has worked on cannabis law for 40 years. Chair of Missouri NORML.', '15 N. 10th Street, Columbia, MO 65201', '573-443-6866', '', 'https://www.monorml.org', 'Justia lawyer directory; Cannabis Missouri', 'worked', 'Leads the state chapter of NORML.', 'Ask him to speak at a record-clearing or home-growing night.'),
  ('person', 'Cheryl Baehr', 'Writer who covers cannabis for St. Louis Magazine, including its list of cannabis events.', 'St. Louis', '', 'newsletters@stlmag.com', 'https://www.stlmag.com/topics/cannabis/', 'St. Louis Magazine', 'tied', 'Writes about local cannabis.', 'Send her one good story a season, not every sale.'),
  ('community', 'St. Louis Earth Day Festival (earthday365)', 'The nonprofit behind the city’s Earth Day Festival, which it says reaches tens of thousands of people a year.', 'PO Box 63074, St. Louis, MO 63163', '314-282-7533', 'info@earthday-365.org', 'https://earthday-365.org/festival/sponsorship/', 'earthday365 website, read December 27, 2026', 'worked', 'Proper Cannabis was a 2026 sponsor at the Neighborhood level, $3,500 and up.', 'Ask for the 2027 sponsor options. The lowest level in 2026 was $2,000.'),
  ('community', '50 Roses Foundation', 'A St. Louis nonprofit that runs free festivals to help other local charities, including a Halloween dog festival in Tower Grove Park and Rosé Day in the Central West End.', 'St. Louis', '314-322-8337', 'info@50roses.org', 'https://www.50roses.org/sponsor.html', '50 Roses website, read December 27, 2026', 'worked', 'Its website names Key Cannabis as a sponsor.', 'Ask about Rosé Day in spring 2027 and the dog festival in fall 2027.'),
  ('community', 'Great Rivers Habitat Alliance', 'Protects floodplains and wetlands where the Missouri, Mississippi and Illinois rivers meet.', '3850 Highway B, St. Charles, MO 63301', '314-918-1007', 'info@grha.org', 'https://grha.org/contact-grha/', 'Great Rivers Habitat Alliance website; mg Magazine, August 2026', 'worked', 'Current Cannabis gave it $1,000 in August 2026.', 'Ask about a river or wetland work day.'),
  ('community', 'Pride St. Louis', 'Runs the St. Louis Pride festival and parade, and gives grants of up to $5,000 to community groups.', 'St. Louis', '', '', 'https://www.pridestl.org/community-give-back-fund', 'Pride St. Louis website; Greenway Magazine, June 10, 2021', 'worked', 'SWADE gave it $1 from each pre-pack sold in June 2021, and marched in the 2023 parade.', 'Ask for the 2027 sponsor and parade options.'));

INSERT INTO organizations (position, kind, name, about, place, phone, email, link, source, as_of, tie, tie_text, way_in)
SELECT (SELECT MAX(position) FROM organizations) + ROW_NUMBER() OVER (), column1, column2, column3, column4, column5, column6, column7, column8, '2026-12-27', column9, column10, column11 FROM (VALUES
  ('community', 'The Bennett Project', 'Supports St. Louis families of children with cancer, including a holiday toy and gift card drive.', '325 Reighley Place, Florissant, MO', '563-260-3001', '', 'https://thebennettproject.org/', 'Idealist listing; Feel State website, October 31, 2025', 'worked', 'Feel State runs a toy drive for it every year.', 'Ask before planning anything. Feel State already has the toy drive.'),
  ('community', 'Forest ReLeaf of Missouri', 'Grows and plants trees across Missouri with volunteers. Its nursery in Creve Coeur Park holds more than 20,000 trees.', '4642 Shenandoah Ave, St. Louis, MO 63110', '314-533-5323', 'info@moreleaf.org', 'https://moreleaf.org/volunteer/', 'Forest ReLeaf website; Ladue News, January 2025', 'unknown', 'Whether it accepts support from cannabis businesses is not stated.', 'Write to volunteer@moreleaf.org about a group planting day.'),
  ('community', 'Brightside St. Louis', 'Cleans up neighborhoods, plants trees and starts community gardens in the city. It works with volunteer groups from companies.', '4646 Shenandoah Ave, St. Louis, MO 63110', '314-772-4646', 'info@brightsidestl.org', 'https://www.brightsidestl.org/', 'Saint Louis University community partner list; Ladue News, January 2025', 'unknown', 'Whether it accepts support from cannabis businesses is not stated.', 'Ask for a block near the store and the supplies for a cleanup.'),
  ('school', 'Saint Louis University, cannabis program', 'Online certificate and minor in cannabis science and operations, running since 2020. Stacy Godlewski directs it.', 'School for Professional Studies, St. Louis', '314-977-3938', 'stacy.godlewski@slu.edu', 'https://www.slu.edu/professional-studies/about/advisory-boards.php', 'Saint Louis University website; KSDK', 'worked', 'BeLeaf, the company behind SWADE, helped start it. Its advisory board finds internships for students.', 'Ask for a seat on the advisory board, and offer the store and the grow for internships.'),
  ('school', 'St. Louis Community College at Meramec, cannabis and hemp program', 'A 13 hour certificate in growing, testing and processing cannabis and hemp.', 'Meramec campus, Kirkwood', '', 'jpence@stlcc.edu', 'https://stlcc.edu/pathways/stem/cannabis-hemp-production/', 'St. Louis Community College website, read December 27, 2026', 'tied', 'Proper said in 2024 that it planned to take interns from this campus.', 'Offer a grow tour and entry-level jobs. Jerry Pence is the contact.'),
  ('culture', 'Missouri Botanical Garden', 'The botanical garden in the Shaw neighborhood. Its William L. Brown Center studies plants and people.', '4344 Shaw Blvd, St. Louis, MO 63110', '314-577-5100', '', 'https://discoverandshare.org/2018/11/06/plant-profile-cannabis/', 'Missouri Botanical Garden blog, November 6, 2018', 'tied', 'Cannabis was in its medicinal garden in 1918. It holds hemp items and more than 70 cannabis books, and does not grow it today. Whether it takes cannabis money is not stated.', 'Start with the William L. Brown Center and a talk on the history of the plant, not with the sponsorship office.'),
  ('government', 'Alderman, Ward 14', 'Rasheen Aldridge sponsored the 2024 law that lets dispensaries stay open until 10:00 PM. He said that year he was working on a bill to allow cannabis cafes.', 'City Hall, 1200 Market Street, St. Louis, MO 63103', '', '', 'https://www.stlouis-mo.gov/government/city-laws/board-bills/boardbill.cfm?BBId=16477', 'City of St. Louis, Board Bill 15, 2024-2025; KFVS, May 1, 2024', 'tied', 'Sponsored the dispensary hours law.', 'Ask where the cannabis cafe bill stands.'),
  ('government', 'City of St. Louis Zoning Section', 'Reviews sign permits and zoning, and holds the hearings for uses that need the city’s permission.', 'City Hall, 1200 Market Street, St. Louis, MO 63103', '314-622-3666', 'longs@stlouis-mo.gov', 'https://www.stlouis-mo.gov/government/departments/public-safety/building/zoning/conditional-use.cfm', 'City of St. Louis, Zoning Section pages, read December 27, 2026', '', '', ''),
  ('government', 'City of St. Louis Office of Special Events', 'Permits for public events on city streets, sidewalks and parks. Open Monday to Friday, 8:00 AM to 5:00 PM.', 'City Hall, Room 416, 1200 Market Street, St. Louis, MO 63103', '314-589-6640', 'howsert@stlouis-mo.gov', 'https://www.stlouis-mo.gov/government/departments/public-service/special-events/permit/index.cfm', 'City of St. Louis, Special Event Permit page, read December 27, 2026', '', '', ''));
