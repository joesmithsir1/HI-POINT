DELETE FROM project_sections WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis')) AND ((heading, LENGTH(body)) IN (VALUES ('The plan in one page', 987), ('Miss Jim and the newspapers: why this works', 1737), ('The best candidate: bring back the clock made of flowers', 1534), ('When it snows: make a neighbor’s day easier', 2078), ('Other candidates, and how to judge them', 878), ('Solve our problem by solving someone else’s', 1282), ('How people take part', 600), ('The money, and what we post', 690), ('What has to be decided', 510), ('Homework: how to set it up', 2155), ('Homework: what it can and cannot do, and the taxes', 2723)));

DELETE FROM project_tasks WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis')) AND done_at IS NULL AND state = 'not_started' AND owner_name = '';

DELETE FROM project_ideas WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis')) AND status = 'open';

DELETE FROM project_milestones WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis'));

DELETE FROM project_partners WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis'));

DELETE FROM project_materials WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis'));

INSERT INTO project_sections (project_id, position, heading, body, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, projects.created_at FROM projects, (VALUES
    (1, 'Rules so far', '- It pulls on heartstrings. It earns goodwill.
- It adds something to St. Louis, and it benefits everyone.
- It solves someone else’s problem, not ours.
- It helps real people and makes their lives a little easier.
- Customers are involved the whole way.
- Our people and our customers go out and do it.
- We publish how much came in and what it was spent on.
- We advertise without advertising.
- We can help other people do what they are already doing, when it fits.
- We do not take money from children.
- We do not start anything people will expect to continue, like cutting grass.'),
    (2, 'Worksheet: copy this for each idea', 'What it is:

Who it helps:

What problem of theirs it solves:

What it costs:

Who has to say yes:

How customers take part:

What our people do:

How it ends:

What we publish:'),
    (3, 'Pianos anyone can play', 'What it is: pianos left out in public that anyone can sit down and play, each one painted by a St. Louis artist.

Who it helps:

What problem of theirs it solves:

What it costs: no price found yet.

Who has to say yes: the owner of each spot. For a city sidewalk or a park, the city.

How customers take part:

What our people do:

How it ends:

What we publish:

What is already here:
- Jackson Pianos, at 4354 Olive Street, has put public pianos at Lambert Airport and in Forest Park. Joe Jackson and Morgan Cameron own it.
- The same shop gives restored pianos to bars and restaurants and tunes them free. The bar has to pay its piano players a living wage. The shop planned to place more than a dozen in 2026.
- They have turned a car wash at 504 Newstead Avenue into a piano cafe and performance space.
- Pianos for People, on Cherokee Street, gives free pianos and lessons to people who cannot afford them. It has placed more than 500.
- Louisville put four painted pianos on its downtown sidewalks in 2025. Santa Barbara puts painted pianos on State Street every October, then takes them in.

What to plan for: rain, cold, tuning, and someone to look after each one.'),
    (4, 'What people are already doing', 'Whether each one works with a marijuana company is not stated unless it says so here. Ask first.

In the neighborhood
- Shakespeare in the Streets comes to Dogtown in 2027. No dates yet. It is a play made with the neighborhood and performed in it.
- The Hi-Pointe Theatre, on our street, pairs documentaries with local groups in its Impact series. It showed five in 2026.
- St. Patrick’s Day in Dogtown is Wednesday, March 17, 2027.
- The Dogtown Community Garden is at 1560 Tamm Avenue. Seed St. Louis supports it and sends groups to gardens for work days.

Music and art
- Make Music St. Louis is June 21 every year. Anyone can play, and anyone with a storefront, porch or sidewalk can sign up to host. All of it is free. Jackson Pianos is a major sponsor.
- Jackson Pianos places free pianos in bars, restaurants and public spaces.
- Paint Louis has its 30th anniversary in 2027, on Labor Day weekend. More than 400 artists came in 2026. It sells sponsorships.
- Third Degree Glass Factory has a free open house on the third Friday of every month, with glassblowing, music and food. In April 2026 a local garden shop took part.

Plants and the park
- Forest Park is planting 6,000 trees over five years, after the tornado of May 16, 2025. Its biggest volunteer day is in early November. Boeing paid for the last one.
- The Earth Day Festival is Saturday, April 24, 2027, in Forest Park. It took a dispensary sponsor in 2026.
- Brightside St. Louis gives native plants to neighborhood groups in the city.

When it snows
- The city started a salt bank in the winter of 2025. Neighborhood groups could pick up free salt for sidewalks and streets, through their alderman. Ask if it is open this winter.

The ones that fit:'),
    (5, 'Who needs what', 'One set of lines for each business neighbor, and for each small business owned by an employee’s family or friends.

Name:
What they need:
What they can do for someone else:

Name:
What they need:
What they can do for someone else:

Name:
What they need:
What they can do for someone else:

Name:
What they need:
What they can do for someone else:'),
    (6, 'Snow', 'Clear sidewalks and driveways for people near the store when it snows.

Which streets:

Who gets help first:

Who does it:

What it costs each time:

What is known:
- In St. Louis, clearing the sidewalk is the property owner’s job.
- The city plowed some residential streets for the first time in January 2026, and plans to again this winter.
- The store can do this itself, for anyone, with no charity.
- A charity can do it for people who have trouble doing it themselves, such as older, sick or disabled neighbors. The IRS has turned down homeowner groups that cleared snow for their own street.'),
    (7, 'Miss Jim and the newspapers: what happened', 'Miss Jim, 1916. The Saint Louis Zoo wanted its first elephant and did not have the money. The St. Louis Globe-Democrat pushed for an Elephant Day in the public schools. About 6,000 children gave $2,384. The elephant cost $3,000, and the zoo paid the rest. Each child got a certificate. She came by train, and more than 100 boys ran beside her car. Mounted police, a band and the children walked her to the zoo. One count puts the crowd at more than 17,000. She was named after James Harper, the president of the school board. She died in 1948. The year she arrived, voters approved the zoo tax. Which person had the idea first is not settled by anything found.

Detroit, 1922. The Detroit News saw a chance for good publicity. It promised to pay whatever the children could not raise for a $2,750 elephant. More than 150,000 children gave. The paper made one reporter its elephant editor, and he wrote about her for more than 20 years.

The Statue of Liberty, 1885. The money for the statue’s base had run out. Joseph Pulitzer, who also owned the St. Louis Post-Dispatch, asked readers of his New York paper for it and printed the name of every person who gave. More than 120,000 people gave over $100,000. His paper gained more than 200,000 readers in two years.'),
    (8, 'Homework: how to set it up', 'The setup to choose: our own Missouri nonprofit with full 501(c)(3) public charity status. It costs about $650 in filing fees. A lawyer and an accountant who know marijuana should check it before anything is filed.

Why this one. It can raise money from the public, win grants, run raffles, hire, do its own projects, and give donors a tax deduction. The other choices each give something up:
- A program inside the store: starts tomorrow and we control it. No tax deduction for anyone, no grants, no raffles.
- A fund at a community foundation: easy and cheap. We suggest gifts, but it cannot run our own projects.
- Under another charity’s wing: quick, and gifts are deductible. They hold the money, take a fee and have the final say. We would have to find one that accepts marijuana money.
- A private foundation, the usual family or company kind: full control. It must pay out about 5% a year, pays a 1.39% tax on investment income, and has strict rules against dealings with the company.

The steps, in order:
1. Five directors. Missouri requires at least three. The IRS looks for a majority with no tie to the company.
2. Articles of incorporation with the Missouri Secretary of State, $25. They must say the money can only be used for charity, and where it goes if the charity closes.
3. A free federal tax number, then a bank account. Ask the bank first if it will take gifts from a marijuana company.
4. Bylaws and a conflict of interest policy, voted in at the first meeting.
5. Register with the Missouri Attorney General, $15, before asking the public for money. This ends once the IRS approves.
6. IRS Form 1023, $600. Three to twelve months. Filed within 27 months of the start, the approval reaches back to the first day. The short form, $275, is only for charities that expect $50,000 a year or less, which would cap us.
7. After approval: Missouri sales tax exemption, Form 1746.
8. Every year: a state report by August 31, $10 online, and a federal Form 990, which anyone can read.

Proof that it works here: Proper Cannabis has one, the New Growth Horizon Charitable Foundation. The IRS approved it in 2022. It took in $292,892 in 2025.'),
    (9, 'Homework: what it can and cannot do, and the taxes', 'What the charity can do that the store cannot:
- Take gifts that people can deduct on their taxes
- Apply for grants
- Hold raffles, once the IRS approves it
- Buy supplies without Missouri sales tax
- Be helped by volunteers. A business has to pay the people who work for it.
- Thank sponsors by name and logo, with no tax on the money

What it cannot do:
- Touch, sell or promote marijuana. The IRS has turned down groups that did.
- Carry a price, a deal or "shop here"
- Support or oppose anyone running for office
- Pay or favor the owners, the staff or the store. Thanking Hi-Pointe as the founder is fine.
- Let a vote be the last word. People choose, the board has to approve.

Two things the store has to keep separate:
- A reward for giving or volunteering is a store promotion and follows the state’s promotion rules.
- Customer purchase records cannot be used to invite people without written consent. Give the charity its own sign-up sheet.

Why customers’ gifts matter so much. To stay a public charity, about a third of the money has to come from the public. Money from one giver counts only up to 2% of the total, so most of the store’s share does not count. The first five years are free. After that, people and other companies need to give about 46 cents for every $1 from the store. If the store gives $27,000, that is about $12,400.

Taxes for the store. A marijuana company cannot deduct what it gives. A federal court said so in 2021. This makes the store’s own dollar the most expensive one. The better dollars:
- Owners giving their own money, which they may be able to deduct
- Customers giving their own money, where the gift is theirs
- Other companies, which may be able to deduct theirs

A deadline that is separate from this project and matters more. On December 18, 2026 the IRS said a company that sells both medical and adult-use marijuana can set up its medical side as a separate business and deduct that side’s expenses. It also needs a federal DEA registration. For a company on a calendar tax year, it has to be set up by January 31, 2027. The owners should ask their accountant now.

Questions for the accountant:
1. How is the company taxed, and can the owners deduct gifts they make themselves?
2. If the store takes gifts at the register, are they kept out of the store’s sales and out of marijuana tax and sales tax?
3. Do gifts count as a deduction on the Missouri return?
4. Can the medical side be separated by January 31?

Questions for the lawyer:
5. Can the store’s logo go on the shirts, or does that make them marijuana advertising?
6. Can the store’s staff work on a charity day, and who insures it?
7. Who owns the finished gift, and who is responsible if it breaks?')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Ask the company’s accountant about the January 31 deadline for the medical side', '2027-01-06'),
    ('Fill in a worksheet for each idea worth keeping', ''),
    ('Pick the first one', ''),
    ('Go through what people are already doing. Mark the ones that fit', ''),
    ('Snow: ask the alderman if the city salt bank is open this winter', ''),
    ('Pianos: call Jackson Pianos. Ask what it takes to keep one outdoors, and who said yes at Forest Park', ''),
    ('Snow: get a price for clearing homes near the store', ''),
    ('Make a list of employees whose family or friends own a small business', ''),
    ('Make a list of the business neighbors, and ask each one what they need', ''),
    ('Charity setup: talk to three nonprofit lawyers', ''),
    ('Charity setup: ask three people with no tie to Hi-Pointe to join the board', ''),
    ('Charity setup: pick the name and check that no other Missouri nonprofit has it', '')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Charity setup: file the articles of incorporation', ''),
    ('Charity setup: get the federal tax number and open the bank account', ''),
    ('Charity setup: hold the first board meeting and vote in the bylaws', ''),
    ('Charity setup: register with the Attorney General, before asking anyone for money', ''),
    ('Charity setup: file IRS Form 1023', '')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_milestones (project_id, title, on_date, created_at)
  SELECT projects.id, seed.column1, seed.column2, projects.created_at FROM projects, (VALUES
    ('Medical tax deadline', '2027-01-31')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_ideas (project_id, text, status, created_by, created_at)
  SELECT projects.id, seed.column1, 'open', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('Do what the newspaper did with Miss Jim: something for St. Louis that is heartwarming and benefits everyone.'),
    ('Pianos anyone can play.'),
    ('Clear the snow for people in the neighborhood. Driveways and sidewalks.'),
    ('Go above and beyond to solve our business neighbors’ problems instead of ours.'),
    ('Support the small local businesses our employees’ family and friends own.'),
    ('Help other people and businesses do what they are already doing, when it fits.'),
    ('Solve our problem by solving someone else’s, like the mechanic, the roofer and the plumber.'),
    ('Our own charity. We publicize how much came in, and our people and customers go out and do the work.')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_partners (project_id, name, organization, role, contact, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, projects.created_at FROM projects, (VALUES
    ('Joe Jackson and Morgan Cameron', 'Jackson Pianos, 4354 Olive Street', 'Public pianos, repair and tuning', '314-371-4527, jacksonpianos.com'),
    ('Pianos for People', '3138 Cherokee St', 'Free pianos and lessons', '314-448-0484, pianosforpeople.org'),
    ('Forest Park Forever', 'Forest Park', 'Anything in the park', '314-367-7275, info@forestparkforever.org'),
    ('Make Music St. Louis', 'June 21, all over the city', 'Hosting a spot for music', 'makemusicday.org/st-louis'),
    ('Paint Louis', 'Labor Day weekend', 'Its 30th anniversary', 'paintlouis.com'),
    ('Third Degree Glass Factory', '5200 Delmar Blvd', 'Third Friday open house', '314-367-4527'),
    ('Seed St. Louis', 'Community gardens', 'The Dogtown Community Garden', 'seedstl.org'),
    ('City Parks Department', 'City of St. Louis', 'Permission in any city park', '314-289-5300'),
    ('Hi-Pointe Theatre', '1005 McCausland Ave', 'Business neighbor', '314-644-1100'),
    ('Dogtown United', 'Neighborhood group', 'Who nearby could use a hand', '314-422-2997, dogtownunited@gmail.com'),
    ('Alderman Bret Narayan', 'Ward 4', 'City help', '314-622-3287, Narayanb@stlouis-mo.gov'),
    ('A nonprofit lawyer', 'To be chosen', 'Articles, bylaws and Form 1023', '')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_partners (project_id, name, organization, role, contact, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, projects.created_at FROM projects, (VALUES
    ('An accountant who knows marijuana', 'To be chosen', 'Gifts and the January 31 deadline', 'Ask the company’s own accountant first'),
    ('An outside bookkeeper', 'To be chosen', 'Counts the money and signs what we publish', '')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, '', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('charity:piano-bars', 'Joe Jackson’s free pianos for bars and restaurants', 'St. Louis Magazine, February 25, 2026', 'https://www.stlmag.com/culture/music/joe-jackson-free-pianos/'),
    ('charity:piano-cafe', 'The piano cafe in the Central West End', 'St. Louis Magazine, December 19, 2026', 'https://www.stlmag.com/dining/noteworthy-cultural-center-and-cafe-central-west-end/'),
    ('charity:piano-louisville', 'Painted sidewalk pianos in Louisville', 'WDRB, 2025', 'https://www.wdrb.com/news/louisville-launches-downtown-tunes-with-artist-designed-public-pianos/article_c15d905c-eecf-4afd-b815-a2da9247740f.html'),
    ('charity:piano-santa-barbara', 'Painted pianos on State Street, Santa Barbara', 'How another city runs it each October', 'https://www.sbac.ca.gov/pianos'),
    ('charity:events', 'Events in St. Louis', 'Dates, places and contacts, on this site', '/st-louis-events'),
    ('charity:make-music', 'Host a spot on June 21', 'Make Music St. Louis', 'https://makemusicday.org/st-louis/'),
    ('charity:impact', 'The Impact series at the Hi-Pointe Theatre', 'Films paired with local groups', 'https://hipointetheatre.org/film-series/impact-series/'),
    ('charity:trees', 'Forest Park’s big planting day', 'Forest Park Forever', 'https://www.forestparkforever.org/forest-restoration-day'),
    ('charity:salt', 'The city salt bank', 'St. Louis Public Radio, December 4, 2025', 'https://www.stlpr.org/news-briefs/2025-12-04/st-louis-early-winter-weather-response-successful'),
    ('charity:snow', 'Who clears what when it snows', 'City of St. Louis', 'https://www.stlouis-mo.gov/government/departments/street/street-division/snow-ice/citizen-role-in-a-storm.cfm'),
    ('charity:miss-jim', 'Miss Jim arrives, 1916', 'Photographs, St. Louis Post-Dispatch', 'https://www.stltoday.com/news/archives/1916-miss-jim-the-st-louis-zoos-first-celebrity-parades-into-town/collection_d4821ec6-de9c-11e7-ae7d-aba9767dafaa.html'),
    ('charity:detroit', 'The Detroit News and its elephant, 1922', 'Historic Detroit', 'https://historicdetroit.org/buildings/belle-isle-elephant-house')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, '', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('charity:pulitzer', 'Joseph Pulitzer and the Statue of Liberty', 'National Park Service', 'https://home.nps.gov/stli/learn/historyculture/pulitzer-in-depth.htm'),
    ('charity:allies', 'People and groups who could help', 'Allies, on this site', '/organizations'),
    ('charity:city-events', 'City rules for an event on a street or in a park', 'Permits, insurance and how early to apply', '/missouri-regulations/city-of-st-louis/public-events'),
    ('charity:form-1023', 'IRS Form 1023', 'The application, filed at Pay.gov', 'https://www.irs.gov/forms-pubs/about-form-1023'),
    ('charity:public-support', 'The one-third rule for public charities', 'IRS', 'https://www.irs.gov/node/3163'),
    ('charity:tax-notice', 'IRS Notice 2027-6', 'The January 31, 2027 deadline for the medical side', 'https://www.irs.gov/pub/irs-drop/n-27-06.pdf'),
    ('charity:proper', 'New Growth Horizon Charitable Foundation', 'Proper Cannabis’s charity: its yearly federal filings', 'https://projects.propublica.org/nonprofits/organizations/852248111')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

UPDATE project_panels SET col = seed.column6, row = seed.column7, width = seed.column8, height = seed.column9, x = seed.column10, y = seed.column11, w = seed.column12, h = seed.column13 FROM (VALUES
    ('plan', 24, 24, 480, 720, 7, 1, 6, 15, 520, 24, 632, 720),
    ('timeline', 520, 24, 632, 300, 7, 26, 6, 8, 520, 1256, 632, 360),
    ('tasks', 520, 340, 632, 404, 9, 16, 4, 10, 788, 760, 364, 480),
    ('ideas', 24, 760, 366, 480, 1, 1, 6, 15, 24, 24, 480, 720),
    ('partners', 788, 760, 364, 480, 1, 16, 4, 10, 24, 760, 366, 480)) AS seed WHERE project_panels.project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis') AND project_panels.kind = seed.column1 AND project_panels.x = seed.column2 AND project_panels.y = seed.column3 AND project_panels.w = seed.column4 AND project_panels.h = seed.column5;

UPDATE projects SET title = 'Our own charity', goal = 'Do something good for St. Louis that people feel, with our people and our customers part of it the whole way.', updated_at = UNIXEPOCH() WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis') AND goal = 'Give St. Louis something everyone can enjoy, paid for by thousands of people a little at a time. Between the big gifts, make life a little easier for real people near the store.';
