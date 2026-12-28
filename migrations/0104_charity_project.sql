INSERT INTO projects (owner_id, kind, title, goal, stage, event_date, created_at, updated_at)
  SELECT id, 'project', 'Our own charity: one gift to St. Louis', 'Give St. Louis something everyone can enjoy, paid for by thousands of people a little at a time. Between the big gifts, make life a little easier for real people near the store.', 'plan', '', UNIXEPOCH(), UNIXEPOCH() FROM accounts WHERE username = 'tim kosuge';

INSERT INTO project_members (project_id, account_id, added_at)
  SELECT id, owner_id, created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_sections (project_id, position, heading, body, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, projects.created_at FROM projects, (VALUES
    (1, 'The plan in one page', 'In 1916 the children of St. Louis bought the zoo an elephant with pennies. People still tell the story. This is our version of that.

What it is. One thing that St. Louis does not have, given to everyone, free, forever. It makes people smile, and it makes them proud to live here.

In between, a small one. When it snows, a neighbor crew clears walks and driveways near the store. It can start with the next snow.

Who pays. Thousands of people, a few dollars each. Hi-Pointe promises to cover what is short, so it cannot fail.

Who gets the credit. Everyone who gave, by name. Hi-Pointe is the one who said "let’s do it."

Why a charity. People can trust where the money goes, givers can deduct it, and a park or a museum can say yes to it.

The best candidate found: bring back the giant clock made of flowers from the 1904 World’s Fair. It is the third section here.

How it starts. Three phone calls in January: the history museum, the park, and the company that built the first one.'),
    (2, 'Miss Jim and the newspapers: why this works', 'Miss Jim, 1916. The Saint Louis Zoo wanted its first elephant and did not have the money. The St. Louis Globe-Democrat pushed for an Elephant Day in the public schools. About 6,000 children gave $2,384. The elephant cost $3,000, and the zoo paid the rest. She came by train. More than 100 boys ran beside her car. Mounted police, a band and the children walked her to Forest Park. One count puts the crowd at more than 17,000. She gave rides for decades, and she died in 1948. The same year she arrived, voters approved the zoo tax.

Detroit, 1922. The Detroit News promised to pay whatever the children could not raise for a $2,750 elephant. More than 150,000 children gave. The paper named one reporter its elephant editor, and he wrote about her for more than 20 years.

The Statue of Liberty, 1885. The statue was coming and the money for its base had run out. Joseph Pulitzer, who also owned the St. Louis Post-Dispatch, asked readers of his New York paper for the money and printed the name of every person who gave, no matter how little. More than 120,000 people gave over $100,000. His paper gained more than 200,000 readers in two years.

What they did:
1. Picked one thing, with a price. Nobody has to have it explained.
2. Made it cheap to belong to.
3. Promised to cover the gap. In St. Louis that was $616.
4. Printed or handed out proof that you were part of it.
5. Had something new to tell every day: the total, the train, the parade, the name.
6. Never talked about themselves. Everyone knew who did it.

What is different for us. Ours is for grown-ups. Missouri does not allow marijuana advertising aimed at children, so no schools and no children’s campaign. The people to ask are the ones who were children here once.'),
    (3, 'The best candidate: bring back the clock made of flowers', 'What it was. At the 1904 World’s Fair in Forest Park, the largest clock in the world lay on a hillside. It was 112 feet across and made of living plants, about 13,000 of them by one account. The hands were 50 and 74 feet long and weighed 2,500 pounds each. It kept time, and 1,000 lights lit it at night.

St. Louis did it twice. In 1951 the city planted another one beside the Jewel Box, more than 35 feet across, for the people serving in Korea. It wore out, and a steel sundial took its place in 1989. There has not been one since.

The heart of the first clock is still here. The control that ran it is on display at the Missouri History Museum, in Forest Park.

Why it is our elephant:
- Everyone would go see it, bring visitors to it and get a picture with it.
- It is St. Louis and nobody else.
- It has to be replanted every spring, so the story comes back every year.
- One flower is a perfect thing to buy. Thousands of flowers, thousands of people. At $5 each, 13,000 flowers is $65,000.
- Hi-Pointe grows flowers for a living. It never has to be said out loud.

What is not known yet:
1. What it costs to build and to keep up every year. No price was found.
2. Whether the park would take it, where, and how big. It does not have to be 112 feet.
3. Whether the park, the city or the museum would work with a charity started by a marijuana company.

A small one first. A working flower clock about six feet across, built for a photo and to prove it can be done. Ask the Zoning Section before one goes in front of the store.'),
    (4, 'When it snows: make a neighbor’s day easier', 'The big gift is something everyone can point to. This is the small one that people feel. Someone looks out the window in the morning and the walk is already clear.

What it is. A neighbor crew. Snow off the sidewalk, the steps and the driveway. Free, for real people on real streets near the store.

Why snow. It is a surprise, it is a relief, and it ends by itself. Nobody is let down when it stops. In St. Louis, clearing the sidewalk is the owner’s job. The city began plowing some side streets in January 2026, but not sidewalks, steps or driveways.

How it works:
1. Draw the area. Start with the streets around the store.
2. Anyone can ask for help, or send in a neighbor’s name. No purchase, no sign-up at the register.
3. Hire a local snow company with insurance for the machines. Staff and customers do the shoveling and the knocking on doors.
4. People who need it most go first: older neighbors, people who are sick or disabled, new parents.
5. Leave a card: "Your walk is done. Have a good day. Your neighbors at Hi-Pointe." No price, no product, no coupon.

What to stay away from. Anything people would come to count on, like cutting grass every week. The day it stops, it hurts more than it ever helped. Before starting something, ask: does it end by itself? A snowfall does. So does carrying a couch, or one morning of raking.

Never promise the next one. The card says today’s walk is done, and nothing about tomorrow.

It trades well. A landscaping company has crews with less to do in winter. A neighbor who gets help may be a retired clockmaker. Ask what they need, and what they know how to do.

Start this winter. It needs no charity, no park and no approval from the IRS. The store can pay a company and do it as Hi-Pointe. The next snow is the first test.

The one rule to know. The store can help anyone it wants. A charity cannot be a snow service for one street: the IRS has turned down homeowner groups that did that. A charity can do it for people who have trouble doing it themselves, such as older, sick or disabled neighbors anywhere in the area.'),
    (5, 'Other candidates, and how to judge them', 'Pianos anyone can play. Outdoor pianos in the parks, painted by St. Louis artists. Pianos for People has moved more than 500 unwanted pianos to St. Louis homes and groups.

The Highlands lights. The Forest Park Highlands amusement park stood on Oakland Avenue until it burned on July 19, 1963. Its carousel was saved and runs in Chesterfield. A lit sign or arch where the gate was, near the college that is there now.

Ask St. Louis. Put the question in the store and on the radio: "What did St. Louis have when you were a kid that you wish was still here?" The answers are a story by themselves, before a dollar is raised.

A good one passes all six:
1. A stranger understands it in one sentence.
2. A grandmother and a teenager both want to see it.
3. It is free, and it stays.
4. It could only be St. Louis.
5. One person can buy a piece of it.
6. Nobody could be against it.'),
    (6, 'Solve our problem by solving someone else’s', 'The mechanic needs a roof. The roofer needs plumbing. The plumber needs his car fixed. Nobody has any money, and everybody gets what they need.

Our problem: we need people to know us and like us, and we do not want to buy ads or cut prices.

Who else needs something, using the clock:
- Johnson Controls built the first clock in 1904 and still tells the story on its website. It gets to build it again, 124 years later. We need a clock mechanism.
- The Missouri History Museum has the control from the first one. It gets a reason for people to come see it. We need the story and the plans.
- The park gets a landmark it did not have to raise money for. We need a hillside.
- A newspaper or a radio station gets a story with a new chapter every week. We need someone to tell it.
- Growers and garden clubs get their work seen by everyone who visits. We need thousands of plants in spring.
- People who grew up here get a piece of it back. We need people to come in.

What Hi-Pointe trades: the promise to cover the gap, the people who come through the door, staff who will do the work, and plant knowledge.

The question to ask everyone first is "What do you need?" Write the answer beside their name in People. When three answers make a circle, there is a deal with no money in it.'),
    (7, 'How people take part', '1. Remember. Tell us what you miss about St. Louis. A card at the counter, a phone line, a form online.
2. Choose. If more than one idea passes the test, St. Louis votes.
3. Buy one flower. A numbered certificate with the giver’s name and the place of that flower on the clock.
4. Watch. The total goes up on the wall and on the radio every Friday.
5. Plant. Everyone who bought a flower is invited to the hillside on one spring morning to plant it.
6. The arrival. The hands come through the city on a truck, with a brass band, and everyone walks behind them.
7. Come back. Next spring, new flowers.'),
    (8, 'The money, and what we post', 'Three ways in: people who buy a flower, companies that pay for the big parts, and Hi-Pointe, which covers the gap.

Hi-Pointe’s promise needs a limit the owners agree to before anything is announced. For scale, 1% of sales at $225,000 a month is $27,000 a year. That is the default used on this site, not the store’s real number.

Keep some back. A clock that stops is worse than no clock. Part of every flower pays for the next years of care.

What is posted, every month: what came in and from whom, what was spent with the receipt, what is left, and what is saved for upkeep.

The rule to hold to: nothing is spent that is not on the wall, and nobody at Hi-Pointe is paid by the charity.'),
    (9, 'What has to be decided', '1. Is it the clock? If not, which one, or does St. Louis choose?
2. The most Hi-Pointe will pay to cover the gap.
3. The charity’s name. No marijuana in it, so a park can put it on a plaque.
4. The five board members. Two from Hi-Pointe, three with no job, family or business tie to it.
5. Who counts the money. Someone outside the company.
6. The one writer or radio host who gets the whole story from the first day.
7. Whether the owners will also give personally. It matters for taxes. See the last section.'),
    (10, 'Homework: how to set it up', 'The setup to choose: our own Missouri nonprofit with full 501(c)(3) public charity status. It costs about $650 in filing fees. A lawyer and an accountant who know marijuana should check it before anything is filed.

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
    (11, 'Homework: what it can and cannot do, and the taxes', 'What the charity can do that the store cannot:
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
- People buying a flower or rounding up, where the gift is theirs
- Other companies, which may be able to deduct theirs

A deadline that is separate from this project and matters more. On December 18, 2026 the IRS said a company that sells both medical and adult-use marijuana can set up its medical side as a separate business and deduct that side’s expenses. It also needs a federal DEA registration. For a company on a calendar tax year, it has to be set up by January 31, 2027. The owners should ask their accountant now.

Questions for the accountant:
1. How is the company taxed, and can the owners deduct gifts they make themselves?
2. If the store takes gifts at the register, are they kept out of the store’s sales and out of marijuana tax and sales tax?
3. Do gifts count as a deduction on the Missouri return?
4. Can the medical side be separated by January 31?

Questions for the lawyer:
5. Can the store’s logo go on the shirts, or does that make them marijuana advertising?
6. Can the store’s staff work on planting day, and who insures it?
7. Who owns the finished gift, and who is responsible if it breaks?')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Ask the company’s accountant about the January 31 deadline for the medical side', '2027-01-06'),
    ('Neighbor crew: get prices from two insured snow companies for ten homes near the store', '2027-01-08'),
    ('Go see the 1904 clock control at the Missouri History Museum and take pictures', '2027-01-09'),
    ('Neighbor crew: choose the first ten homes. Ask Dogtown United who could use the help', '2027-01-12'),
    ('Show the one-page plan to the new general manager', '2027-01-13'),
    ('Neighbor crew: be ready for the next snow. Shovels, salt, cards and who gets the call', '2027-01-15'),
    ('Call the Missouri History Museum. Ask what they have on the clock and what they need', '2027-01-15'),
    ('Call Johnson Controls. Ask who looks after the company’s history', '2027-01-15'),
    ('Call Forest Park Forever and the Parks Department. Ask if a flower clock could ever go in the park, and what it would take', '2027-01-20'),
    ('Show the plan to the owners. Get a yes or no, and the most they would cover', '2027-01-22'),
    ('Ask customers for two weeks: What did St. Louis have when you were a kid that you wish was still here?', '2027-02-01'),
    ('Talk to three nonprofit lawyers. Ask each if they have worked with a marijuana company', '2027-02-05')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Get a price to build one and a price to care for it each year, at 20, 35 and 60 feet across', '2027-02-26'),
    ('Decide: the clock, another one, or a vote', '2027-03-05'),
    ('Ask three people with no tie to Hi-Pointe to join the board', '2027-03-05'),
    ('Pick the name. Check that no other Missouri nonprofit has it', '2027-03-12'),
    ('File the articles of incorporation', '2027-03-19'),
    ('Get the federal tax number and open the bank account', '2027-03-26'),
    ('Neighbor crew: write down what each snow cost, who was helped and what people said', '2027-04-02'),
    ('Hold the first board meeting. Vote in the bylaws and the conflict of interest policy', '2027-04-02'),
    ('File IRS Form 1023', '2027-04-09'),
    ('Register with the Attorney General, before asking anyone for money', '2027-04-09'),
    ('Build the small one and photograph it', '2027-04-16'),
    ('Get the park’s answer in writing: the place, the size and who cares for it', '2027-04-23')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Give one writer or radio host the whole story', '2027-04-23'),
    ('Announce it, only if the park and the owners have both said yes', '2027-04-30'),
    ('Sell the first flower at the store', '2027-05-01'),
    ('Post the total every Friday, starting now', '2027-05-07'),
    ('Order the mechanism and the hands', '2027-08-06'),
    ('Reserve the plants for spring with the growers', '2027-10-01'),
    ('Post the first year: every dollar and every name', '2027-12-10')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_milestones (project_id, title, on_date, created_at)
  SELECT projects.id, seed.column1, seed.column2, projects.created_at FROM projects, (VALUES
    ('Owners say yes', '2027-01-22'),
    ('Medical tax deadline', '2027-01-31'),
    ('Real price in hand', '2027-02-26'),
    ('One idea chosen', '2027-03-05'),
    ('Form 1023 filed', '2027-04-09'),
    ('Announced on the anniversary of the World’s Fair', '2027-04-30'),
    ('Plants reserved', '2027-10-01'),
    ('Planted by the people who bought it', '2028-04-22'),
    ('The clock starts', '2028-04-30')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_ideas (project_id, text, status, created_by, created_at)
  SELECT projects.id, seed.column1, 'open', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('Clear one whole block before anyone wakes up. Say nothing until someone asks who did it.'),
    ('Let customers send in a neighbor who deserves a break. Read the best reason out loud at the store.'),
    ('The oldest person who bought a flower starts the clock.'),
    ('The certificate looks like the ones the zoo gave children in 1916.'),
    ('Carry the clock hands from the Hi-Pointe Theatre to the park behind a brass band.'),
    ('Every hour, for one minute, the lights change color. The city votes on the color.'),
    ('Plant one flower for each person who gave in someone else’s memory, all in one number.'),
    ('Let the givers name it. Naming it is a second news story that costs nothing.'),
    ('Find someone whose great-grandparents saw the first one. Ask on the radio.'),
    ('Ask Steve Ewing to write 20 seconds of music for it to play at noon.'),
    ('A chef serves lunch on planting day. Ask Bob Brazell, whose restaurant is in Dogtown.'),
    ('The Hi-Pointe Theatre marquee counts down the flowers left to sell.')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_ideas (project_id, text, status, created_by, created_at)
  SELECT projects.id, seed.column1, 'open', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('Couples can reserve a flower and get engaged beside it.'),
    ('Give one reporter the title of clock editor.'),
    ('The twelve numbers belong to twelve neighborhoods. Each one plants its own.'),
    ('Invite every other dispensary to buy a number. It is bigger than one store.'),
    ('At the end of each season, the plants go home with the people who bought them.'),
    ('Ask customers’ memories first. Print the best ones on the store wall with the year.')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_partners (project_id, name, organization, role, contact, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, projects.created_at FROM projects, (VALUES
    ('Missouri History Museum', 'Forest Park', 'Has the control from the 1904 clock. The story, the pictures, the plans', 'mohistory.org'),
    ('Johnson Controls', 'Built the 1904 clock', 'The mechanism, or money for it', 'johnsoncontrols.com'),
    ('1904 World’s Fair Society', 'History group', 'Found and bought the clock’s control. Knows more about it than anyone', 'Find a contact'),
    ('Forest Park Forever', 'Forest Park', 'The place, and care for it. The store gave it a share of sales in May 2025', '314-367-7275, info@forestparkforever.org'),
    ('City Parks Department', 'City of St. Louis', 'Permission', '314-289-5300'),
    ('William L. Brown Center', 'Missouri Botanical Garden', 'Which plants last through a St. Louis summer', '314-577-0267'),
    ('Dogtown United', 'Neighborhood group', 'Who nearby could use a hand', '314-422-2997, dogtownunited@gmail.com'),
    ('Pianos for People', '3138 Cherokee St', 'The piano idea', '314-448-0484, pianosforpeople.org'),
    ('Alderman Bret Narayan', 'Ward 4', 'City help', '314-622-3287, Narayanb@stlouis-mo.gov'),
    ('A nonprofit lawyer', 'To be chosen', 'Articles, bylaws and Form 1023', 'Talk to three by February 5'),
    ('An accountant who knows marijuana', 'To be chosen', 'Gifts and the January 31 deadline', 'Ask the company’s own accountant first'),
    ('An outside bookkeeper', 'To be chosen', 'Counts the money and signs the monthly posting', 'Choose by April 2')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, '', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('charity:clock', 'The 1904 clock, by the company that built it', '112 feet across, hands of 50 and 74 feet, 1,000 lights', 'https://www.johnsoncontrols.com/building-insights/2023/history/this-month-in-history-august-1903'),
    ('charity:clock-photo', 'Photograph of the 1904 clock', 'Library of Congress', 'https://www.loc.gov/item/2013647931/'),
    ('charity:clock-control', 'Where the clock’s control is now', 'KSDK, on the 1904 World’s Fair', 'https://www.ksdk.com/article/news/history/1904-worlds-fair-st-louis-ferris-wheel-april-30/63-acd77549-e836-4824-98a5-0fa46fbff9ac'),
    ('charity:clock-1951', 'The second clock, 1951, and what replaced it', 'Forest Park Statues & Monuments', 'https://www.forestparkstatues.org/korean-war-memorial/'),
    ('charity:miss-jim', 'Miss Jim arrives, 1916', 'Photographs, St. Louis Post-Dispatch', 'https://www.stltoday.com/news/archives/1916-miss-jim-the-st-louis-zoos-first-celebrity-parades-into-town/collection_d4821ec6-de9c-11e7-ae7d-aba9767dafaa.html'),
    ('charity:detroit', 'The Detroit News and its elephant, 1922', 'Historic Detroit', 'https://historicdetroit.org/buildings/belle-isle-elephant-house'),
    ('charity:pulitzer', 'Joseph Pulitzer and the Statue of Liberty', 'National Park Service', 'https://home.nps.gov/stli/learn/historyculture/pulitzer-in-depth.htm'),
    ('charity:snow', 'Who clears what when it snows', 'City of St. Louis', 'https://www.stlouis-mo.gov/government/departments/street/street-division/snow-ice/citizen-role-in-a-storm.cfm'),
    ('charity:allies', 'People and groups who could help', 'Allies, on this site', '/organizations'),
    ('charity:city-events', 'City rules for an event on a street or in a park', 'Permits, insurance and how early to apply', '/missouri-regulations/city-of-st-louis/public-events'),
    ('charity:form-1023', 'IRS Form 1023', 'The application, filed at Pay.gov', 'https://www.irs.gov/forms-pubs/about-form-1023'),
    ('charity:public-support', 'The one-third rule for public charities', 'IRS', 'https://www.irs.gov/node/3163')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, '', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('charity:tax-notice', 'IRS Notice 2027-6', 'The January 31, 2027 deadline for the medical side', 'https://www.irs.gov/pub/irs-drop/n-27-06.pdf'),
    ('charity:proper', 'New Growth Horizon Charitable Foundation', 'Proper Cannabis’s charity: its yearly federal filings', 'https://projects.propublica.org/nonprofits/organizations/852248111')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_costs (project_id, name, amount_cents, note, added_by, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('Articles of incorporation', 2500, 'Missouri Secretary of State'),
    ('IRS Form 1023', 60000, 'Paid at Pay.gov'),
    ('Attorney General registration', 1500, 'Only until the IRS approves'),
    ('State report, each year', 1000, 'Online. Due August 31')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');

INSERT INTO project_panels (project_id, kind, ref_key, title, body, col, row, width, height, x, y, w, h, z, created_at)
  SELECT projects.id, seed.column1, '', '', '', seed.column2, seed.column3, seed.column4, seed.column5, seed.column6, seed.column7, seed.column8, seed.column9, seed.column10, projects.updated_at
  FROM projects, (VALUES
    ('plan', 1, 1, 6, 15, 24, 24, 480, 720, 1),
    ('timeline', 7, 1, 6, 6, 520, 24, 632, 300, 2),
    ('tasks', 7, 7, 6, 9, 520, 340, 632, 404, 3),
    ('ideas', 1, 16, 4, 10, 24, 760, 366, 480, 4),
    ('materials', 5, 16, 4, 10, 406, 760, 366, 480, 5),
    ('partners', 9, 16, 4, 10, 788, 760, 364, 480, 6),
    ('budget', 1, 26, 6, 8, 24, 1256, 480, 360, 7)) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Our own charity: one gift to St. Louis');
