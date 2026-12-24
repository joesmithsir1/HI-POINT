UPDATE projects SET goal = 'Give people aged 35 and older with high incomes a reason to choose Hi-Pointe. Make one numbered release of a 1 gram live rosin disposable and an edible that is not candy, presented like a fine watch, with the story behind it. Release it on November 19, 2027. Benchmark is a working name.', updated_at = UNIXEPOCH() WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

DELETE FROM project_sections WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made'));

DELETE FROM project_tasks WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made'));

DELETE FROM project_milestones WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made'));

DELETE FROM project_ideas WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made'));

DELETE FROM project_partners WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made'));

DELETE FROM project_materials WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made') AND created_at = (SELECT created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made'));

INSERT INTO project_sections (project_id, position, heading, body, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, projects.created_at FROM projects, (VALUES
    (1, 'The plan in one page', 'Two products, one numbered release, never made again. A 1 gram live rosin disposable in a machined metal shell, and a box of six savory bonbons. The case is built like a watch box. The lid closes like an iPhone box.

Three rules for everything in it:
1. If it feels light, it is not finished.
2. If it can be bought somewhere else, it does not go in.
3. If it needs words to explain why it is good, it is not good enough yet.

What we say in public: we wanted to find out how good it could be. Nothing about luxury, exclusivity or who it is for.

Decided:
1 gram is the smallest disposable.
Tim chooses the strains, the growers and the hash maker.
No discounts on it, ever.
Nothing is reserved before Release One.

Phase 1, January to March 2027: state answers, designers, makers, strains.
Phase 2, March to August: prototypes of the shell, the case and the bonbons. State approval.
Phase 3, September to mid November: make it, test it, start the mystery.
Phase 4, November 17 to 19: two private evenings, then the release, six days before Thanksgiving.
Phase 5, after: membership opens and Release Two starts.'),
    (2, 'Why there is room for it', 'From the menus of the stores on this site, December 19, 2026:

There are three 1 gram live rosin disposables: two at Kind Goods for $71.99 and one at Hi-Pointe for $90.
No vape costs more than $100, and every $100 vape is a 2 gram disposable.
The highest priced edible is $155, a 2,000 mg gummy pack.
Of 1,076 edibles, one is not sweet: a hot sauce at Hi-Pointe.

Prices here follow size and milligrams. Nothing costs more because of how it was made or what it comes in.

There is also a gap in the hardware. The two 1 gram devices found that are built for live rosin, CCELL''s Rosin Bar and Vision Box Elite, have plastic bodies. A 1 gram rosin disposable in solid metal has to be made. That is the reason to make it.'),
    (3, 'Who it is for', 'Five ZIP codes within 4.2 miles of the store have the largest share of households earning $150,000 or more:

63124, Ladue: 57 in 100 households
63122, Kirkwood: 44 in 100
63105, Clayton: 39 in 100
63119, Webster Groves: 33 in 100
63144, Brentwood: 30 in 100

Together that is about 19,000 households at $150,000 or more, and about 66,000 adults aged 35 and older. Those are two separate counts, not the same people.

Edibles are 15% of what Generation X spends and 20% of what baby boomers spend, against 7% for Generation Z. Vapes are 26% for millennials, 20% for Generation X and 13% for baby boomers. The two products together cover the whole group.

These are people who already own a good watch, a good pen and a good car key. This has to sit next to them and not look out of place.'),
    (4, 'Product one: the disposable', 'Inside: 1 g of live rosin. One strain, one grower, one hash maker, one batch. Nothing added.

The shell. A solid metal body, machined from one block, that the 1 gram device slides into with no visible seam, screw or logo. Think of the weight and the click of a good lighter. Black, or bare metal. The number of the set is engraved where only the owner will find it.

The device is disposable. The shell is not. It is kept, and the next release fits it. That makes the shell the thing people collect.

It also solves a rule. The device holds marijuana, so it must carry the state label. The shell holds no marijuana when it is sold, so it can stay clean.

Start with the CCELL Vision Box Elite, 1 ml. It is made for live rosin, with a stainless steel center post, three heat settings and a 10 second preheat. It measures 68 by 38 by 19 mm. The case minimum is 360 devices, so the hardware covers up to 300 sets with spares.

What to test: fill it with our own rosin and run it empty. Drop the shell from a table. Carry it for a month. Leave it in a cold car.

200 sets need 200 g of rosin. The hash maker says how much fresh frozen flower that takes, and that decides how much is grown.'),
    (5, 'Strains, growers and the hash maker: Tim chooses', 'What Missouri allows, so the choice can be made freely:

Grown at Hi-Pointe or bought from any licensed Missouri grower: allowed.
A strain from outside Missouri: small plants and tissue culture are allowed since November 12, 2026, at or under 0.3% THC. Plants under two inches are presumed to pass. It goes into the state tracking system the day it arrives.
Seeds from outside Missouri: not allowed.
Finished flower, hash or rosin from another state: not allowed.
A guest hash maker from anywhere: allowed, with a state agent ID before any work on the product.
Using a grower''s or hash maker''s name: get it in writing, and any claim in an ad has to match the label.

Dates that hold the plan together:
February 19: a strain from outside the state has to be ordered.
September 10: harvest and freeze.
September 24: wash and press.

If the strain already grows in Missouri, the February date does not apply.'),
    (6, 'Product two: the edible', 'The pick: six savory bonbons. They look like jewelry and none of them is dessert.

A chocolatier''s most difficult work, thin glossy shells made with almost no sugar, filled with things people order at the best restaurant in town. Six pieces, six fillings, each one its own finish. Examples to taste:
Black truffle and brown butter
Aged Parmigiano and black pepper
Saffron and toasted almond
Miso and black sesame
Smoked cream and whiskey barrel oak
Olive oil and bitter orange

Why this one: it is made for a pastry chef or chocolatier, it is not sweet, cocoa butter carries rosin well, and each piece is a clean single dose. No savory bonbon was found on a dispensary menu in the search for this plan. The nearest thing found was a box of 24 sweet chocolates that a cannabis chocolatier sold for $230 in 2017.

Two others to prototype beside it:
Savory pearls. Small gold pearls that burst, served from a machined metal tin with a mother of pearl spoon. The state may say they look too much like caviar.
A bitter digestif with no alcohol. Aged on Missouri oak, one ounce, in heavy cut glass with a ground stopper. For the end of dinner.

What limits the recipe: no frozen desserts and no acidified foods. Fillings with cream or cheese have to be stable without a refrigerator or be sold cold, so a food scientist checks each one. It cannot look like a product the chef already sells without marijuana.

How the partner works: they create the recipe and make every version with no marijuana in it. A licensed kitchen makes the finished batch. A partner without a state agent ID does not handle marijuana.'),
    (7, 'The case', 'The standard is a fine watch box and an iPhone box. One is about material. The other is about how it opens.

Outside: solid dark wood, ebony or walnut, with a deep polished lacquer or a flat matte finish. Square edges. No hinges, screws or magnets that can be seen. No logo on the outside. Only the number.

The opening: the iPhone lid rises slowly because the two halves fit almost perfectly and air has to get in. Ours should take about five seconds and make almost no sound. Make 20 lids and time them. Apple has patents on its box, so ours has its own construction.

Inside: full grain leather or fine suede, cut to the exact shape of each piece. Nothing moves when it is shaken. The shell on one level, the bonbons under it on a second level that lifts out.

The makers:
Taylor Box Company in Rhode Island has made presentation boxes since 1885, works in wood, and says it will run one box or a million.
Goochy makes wooden watch boxes in ebony, walnut and burl, with a minimum of 50 and four to six weeks.
Schantz Machine in Highland, Illinois machines titanium, steel, brass and aluminum in small orders. That is the shell.
An industrial designer draws all of it as one object. That is the most important person to hire.

Get samples from both box makers. Put them on a table next to a real watch box with the lights off and pick the one your hands choose.'),
    (8, 'What comes with it', 'Few pieces, all of them real.

The shell. Kept for good, numbered, and it fits the next release.
The stand. The same metal and the same wood as the case. The shell sits upright in it and charges.
The disc. A small metal disc set flush in the lid, stamped with the store''s elevation, the year and the number. It lifts out. It is the owner''s key to Release Two.
The book. A slim black cloth book like the one that comes with a serious watch. Large photographs, few words: the strain, the grower, the hash maker, the chef, the dates, the lab results, and what we threw away.

Nothing printed on plastic. No stickers, no lighter, no shirt, no grinder. Each piece is dated.'),
    (9, 'Packaging: what Missouri allows', 'The rule is 19 CSR 100-1.120. It limits color, words, logos and shapes. It does not limit wood, metal, leather or weight.

On any package that holds marijuana, including the bag it leaves in:
One main color. Up to two logos or symbols, no wider than the word "Marijuana" on the package.
"Marijuana" at least as large as any other word, and the red and white THC symbol.
A product name, the required label and a QR code. No story and no pictures.
No human, animal or fruit shapes.
Sealed, resealable, opaque and child resistant.
The state approves every design first. It takes up to 60 days.

How to keep the case clean:
1. The device and the bonbons each sit in a small sealed package that follows the rule exactly. One color, almost blank, made as well as the rest.
2. The case, the shell, the stand, the disc and the book hold no marijuana. They are a separate product, displayed apart from marijuana as the rule requires.

What the rule does not say: whether the case becomes packaging when the sealed packages are placed in it. If the state says yes, the case has to follow the color and wording limits too, and the design still works because it carries only a number. Ask in writing before the first sample is made.'),
    (10, 'Membership: after Release One, not before', 'A membership before the first release turns it into a sign-up form. The first one has to be seen, wanted and gone.

Release One. No membership and no list to join. Nobody is told one is coming. Every set is open to anyone aged 21 or older. One each.

The day after it sells out. The people who have one learn what the disc is for: it gets them a place in Release Two.

Release Two, a starting point to change:
One third for people with a disc.
One third drawn from a free list anyone can join.
One third open to anyone on release day.
At least a third is always open, so a person who has never heard of it still has a real chance. That is what keeps the hype alive.

What the law changes:
Keep it free to join. In Missouri, paying for a chance to win a prize is a lottery. A paid membership has to give something certain for the money, such as the events or the book. A lawyer should look at it before money is taken.
The disc works without a name. The store needs written permission to keep a customer''s name, and cannot refuse to serve someone who says no. Showing the disc proves membership and nobody has to be on a list.

Wineries work this way. Williams Selyem in California sells small releases to a list that costs nothing to join, and people wait to get on it.'),
    (11, 'How it is built up and revealed', 'Nobody is told it is rare. They see one piece at a time and work it out.

September 10, ten weeks out. A number and a date appear in a few places, with the owner''s permission: a hotel bar, a gallery, a tailor, a jeweler''s window. The number is the store''s elevation. Nothing else.
September 24. A 40 second film. Metal being cut, a lid closing, black glass, one hand. No voice, no name, no product.
October 8. A heavy black card in the mail to homes in the five ZIP codes, by postal route, so no customer list is used. The number, the date and one line: "We have been working on one thing since January."
October 22. Each maker shows only their own part. The machinist shows the shell being cut from the block. The chef cuts one bonbon in half. Nobody shows the whole thing.
November 8. The closed case goes on display alone in the store, after the sneaker show. The staff may say one sentence: "It opens on the 19th."
November 9. Two or three writers see everything, to publish on the 17th.
November 17 and 18. Two private evenings away from the store. The case is opened for the first time. The chef serves the bonbons with no marijuana in them. No marijuana is on site and nothing can be ordered or held.
November 19. The release. When the last one is gone, the case on display is closed again and stays there.

If asked why: "We wanted to find out how good it could be."'),
    (12, 'What has to be decided at the store', 'Leave it out of every offer. 25% off solventless on Sundays, 20% off every morning, 25% off a first visit, veterans, seniors, birthdays and points would all apply unless the rules say they do not. The policy: this product is never discounted, for anyone, including staff.
Payment. Cash, an ATM and Dutchie Pay, no credit cards. A high price needs Dutchie Pay set up with the buyer before they come to the counter.
The counter. One person hands it over, sitting down, and lets the buyer open it.
How many. 200 is the working number. The device minimum of 360 allows up to 300.
Price. Add up the real cost of one set first. Then put the finished prototype in the hands of ten people it is for and ask what they would pay.')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_sections (project_id, position, heading, body, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, projects.created_at FROM projects, (VALUES
    (13, 'Questions for the state, a lawyer and our own team', 'For the state:
1. Does a case with no marijuana in it become packaging when the sealed packages are placed in it?
2. If the label is on the device, can the device be sold beside a metal shell that covers the label when it is used?
3. Can the book, the stand and the disc be included with the purchase?
4. Can a card or a number in a window go up before the release without saying who it is from?
5. Would gold savory pearls be too close to caviar?

For a lawyer:
6. Is Benchmark free to use for this?
7. Can a disc give its owner a place in the next release, and can a free drawing give a chance to buy?
8. One agreement for the grower, the hash maker, the chef and the designer that covers names, photographs and silence until November 17.

For our own team:
9. Can our manufacturing license and kitchen make an edible today? If not, which licensed Missouri kitchen would?
10. How much rosin can we make from one harvest?')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Phase 1: Ask cultivation and manufacturing how much rosin one harvest makes and if the kitchen can make an edible', '2027-01-08'),
    ('Phase 1: Send the state questions about the case, the shell, the disc and the teasers', '2027-01-15'),
    ('Phase 1: Order three real boxes to beat: a fine watch box, a jewelry box and a new iPhone', '2027-01-15'),
    ('Phase 1: Have a lawyer search the name and write one agreement for every partner', '2027-01-22'),
    ('Phase 1: Interview three industrial designers. Hire one to draw the shell, the case and the stand as one object', '2027-02-05'),
    ('Phase 1: Choose the strain, the grower and the hash maker', '2027-02-12'),
    ('Phase 1: Meet Nathaniel Reid, Simone Faure and Brian Pelletier about six savory bonbons', '2027-02-12'),
    ('Phase 1: If the strain is from outside Missouri, order it now and tell the state compliance officer before it arrives', '2027-02-19'),
    ('Phase 1: Get samples and prices from Taylor Box, Goochy and Schantz for 100, 200 and 300 sets', '2027-03-12'),
    ('Phase 1: Decide yes or no, the number of sets and the budget', '2027-03-19'),
    ('Phase 2: Hire one photographer and one filmmaker for the whole year', '2027-03-26'),
    ('Phase 2: Fill the 1 gram device with our own rosin and run ten of them empty', '2027-04-02')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Phase 2: Taste the bonbons, the pearls and the digestif with no marijuana in them. Choose one', '2027-04-23'),
    ('Phase 2: Hold the first machined shell. Change the weight, the edges and the click until it is right', '2027-05-07'),
    ('Phase 2: Have a food scientist check shelf life and dose for every filling', '2027-05-21'),
    ('Phase 2: Send the device, package and label designs to the state. Approval can take 60 days', '2027-06-04'),
    ('Phase 2: Approve one finished case, stand, disc and book. Time the lid', '2027-06-18'),
    ('Phase 2: Order the shells, cases, stands and discs', '2027-07-02'),
    ('Phase 2: Get a state agent ID for a guest hash maker and anyone else who handles the product', '2027-07-16'),
    ('Phase 2: Order the devices and marijuana packages after the state approves them', '2027-08-06'),
    ('Phase 3: Harvest and freeze', '2027-09-10'),
    ('Phase 3: Place the number and the date in the first windows, with written permission', '2027-09-10'),
    ('Phase 3: Wash and press, on film', '2027-09-24'),
    ('Phase 3: Mail the black cards by postal route', '2027-10-08')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Phase 3: Test the rosin and the edible at a licensed lab', '2027-10-15'),
    ('Phase 3: Take it out of every discount, reward and staff offer in the register', '2027-10-22'),
    ('Phase 3: Fill, seal, number and inspect every set by hand. Throw out anything with a mark on it', '2027-11-05'),
    ('Phase 4: Hold the two private evenings with no marijuana on site', '2027-11-18'),
    ('Phase 5: Tell the owners what the disc is for and open the free list', '2027-11-29'),
    ('Phase 5: Write down the cost, how fast it sold and what buyers said', '2027-12-10')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_milestones (project_id, title, on_date, created_at)
  SELECT projects.id, seed.column1, seed.column2, projects.created_at FROM projects, (VALUES
    ('Designer hired', '2027-02-05'),
    ('Strain, grower and hash maker chosen', '2027-02-12'),
    ('State answers on the case and the shell', '2027-02-26'),
    ('Decision to go ahead, with the number of sets', '2027-03-19'),
    ('Edible chosen', '2027-04-23'),
    ('Designs sent to the state', '2027-06-04'),
    ('One finished set approved', '2027-06-18'),
    ('State approval due', '2027-08-03'),
    ('Every set packed and numbered', '2027-11-05'),
    ('Release day', '2027-11-19')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_ideas (project_id, text, status, created_by, created_at)
  SELECT projects.id, seed.column1, 'open', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('The lid takes exactly as long to open as one breath in.'),
    ('The shell is cut from a single block of titanium, and the leftover block is on display.'),
    ('Only one finish exists. Next year it is a different one, so the year can be told from across a room.'),
    ('A jeweler sets one small stone in one shell out of the whole release. Nobody is told which.'),
    ('The number on the last set is held back and never sold. It goes in the store wall with the year.'),
    ('Each bonbon sits in its own polished metal cup, like a ring in a ring box.'),
    ('One bonbon in the box is left out of the menu card. Buyers have to work out what it is.'),
    ('A hidden drawer in the case that the book does not mention.'),
    ('The film shows every failed prototype being cut in half.'),
    ('A service: send the shell back and it is polished and returned for life.'),
    ('The case doubles as a watch box or cufflink box when it is empty.'),
    ('Private engraving on the inside of the shell, done while the buyer waits.')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_ideas (project_id, text, status, created_by, created_at)
  SELECT projects.id, seed.column1, 'open', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('A dinner for 12 owners with the chef, the grower and the hash maker at the table.'),
    ('The stand is made from the same block of wood as the case it came with, so the grain matches.'),
    ('Two sets are given to people in St. Louis who would never buy one: a nurse, a teacher. No press about it.'),
    ('Release Two is made with a different St. Louis craft each year: glass, watchmaking, a piano maker.'),
    ('The smell of the case is chosen on purpose. Cedar, leather, nothing sweet.'),
    ('A one page record for each set: who machined it, who packed it, on what day, signed.'),
    ('Nothing is posted by the store on release day except the closed case.'),
    ('The empty device goes back to the store and is recycled. The owner keeps the shell.')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_partners (project_id, name, organization, role, contact, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, projects.created_at FROM projects, (VALUES
    ('Industrial designer', 'To be hired', 'Draws the shell, the case and the stand as one object', 'Interview three by February 5'),
    ('Schantz Machine & Fabrication', 'Highland, Illinois', 'The metal shell. Titanium, steel, brass and aluminum, small orders', '618-651-4084, schantzfab.com'),
    ('Taylor Box Company', 'Warren, Rhode Island', 'Presentation boxes since 1885, part of Pusterla 1880. The case', '800-304-6361'),
    ('Goochy', 'Guangxi, China', 'Wooden watch boxes in ebony, walnut and burl. Minimum of 50', 'goochybox.com'),
    ('GPA Global', 'Packaging company', 'Won a 2026 award for a whiskey presentation box. Second quote for the case', 'Find a contact'),
    ('Hamilton Devices', 'CCELL distributor', 'The 1 gram device, samples and custom work', 'hamiltondevices.com'),
    ('Nathaniel Reid', 'Nathaniel Reid Bakery, Kirkwood', 'Pastry Chef of the Year in 2010 and James Beard semifinalist. The bonbons', 'nrbakery.com'),
    ('Simone Faure', 'La Patisserie Chouquette', 'Pastry chef and James Beard semifinalist. The bonbons', 'Find a contact'),
    ('Brian Pelletier', 'Kakao Chocolate, Maplewood', 'Chocolatier. The bonbons', '314-645-4446, kakaochocolate.com'),
    ('Melissa Coppel', 'Melissa Coppel School', 'Teaches fine bonbon work, including black truffle. A guest or an adviser', 'school.melissacoppel.com'),
    ('Ladue News', 'Press', 'Says most of its readers have household incomes over $100,000. Ask for the current media kit', '314-863-3737, laduenews.com'),
    ('Division of Cannabis Regulation', 'State of Missouri', 'Written answers and design approval', 'health.mo.gov/safety/cannabis')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, '', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('benchmark:packaging', 'What Missouri allows on a package', 'Packaging, labeling and product design rules', '/missouri-regulations'),
    ('benchmark:plants', 'Missouri guidance on plants from outside the state', 'October 21, 2026. Small plants and tissue culture yes, seeds no', 'https://health.mo.gov/business-professionals/cannabis-regulation/licensee-compliance-guidance/acquiring-plant-material'),
    ('benchmark:device', 'CCELL Vision Box Elite, 0.5 and 1 ml', 'Size, heat settings and case prices', 'https://hamiltondevices.com/product/vision-box-elite/'),
    ('benchmark:device-guide', 'Guide to hardware for live rosin', 'What to test before ordering', 'https://hamiltondevices.com/live-rosin/hardware-guide/'),
    ('benchmark:shell', 'Schantz Machine & Fabrication', 'Metals and small orders', 'https://schantzfab.com/cnc-machining/'),
    ('benchmark:case', 'Goochy wooden watch boxes', 'Woods, minimum and lead time', 'https://goochybox.com/'),
    ('benchmark:taylor', 'Taylor Box Company', 'One box or a million boxes', 'https://pbn.com/packaging-firm-thinks-outside-box92321/'),
    ('benchmark:lid', 'Why an iPhone box opens slowly', 'How the fit and the air do it', 'https://bgr.com/2166176/why-iphone-boxes-are-so-hard-to-open/'),
    ('benchmark:bonbon', 'Black truffle bonbons by Melissa Coppel', 'The craft to reach. This recipe is still sweet', 'https://school.melissacoppel.com/classes/black-truffle-bonbon/'),
    ('benchmark:price', 'High-end edibles in 2017', 'A box of 24 cannabis chocolates at $230', 'https://www.maxim.com/entertainment/high-end-edibles-2017-/'),
    ('benchmark:reid', 'Nathaniel Reid Bakery awards', '', 'https://www.nrbakery.com/about'),
    ('benchmark:list', 'How the Williams Selyem list works', 'Free to join, small releases', 'https://www.williamsselyem.com/acquire/')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, '', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('benchmark:who', 'Income and age by ZIP code', 'Local demographics on this site', '/local-demographics')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made');

DELETE FROM project_panels WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made') AND kind = 'material' AND ref_key NOT IN (SELECT item_key FROM project_materials WHERE project_id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Benchmark: one disposable and one edible, made as well as they can be made'));
