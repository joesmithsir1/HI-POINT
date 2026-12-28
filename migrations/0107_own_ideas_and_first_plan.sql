INSERT INTO own_ideas (owner_id, title, note, created_at)
  SELECT accounts.id, seed.column2, SUBSTR(TRIM(COALESCE((SELECT body FROM project_sections WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity') AND heading = seed.column3 ORDER BY id LIMIT 1), '') || CHAR(10, 10) || seed.column4, CHAR(10)), 1, 8000), UNIXEPOCH() - 100 + seed.column1 FROM accounts, (VALUES
    (1, 'Do what the newspaper did with Miss Jim: something for St. Louis that is heartwarming and benefits everyone', 'Miss Jim and the newspapers: what happened', 'Links:
- Miss Jim arrives, 1916: https://www.stltoday.com/news/archives/1916-miss-jim-the-st-louis-zoos-first-celebrity-parades-into-town/collection_d4821ec6-de9c-11e7-ae7d-aba9767dafaa.html
- The Detroit News and its elephant, 1922: https://historicdetroit.org/buildings/belle-isle-elephant-house
- Joseph Pulitzer and the Statue of Liberty: https://home.nps.gov/stli/learn/historyculture/pulitzer-in-depth.htm'),
    (2, 'Pianos anyone can play', 'Pianos anyone can play', 'To do:
- Call Jackson Pianos. Ask what it takes to keep one outdoors, and who said yes at Forest Park

Who to call:
- Joe Jackson and Morgan Cameron, Jackson Pianos, 4354 Olive Street, 314-371-4527, jacksonpianos.com
- Pianos for People, 3138 Cherokee St, 314-448-0484, pianosforpeople.org
- Forest Park Forever, Forest Park, 314-367-7275, info@forestparkforever.org
- City Parks Department, City of St. Louis, 314-289-5300

Links:
- Joe Jackson’s free pianos for bars and restaurants: https://www.stlmag.com/culture/music/joe-jackson-free-pianos/
- The piano cafe in the Central West End: https://www.stlmag.com/dining/noteworthy-cultural-center-and-cafe-central-west-end/
- Painted sidewalk pianos in Louisville: https://www.wdrb.com/news/louisville-launches-downtown-tunes-with-artist-designed-public-pianos/article_c15d905c-eecf-4afd-b815-a2da9247740f.html
- Painted pianos on State Street, Santa Barbara: https://www.sbac.ca.gov/pianos'),
    (3, 'Clear the snow for people in the neighborhood', 'Snow', 'To do:
- Get a price for clearing homes near the store
- Ask the alderman if the city salt bank is open this winter

Who to call:
- Dogtown United, Neighborhood group, 314-422-2997, dogtownunited@gmail.com
- Alderman Bret Narayan, Ward 4, 314-622-3287, Narayanb@stlouis-mo.gov

Links:
- Who clears what when it snows: https://www.stlouis-mo.gov/government/departments/street/street-division/snow-ice/citizen-role-in-a-storm.cfm
- The city salt bank: https://www.stlpr.org/news-briefs/2025-12-04/st-louis-early-winter-weather-response-successful'),
    (4, 'Go above and beyond to solve our business neighbors’ problems instead of ours', 'Who needs what', 'To do:
- Make a list of the business neighbors, and ask each one what they need

Who to call:
- Hi-Pointe Theatre, 1005 McCausland Ave, 314-644-1100'),
    (5, 'Support the small local businesses our employees’ family and friends own', '', 'Business:
Who on our team knows them:
What they need:

Business:
Who on our team knows them:
What they need:

To do:
- Make a list of employees whose family or friends own a small business'),
    (6, 'Help other people do what they are already doing, when it fits', 'What people are already doing', 'To do:
- Mark the ones that fit

Who to call:
- Make Music St. Louis, June 21, all over the city, makemusicday.org/st-louis
- Paint Louis, Labor Day weekend, paintlouis.com
- Third Degree Glass Factory, 5200 Delmar Blvd, 314-367-4527
- Seed St. Louis, Community gardens, seedstl.org
- Forest Park Forever, Forest Park, 314-367-7275, info@forestparkforever.org

Links:
- Host a spot on June 21: https://makemusicday.org/st-louis/
- The Impact series at the Hi-Pointe Theatre: https://hipointetheatre.org/film-series/impact-series/
- Forest Park’s big planting day: https://www.forestparkforever.org/forest-restoration-day'),
    (7, 'Solve our problem by solving someone else’s', '', 'The mechanic needs a roof fixed. The roofer does not need a mechanic. He needs a plumber. The plumber needs his car fixed.'),
    (8, 'Our own charity', '', 'We publicize how much came in, and our people and customers go out and do the work.'),
    (9, 'Show old anti-marijuana movies at the Hi-Pointe Theatre', '', 'Poke fun at the old scare messages.

What is known:
- The theater belongs to Cinema St. Louis, a nonprofit.
- Reefer Madness is free of copyright in the United States.
- For April 20, ask by the middle of February.

It could also be performances, music or comedy.

Who to call:
- Hi-Pointe Theatre, 1005 McCausland Ave, 314-644-1100'),
    (10, 'A club for limited edition strains, every quarter', '', 'Four strains, each one grown in hydro and in soil. Eight jars of 7 grams, 2 ounces in all.

It could include grow tours, a meet the grower event, a class, a say in the next strains, and sometimes a bonus product.

Names so far: Nature vs Nurture, Passive Aggressive.

To find out:
- Can the grow run hydro next to living soil?
- How many new strains can be ready each quarter?'),
    (11, 'Give away tickets to Cardinals, Blues or soccer games', '', 'The rules are on this site: Missouri regulations, Promotions, discounts and free product.'),
    (12, 'An artist sneaker show and auction', '', 'Local artists paint sneakers. The pairs sit in glass cases in the store and people vote. The money goes to a charity, but nothing typical.'),
    (13, 'Hand out water and pick up trash at Paint Louis', '', ''),
    (14, 'Sponsor an artist at Paint Louis', '', ''),
    (15, 'Sponsor more artists', '', ''),
    (16, 'Help Paint Louis expand the event', '', '')) AS seed WHERE accounts.username = 'tim kosuge';

DELETE FROM project_sections WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity') AND heading IN ('Miss Jim and the newspapers: what happened', 'Pianos anyone can play', 'Snow', 'Who needs what', 'What people are already doing');

DELETE FROM project_tasks WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity') AND done_at IS NULL AND state = 'not_started' AND owner_name = '' AND text IN ('Go through what people are already doing. Mark the ones that fit', 'Snow: ask the alderman if the city salt bank is open this winter', 'Pianos: call Jackson Pianos. Ask what it takes to keep one outdoors, and who said yes at Forest Park', 'Snow: get a price for clearing homes near the store', 'Make a list of employees whose family or friends own a small business', 'Make a list of the business neighbors, and ask each one what they need');

DELETE FROM project_ideas WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity') AND status = 'open' AND text IN ('Do what the newspaper did with Miss Jim: something for St. Louis that is heartwarming and benefits everyone.', 'Pianos anyone can play.', 'Clear the snow for people in the neighborhood. Driveways and sidewalks.', 'Go above and beyond to solve our business neighbors’ problems instead of ours.', 'Support the small local businesses our employees’ family and friends own.', 'Help other people and businesses do what they are already doing, when it fits.', 'Solve our problem by solving someone else’s, like the mechanic, the roofer and the plumber.');

DELETE FROM project_partners WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity') AND (name, contact) IN (VALUES ('Joe Jackson and Morgan Cameron', '314-371-4527, jacksonpianos.com'), ('Pianos for People', '314-448-0484, pianosforpeople.org'), ('Forest Park Forever', '314-367-7275, info@forestparkforever.org'), ('Make Music St. Louis', 'makemusicday.org/st-louis'), ('Paint Louis', 'paintlouis.com'), ('Third Degree Glass Factory', '314-367-4527'), ('Seed St. Louis', 'seedstl.org'), ('City Parks Department', '314-289-5300'), ('Hi-Pointe Theatre', '314-644-1100'), ('Dogtown United', '314-422-2997, dogtownunited@gmail.com'), ('Alderman Bret Narayan', '314-622-3287, Narayanb@stlouis-mo.gov'));

DELETE FROM project_materials WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity') AND note = '' AND item_key IN ('charity:piano-bars', 'charity:piano-cafe', 'charity:piano-louisville', 'charity:piano-santa-barbara', 'charity:events', 'charity:make-music', 'charity:impact', 'charity:trees', 'charity:salt', 'charity:snow', 'charity:miss-jim', 'charity:detroit', 'charity:pulitzer', 'charity:city-events');

INSERT INTO own_idea_projects (idea_id, project_id)
  SELECT own_ideas.id, projects.id FROM own_ideas JOIN projects ON projects.owner_id = own_ideas.owner_id
  WHERE own_ideas.owner_id = (SELECT id FROM accounts WHERE username = 'tim kosuge') AND ((own_ideas.title = 'Our own charity' AND projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity')) OR (own_ideas.title = 'An artist sneaker show and auction' AND projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show')));

INSERT INTO plans (owner_id, title, goal, created_at) SELECT id, 'Paint Louis and St. Louis artists', 'Start small and build relationships. Get more involved every year, then add the sneaker show and keep it going year after year.', UNIXEPOCH() FROM accounts WHERE username = 'tim kosuge';

INSERT INTO plan_steps (plan_id, position, title, period)
  SELECT plans.id, seed.column1, seed.column2, seed.column3 FROM plans, (VALUES
    (1, 'Get involved', 'The first year'),
    (2, 'Get more involved', 'The next year'),
    (3, 'The sneaker show', 'After that'),
    (4, 'Keep it going', 'Every year')) AS seed WHERE plans.id = (SELECT id FROM plans WHERE owner_id = (SELECT id FROM accounts WHERE username = 'tim kosuge') AND title = 'Paint Louis and St. Louis artists');

INSERT INTO plan_items (step_id, idea_id)
  SELECT plan_steps.id, own_ideas.id FROM (VALUES (1, 'Hand out water and pick up trash at Paint Louis'), (1, 'Sponsor an artist at Paint Louis'), (2, 'Sponsor more artists'), (2, 'Help Paint Louis expand the event')) AS seed JOIN plan_steps ON plan_steps.plan_id = (SELECT id FROM plans WHERE owner_id = (SELECT id FROM accounts WHERE username = 'tim kosuge') AND title = 'Paint Louis and St. Louis artists') AND plan_steps.position = seed.column1 JOIN own_ideas ON own_ideas.owner_id = (SELECT id FROM accounts WHERE username = 'tim kosuge') AND own_ideas.title = seed.column2;

INSERT INTO plan_items (step_id, project_id) SELECT plan_steps.id, projects.id FROM plan_steps JOIN projects ON projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show') WHERE plan_steps.plan_id = (SELECT id FROM plans WHERE owner_id = (SELECT id FROM accounts WHERE username = 'tim kosuge') AND title = 'Paint Louis and St. Louis artists') AND plan_steps.position = 3;

UPDATE projects SET updated_at = UNIXEPOCH() WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity');
