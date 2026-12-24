INSERT INTO projects (owner_id, kind, title, goal, stage, event_date, created_at, updated_at)
  SELECT id, 'project', 'Benchmark: one disposable and one edible, made as well as they can be made', 'Give people aged 35 and older with high incomes a reason to choose Hi-Pointe. Make one numbered release of a live rosin disposable and a savory edible, with local makers, the full story and gifts worth keeping. Release it on November 19, 2027. Benchmark is a working name.', 'plan', '', UNIXEPOCH(), UNIXEPOCH() FROM accounts WHERE username = 'tim kosuge';

INSERT INTO project_members (project_id, account_id, added_at)
  SELECT id, owner_id, created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_sections (project_id, position, heading, body, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, projects.created_at FROM projects, (VALUES
    (1, 'The plan in one page', 'The idea: make two products with no shortcuts anywhere, and document every step. A live rosin disposable in a metal body, and a savory edible that is not candy. One numbered batch. It is not made again.

What we say in public is only this: we wanted to find out how good it could be. We never use the words luxury, exclusive, elite or VIP. The people it is for will see it.

Phase 1, January to March 2027: get answers from the state, pick the partners, order the plant.
Phase 2, March to August: grow it, design it, build prototypes and photograph everything.
Phase 3, September to mid November: make it, test it, and start the mystery.
Phase 4, November 17 to 19: two private evenings, then the release, six days before Thanksgiving.
Phase 5, after: publish what we learned and decide if there is a second one.

It comes after the sneaker show, which ends November 6. The same locking glass cases can be used for both.'),
    (2, 'Why there is room for it', 'From the menus of the stores on this site, December 19, 2026:

No vape costs more than $100 at any of these stores. Every $100 vape is a 2 gram disposable. The price goes up because there is more in it, not because it is better.
Live rosin disposables, 0.5 g: $42.99 to $55. There are 42 of them and Hi-Pointe''s own Lush Labs is one, at $52.
The highest priced edible is $155. It is a 2,000 mg gummy pack.
Of 1,076 edibles listed, one is savory: a hot sauce at Hi-Pointe.

Prices on these menus follow size and milligrams. No product at any of these stores costs more because of how it was made, who made it or what it comes in.

Hi-Pointe can do it because the same company grows, makes and sells. Lush Labs already makes rosin with only ice water, heat and pressure.'),
    (3, 'Who it is for', 'Five ZIP codes within 4.2 miles of the store have the largest share of households earning $150,000 or more:

63124, Ladue: 57 in 100 households
63122, Kirkwood: 44 in 100
63105, Clayton: 39 in 100
63119, Webster Groves: 33 in 100
63144, Brentwood: 30 in 100

Together that is about 19,000 households at $150,000 or more, and about 66,000 adults aged 35 and older. Those are two separate counts, not the same people.

What older consumers spend on: edibles are 15% of what Generation X spends and 20% of what baby boomers spend, against 7% for Generation Z. Vapes are 26% for millennials, 20% for Generation X and 13% for baby boomers. The edible matters more as the customer gets older. The disposable is for the younger half of this group.

How they should be treated: no line, no crowd, someone who can answer any question, and nothing that looks like a dispensary when it is sitting in their house.'),
    (4, 'The name and the story', 'Hi-Pointe is named for one of the highest points in the City of St. Louis. Surveyors mark a known height by setting a brass disc in stone, stamped with the elevation and the date. It is called a benchmark. The word also means the standard that everything else is measured against.

That is the whole product in one word, and it is ours. No other store can tell this story.

How it is used:
The name on the product is the elevation of the store, as a number. Have it measured by a surveyor and film it.
Every set comes with a real brass survey disc, stamped with that elevation, the year and the number of the set.
The book that comes with it is made like a surveyor''s field book.
The mystery before the release uses only the disc, the number and the date.

A name that is only a number and one word also fits Missouri''s packaging rule, which allows very little on a package.

Benchmark is a common word. Have a trademark lawyer search it before anything is printed.'),
    (5, 'Product one: the disposable', 'What is in it: 0.5 g of live rosin from one plant variety, grown in one place, made in one batch. Nothing added.

The plant. Hi-Pointe grows it from a variety with a real history. The strongest candidate is Chemdog. Greg Krzanowski grew it from seeds he got at a Grateful Dead show in 1991, and it is in the family of Sour Diesel and OG Kush. He now runs cultivation for Canna Provisions in Massachusetts. At least one nursery sells cuts it says he verified himself. Ask him to be part of it by name, in writing.

Why now: since November 12, 2026, Missouri growers may bring in small plants and tissue culture from outside the state if they are at or under 0.3% THC. Plants under two inches are presumed to pass. Seeds from outside are no longer allowed, so it has to be a cutting or tissue culture. It is entered in the state tracking system the day it arrives.

The hash maker. Invite a guest to wash and press the batch at our facility. Nikka T of Essential Extracts, who has made hash for more than 20 years, is the first name to ask. Head Change in St. Louis is the local choice. A guest who works on the product needs a state agent ID first.

The hardware. The CCELL Rosin Bar is a 0.5 ml device built for rosin with a full metal body, and the maker offers customization. Start there, then ask for our own body: heavier, one finish, no light show. Fill samples with our own rosin and run them empty before ordering.

200 devices is only 100 g of rosin. Ask the hash maker how much fresh frozen flower that takes.'),
    (6, 'Product two: the edible', 'Not candy and not a gummy. Low dose, so a person can have one at dinner. Today''s shelf competes on how many milligrams fit in a bag.

Three to prototype:
A. Finishing salts. Flake salt with herbs, citrus or black truffle, made to go on food at the table. Nathaniel Reid, the pastry chef in Kirkwood and a James Beard semifinalist, launched his own line of gourmet salts in 2018. Each portion is sealed on its own so the dose is exact.
B. A savory caramel or shortbread. Rosemary and sea salt, or Missouri black walnut and aged cheese. Honeymoon Chocolates in St. Louis won a 2026 Good Food Award for a rosemary sea salt caramel.
C. A very dark chocolate with almost no sugar, made with Kakao in Maplewood. Honeybee, a St. Louis brand already on these menus, has a former Bissinger''s chocolatier, so chocolate alone will not stand out.

A is the one nobody else has. It belongs on a table, it is not sweet, and it comes from a chef this customer already buys from.

How the partner works: they create the recipe and make every version with no marijuana in it. Our licensed facility makes the finished batch. A partner who does not hold a state agent ID does not handle marijuana.

Served beside it, with no marijuana: caviar from L''Osage in Osage Beach, Missouri. They have raised paddlefish for caviar since the 1980s. It is a St. Louis table story that most people here have never heard.

Not allowed in Missouri: frozen desserts and acidified foods, which rules out pickles and most new hot sauces.'),
    (7, 'The set and what comes with it', 'Everything here should be something a person would buy on its own.

The case. Missouri black walnut with a leather lining and brass corners. Florissant Woodworks makes presentation boxes and says one of its whiskey boxes went to European royalty.
The field book. Letterpress cover from The Firecracker Press on Cherokee Street. It has the surveyor''s reading, the plant''s history, every date, the names of everyone who touched it, the test results and what went wrong.
The brass disc. Stamped with the elevation, the year and the set number. A paperweight that will still be here in 100 years.
The leather sleeve. Holds the device in a pocket. Sole Survivor in Maplewood or Hollis Leather on Cherokee Street.
The salt cellar and spoon. Walnut or brass, for the finishing salt.
A print of one photograph from the harvest, signed by the photographer.

Rules for the gifts: no plastic, no logo larger than a thumbnail, dated, numbered, made within driving distance when possible. Fewer pieces beats more pieces.'),
    (8, 'Packaging: what Missouri allows', 'This is the hardest rule for this project, so the design starts from it. The rule is 19 CSR 100-1.120.

On any package that holds marijuana, including the bag it leaves in:
One main color. Up to two logos or symbols, each no wider than the word "Marijuana" on the package.
The word "Marijuana" at least as large as any other word, and the red and white THC symbol.
A product name, the required label and warnings, and a QR code. No story, no pictures, no other words.
No human, animal or fruit shapes. Not similar to a product that has no marijuana in it, so the edible cannot look like the chef''s own.
Sealed, resealable, opaque and child resistant.
The state approves every design first. It takes up to 60 days.

The device itself holds marijuana, so it carries the label too, unless the state approves another place for it.

The way through, in two parts:
1. The marijuana package is small, heavy and almost blank. One color, one number. The rule and good taste want the same thing. The QR code opens the full story and the film.
2. The walnut case, the book, the disc and the leather are a separate product with no marijuana in it. They are displayed apart from marijuana, as the rule requires, and sold or given with it.

The rule does not say whether a case the customer puts the package into counts as packaging. Ask the state in writing before anything is made. If the answer is no, the case goes home empty beside the sealed package.

The wood, metal and leather are not the problem. The rule limits color, words, logos and shapes. Only the container closest to the product must be made of food-safe material.'),
    (9, 'How it is built up and revealed', 'Nobody is told it is rare. They are shown how much work it was, a piece at a time.

September 10, ten weeks out. Brass discs appear in a few places with the owner''s permission: a restaurant bar, a gallery, a wine shop, the case at Kakao. A number and a date. Nothing else.
September 24. A 40 second film with no voice and no product. Hands, ice water, brass, salt.
October 8. A letterpress letter in the mail to homes in the five ZIP codes, by postal route, so no customer list is used. "We have been working on one thing since January. November 19."
October 22. The partners each show only their own piece. The woodworker shows a box. The chef shows a salt. Nobody shows the whole thing.
November 8. One set goes in the glass case in the store, after the sneaker show. The book is open. The two marijuana packages are not on display with it.
November 9. Two or three writers get the whole story, to publish on the 17th.
November 17 and 18. Two private evenings, away from the store, for people who answered the letter. The reply card asks for written permission to keep their name. The chef serves every recipe with no marijuana in it, and the caviar. No marijuana is on site.
November 19. The release. One set per person, reserved ahead and picked up by appointment, no sets held for insiders. When it is gone the case stays on display with the last disc missing.

What we say when asked why: "We wanted to find out how good it could be." "It took eleven months. Everything we did is in the book." Publish what failed. It is the reason people will believe the rest.'),
    (10, 'What has to be decided at the store', 'No discounts on it. Hi-Pointe has 25% off solventless on Sundays, 20% off every morning and 25% off a first visit. All of those would apply to this unless it is left out. Write that into the rules before the release.
Payment. The store takes cash, an ATM and Dutchie Pay, no credit cards. That is a problem for a high price. Let people reserve and pay ahead with Dutchie Pay.
Pickup by appointment, with one person who knows every detail.
Names. The store may not keep a record that identifies an adult-use customer unless they agree in writing. Each set has a number, and joining the list for the next one is their choice.
Price. Do not set it yet. Add up the real cost of one set, then show the prototype to ten people it is for and ask what they would pay.
How many. 100, 200 or 300. 200 sets is about 1 for every 95 households in those ZIP codes that earn $150,000 or more.'),
    (11, 'Questions for the state, a lawyer and our own team', 'For the state:
1. Is a case with no marijuana in it "packaging" if it is sold with a marijuana product, or if the customer puts the product in it?
2. Can the book and the disc be given with the purchase, and can they carry the product''s name?
3. Where can the required label go on a metal device?
4. Can a mailer or a brass disc with no company name on it be used before a release, or must it say who it is from?
5. Can the chef be named on the product or only in the story?

For a lawyer:
6. Is Benchmark free to use for this? Is a store elevation as a product name?
7. What agreement lets us use the breeder''s, the hash maker''s and the chef''s names?
8. Federal hemp law changed on December 11, 2026. Does that affect shipping small plants or tissue culture to us?

For our own team:
9. Can our manufacturing license and kitchen make an edible today? If not, which licensed Missouri kitchen would make it?
10. Is there room to grow one variety alone, indoors or in the greenhouse, and harvest by September 10?
11. How long does a new agent ID take for a guest?')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Phase 1: Ask cultivation and manufacturing if they can grow one variety alone and make an edible, and by when', '2027-01-08'),
    ('Phase 1: Send the questions about the case, the gifts, the device label and the teasers to the Division of Cannabis Regulation', '2027-01-15'),
    ('Phase 1: Have a lawyer search the name and draft one agreement for all the partners', '2027-01-22'),
    ('Phase 1: Write to Greg Krzanowski through Canna Provisions about growing Chemdog here with his name on it', '2027-01-22'),
    ('Phase 1: Write to two guest hash makers: Nikka T and Head Change', '2027-01-29'),
    ('Phase 1: Meet Nathaniel Reid. Bring the finishing salt idea, and ask if he still makes his salts', '2027-02-05'),
    ('Phase 1: Visit Kakao, Sole Survivor, Hollis Leather, The Firecracker Press and Florissant Woodworks', '2027-02-12'),
    ('Phase 1: Order a few small plants or tissue culture so they are ready if the answer is yes, and tell the state compliance officer before they arrive', '2027-02-19'),
    ('Phase 1: Get a price for one set, every part, at 100, 200 and 300 sets', '2027-03-12'),
    ('Phase 1: Decide yes or no, the number of sets and the budget', '2027-03-19'),
    ('Phase 2: Have a surveyor measure the store elevation, and film it', '2027-03-26'),
    ('Phase 2: Hire one photographer for the whole year', '2027-03-26')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Phase 2: Order four rosin devices, fill them with our own rosin and run each one empty', '2027-04-02'),
    ('Phase 2: Taste three edible prototypes with no marijuana in them. Choose one', '2027-04-23'),
    ('Phase 2: Choose the device body from a finished sample', '2027-05-28'),
    ('Phase 2: Send the product, package and label designs to the state. Approval can take 60 days', '2027-06-04'),
    ('Phase 2: Approve the walnut case, the leather, the brass disc and the book as finished samples', '2027-06-11'),
    ('Phase 2: Get state agent IDs for the guest hash maker and anyone else who handles the product', '2027-07-16'),
    ('Phase 2: Order the devices and the marijuana packages after the state approves them', '2027-08-06'),
    ('Phase 3: Harvest and freeze', '2027-09-10'),
    ('Phase 3: Set out the brass discs with written permission from each place', '2027-09-10'),
    ('Phase 3: Wash and press with the guest hash maker, on film', '2027-09-24'),
    ('Phase 3: Mail the letters to the five ZIP codes by postal route', '2027-10-08'),
    ('Phase 3: Test the rosin and the edible at a licensed lab. Print the results in the book', '2027-10-15')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Phase 3: Take it out of every standing discount and set up reserve and pay ahead', '2027-10-22'),
    ('Phase 3: Train everyone who will hand it over', '2027-11-05'),
    ('Phase 3: Fill, pack and number every set', '2027-11-05'),
    ('Phase 4: Hold the two private evenings with no marijuana on site', '2027-11-18'),
    ('Phase 5: Write down the cost, the buyers’ comments and how fast it sold', '2027-12-10')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_milestones (project_id, title, on_date, created_at)
  SELECT projects.id, seed.column1, seed.column2, projects.created_at FROM projects, (VALUES
    ('The state answers on the case and the gifts', '2027-02-26'),
    ('Decision to go ahead, with the number of sets', '2027-03-19'),
    ('Edible chosen', '2027-04-23'),
    ('Designs sent to the state', '2027-06-04'),
    ('Every other part approved as a finished sample', '2027-06-11'),
    ('State approval due', '2027-08-03'),
    ('Harvest, and the first brass discs appear', '2027-09-10'),
    ('Every set packed and numbered', '2027-11-05'),
    ('Release day', '2027-11-19'),
    ('Decide on a second one', '2028-01-14')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_ideas (project_id, text, status, created_by, created_at)
  SELECT projects.id, seed.column1, 'open', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('Open the field book with the first three tries that failed and why.'),
    ('The disc for set number 1 is set into the sidewalk or wall at the store and stays there.'),
    ('A buyer who brings the empty device back gets the next year’s disc first. The batteries are recycled.'),
    ('The walnut comes from one named Missouri tree. A map of where it stood is in the book.'),
    ('A dinner by the chef where every course uses the salt with no marijuana in it. The salt with marijuana is only sold at the store.'),
    ('A phone number on the brass disc. It plays 20 seconds of the ice water wash and hangs up.'),
    ('Record the sound of the whole process and press it as a small vinyl record for the set.'),
    ('Pair the salt with one wine and one cheese from Missouri. The pairing card is in the box.'),
    ('Put the drying room, the hash wash and the kitchen on one live camera for one night.'),
    ('Have someone from each partner sign the last page of every book by hand.'),
    ('A second edible for the holidays: black walnut and aged cheese shortbread.'),
    ('Black truffle honey in single portions, if the kitchen can hold the dose exact.')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_ideas (project_id, text, status, created_by, created_at)
  SELECT projects.id, seed.column1, 'open', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('A plain version of the salt with no marijuana, sold year round by the chef, that carries the same number.'),
    ('Give case number 2, with no marijuana in it, to a St. Louis museum or library with the photographs.'),
    ('Show the cost. One page in the book lists what every part cost to make.'),
    ('Leave a blank page in the book for the owner to write who they shared it with.'),
    ('Work with one hotel, one tailor and one golf club that already serve this customer. They get the letter, not a flyer.'),
    ('A price that never changes. No sale, no leftover, no second batch.'),
    ('A second release built on a different St. Louis height or landmark.'),
    ('Winner of the sneaker show paints one walnut case for the charity.')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_partners (project_id, name, organization, role, contact, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, projects.created_at FROM projects, (VALUES
    ('Nathaniel Reid', 'Nathaniel Reid Bakery', 'Pastry chef in Kirkwood. James Beard semifinalist in 2019, 2020 and 2025. Finishing salt', 'nrbakery.com'),
    ('Brian Pelletier', 'Kakao Chocolate', 'Owner. Small-batch chocolate, 7272 Manchester, Maplewood', '314-645-4446, kakaochocolate.com'),
    ('Honeymoon Chocolates', 'St. Louis', 'Chocolate sweetened with honey. 2026 Good Food Award, rosemary sea salt caramel', 'Find a contact. The storefront closed'),
    ('L’Osage Caviar', 'Osage Catfisheries, Osage Beach', 'Missouri paddlefish caviar, served with no marijuana', '573-348-1190, osagecaviar.com'),
    ('Greg "Chemdog" Krzanowski', 'Canna Provisions, Massachusetts', 'Grew the first Chemdog. Director of cultivation', 'smashhitscannabis.com'),
    ('Nikka T', 'Essential Extracts', 'Guest hash maker, more than 20 years', 'Find a contact'),
    ('Head Change', 'Curador, St. Louis', 'Local hash maker. Voted best concentrate in Missouri in 2024', 'headchange710.com'),
    ('Florissant Woodworks', 'Florissant', 'Presentation boxes in local hardwoods', 'florissantwoodworks.com'),
    ('Annie Rye', 'Sole Survivor, Maplewood', 'Lead leather designer', '314-932-1475, solesurvivorleather.com'),
    ('Kristin McDonough', 'Hollis Leather', 'Leather maker, 2617 Cherokee St', 'hollis-leather.com'),
    ('The Firecracker Press', 'St. Louis', 'Letterpress printing, 2838 Cherokee St', '314-479-0483, firecrackerpress.com'),
    ('Hamilton Devices', 'CCELL distributor', 'Rosin device samples and custom bodies', 'hamiltondevices.com')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_partners (project_id, name, organization, role, contact, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, projects.created_at FROM projects, (VALUES
    ('Ladue News', 'Press', 'Says most of its readers have household incomes over $100,000. Ask for the current media kit', '314-863-3737, laduenews.com'),
    ('Division of Cannabis Regulation', 'State of Missouri', 'Written answers and design approval', 'health.mo.gov/safety/cannabis')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, '', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('benchmark:plants', 'Missouri guidance on plants from outside the state', 'October 21, 2026. Small plants and tissue culture yes, seeds no', 'https://health.mo.gov/business-professionals/cannabis-regulation/licensee-compliance-guidance/acquiring-plant-material'),
    ('benchmark:packaging', 'What Missouri allows on a package', 'Packaging, labeling and product design rules', '/missouri-regulations'),
    ('benchmark:chemdog', 'Greg "Chemdog" Krzanowski at Smash Hits', 'The story of the plant', 'https://smashhitscannabis.com/'),
    ('benchmark:cuts', 'Chemdog cuts said to be verified by Krzanowski', 'Orders pause until the week of January 4, 2027', 'https://www.getseedsrighthere.com/clones/old-school-weed-clones/'),
    ('benchmark:device', 'CCELL Rosin Bar, 0.5 ml', 'Metal body, made for rosin, can be customized', 'https://www.ccell.com/all-in-ones/rosin-bar'),
    ('benchmark:device-guide', 'Guide to hardware for live rosin', 'What to test before ordering', 'https://hamiltondevices.com/live-rosin/hardware-guide/'),
    ('benchmark:reid', 'Nathaniel Reid Bakery awards', '', 'https://www.nrbakery.com/about'),
    ('benchmark:reid-salt', 'Nathaniel Reid’s gourmet salts, 2018', 'Feast Magazine', 'https://www.feastmagazine.com/the-feed/st_louis_news/collection_4e2fb1d4-ed15-11e8-9ff0-674f7471db75.html'),
    ('benchmark:good-food', '2026 Good Food Award winners', 'Honeymoon Chocolates, rosemary sea salt caramel', 'https://goodfoodfdn.org/awards/winners/2026/'),
    ('benchmark:kakao', 'Best chocolate shops in St. Louis', 'St. Louis Magazine', 'https://www.stlmag.com/dining/best-chocolate-shops-in-st-louis/'),
    ('benchmark:oil', 'Oui’d Chef finishing oils in California', 'The closest savory product found: olive and truffle oil, 85 mg, $16 and $22', 'https://www.businesswire.com/news/home/20251105918865/en/Cannabis-Culinary-Pioneer-Lehua-Brands-Launches-Ouid-Chef-First-of-its-Kind-Gourmet-Infused-Finishing-Oil-Collection'),
    ('benchmark:caviar', 'L’Osage Caviar', 'Raised in Missouri', 'https://mofarmerscare.com/blog/osage-catfisheries-inc-diversifying-agriculture-through-aquaculture/')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, '', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('benchmark:walnut', 'Florissant Woodworks', 'Presentation boxes', 'https://florissantwoodworks.com/'),
    ('benchmark:leather', 'Sole Survivor', 'Leather makers in Maplewood', 'https://www.solesurvivorleather.com/pages/visit-sole-survivor'),
    ('benchmark:who', 'Income and age by ZIP code', 'Local demographics on this site', '/local-demographics')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');
