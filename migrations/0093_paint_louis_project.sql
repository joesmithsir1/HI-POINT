INSERT INTO projects (owner_id, kind, title, goal, stage, event_date, created_at, updated_at)
  SELECT id, 'project', 'Paint Louis and the artist sneaker show', 'Make Hi-Pointe the dispensary St. Louis artists know and work with. Start by supporting Paint Louis, then run an artist sneaker show and auction in the store, then repeat it every year and build something of our own from it.', 'plan', '', UNIXEPOCH(), UNIXEPOCH() FROM accounts WHERE username = 'tim kosuge';

INSERT INTO project_members (project_id, account_id, added_at)
  SELECT id, owner_id, created_at FROM projects WHERE id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');

INSERT INTO project_sections (project_id, position, heading, body, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, projects.created_at FROM projects, (VALUES
    (1, 'The plan in one page', 'Phase 1, January to March 2027: meet the people. Paint Louis organizers, artists, sneaker shops and one charity partner. Get the legal answers in writing.
Phase 2, April to September 2027: support Paint Louis. It started in 1997, so 2027 is 30 years. Sponsor it, sponsor local artists on the wall, and use the booth to invite artists and visitors to the sneaker show.
Phase 3, October and November 2027: the sneaker show. Local artists each paint a pair. The pairs sit in glass cases in the store, people vote, and an auction pays for something artists actually need.
Phase 4, 2028: repeat it. The winning artists come back to Paint Louis with Hi-Pointe paying for their wall.
Phase 5, later: something of our own that grows from Paint Louis and does not compete with it.

The sneaker show comes after Paint Louis on purpose. The festival is where the artists and about 30,000 people already are, so it does the inviting.'),
    (2, 'Paint Louis: what is known', 'What it is: a free graffiti and hip-hop festival on the flood wall south of the Arch, at 1000 S. Wharf St. In 2026 it ran September 4 to 6 with more than 400 artists on about 2.5 miles of wall. The organizers estimate 30,000 people. It is an all-ages event.
2027 dates: not announced. It is normally Labor Day weekend, which in 2027 is September 3 to 5.
Who runs it: John Harrington is a co-founder. Bryan Walsh is the artist coordinator and the contact on the 2026 sponsor agreement.
Artist applications for 2026 closed May 31. Sponsor payments and logos were due July 1.
Tax-deductible gifts go through its nonprofit partner, the TechArtista Foundation.

2026 sponsor levels:
$1,000 Festival. Supports the festival.
$2,500 Crew. A sign on an artist crew''s lift.
$5,000 Wall. Our logo sprayed on the wall by stencil.
$7,500 Silver. Booth, flyers, social media.
$10,000 Gold. Second stage banner, booth, flyers, social media.
$20,000 Stage. Main stage banner, booth, five minutes on stage before the headliner.
Every level includes the shirt, the website, and an item in 250 artist gift bags. Silver, Gold and Stage include a "custom experience," which is where the sneaker idea fits.

Cannabis has been there before: in 2022 four Missouri cannabis brands (Conte, Elevate Holistics, Midwest Magic and Missouri''s Own Edibles) supported it through Cannvocate, which said the money paid for paint and for artists. The 2026 agreement lists no limit on cannabis sponsors. Ask, and get the answer in writing.'),
    (3, 'The sneaker show: how it could work', '1. Invite 12 to 20 local artists. Mix sneaker painters, muralists, graffiti writers and artists from Artists First in Maplewood.
2. Give every artist the same plain pair, the same deadline and the same fee. Paying everyone, not only the winner, is what makes artists talk about it.
3. Photograph each pair and film each artist painting for one minute. That is the marketing for the whole year.
4. Show the pairs in locked glass cases for five weeks. A card beside each pair has the artist, a short story and a code to vote.
5. Two results: the People''s Vote, and an award picked by three judges from outside the company.
6. Bidding runs online the whole time, so people who never walk in can bid. It closes at a party on the last night.
7. The money goes to the charity partner, which announces what it paid for by name.

This has been done with shoes: in San Diego, Vans donated about 100 pairs, 39 artists painted them, and the auction paid for free youth art programs. That is the example to show a shoe company.'),
    (4, 'The charity: not the usual', 'The test for the charity: a bidder should be able to say in one sentence exactly what their money bought.

Three to choose from:
A. A wall for every pair. Each winning bid pays that same artist to paint a public wall in St. Louis. The bidder keeps the shoes, the city gets a mural, and a plate on the wall names both. One night turns into 12 to 20 murals people see for years.
B. Cover an artist. The money pays for artists'' health coverage or a medical bill. St. Louis Volunteer Lawyers and Accountants for the Arts already runs a program called Every Artist Insured, so there is a partner who knows how.
C. Breathe easy. Spray painters breathe fumes for a living. The money buys respirators, filters and gloves, and a set of ladders and lifts any local artist can borrow for free.

A is the strongest for press and for repeating it. C is the easiest to finish in the first year.

Whichever it is, the nonprofit should run the auction and take the money directly. That keeps the sale clean and gives donors a tax receipt.'),
    (5, 'What the store and the site can do', 'From the Missouri rules already on this site. This is not legal advice; the questions at the end go to a lawyer.

Allowed:
Sponsoring an all-ages festival. No state rule on distance or audience.
A festival booth with branding, education and merchandise.
Donations, charity partnerships and working with artists and shoe companies.
Showing and selling things that are not marijuana in the store, kept apart from marijuana products and clearly marked as not regulated by the cannabis rules.
A contest judged on skill or votes. The cannabis rules say nothing about contests.

Not allowed:
Any marijuana at the festival or the booth: not sold, given away or stored.
Using marijuana anywhere on the store property, including the party and the parking lot.
Advertising that is attractive to children. The rule names animal shapes, fruit shapes and cartoon humans.
Marijuana that can be seen from the street. This matters if a case goes near a window.

Rules that shape the show:
Voting is free. If people pay for a chance to win something, Missouri treats it as a lottery. No purchase needed to vote, and any drawing for voters is free to enter.
Votes carry no names. The store may not keep a record that identifies an adult-use customer without written consent. Use a numbered ballot or a code. Email sign-up is separate and optional.
Who can come in: adults 21 and older, patients, and a minor with a parent or guardian who is a customer, patient or caregiver. Everyone else votes online or at the booth.
Staff at the booth wear their agent ID.
A marijuana prize could only be handed over in the store and recorded like a sale. Cash and paid walls are simpler and better prizes.
Raffles belong to the nonprofit. The Missouri constitution allows raffles by charitable and religious organizations.'),
    (6, 'Keeping the ideas and staying legal', 'Cartoon characters. Graffiti artists paint them, and the state rule bans cartoon humans in cannabis advertising. The rule is about advertising, and it does not say whether art on display counts. The way through: artists paint whatever they want. The full gallery lives on the nonprofit''s page, the voting page and the artists'' own accounts. Hi-Pointe''s own ads show the artists, the crowd, the cases and the pairs with no cartoon figures. Ask the state in writing before October.

Nike and other brands. Nike has sued sneaker customizers more than once, and the cases ended with payments and court orders. Painting a real Nike and auctioning it under a company name is the risk. Three ways through: a shoe company supplies the pairs and gives written permission; use plain shoes with no brand; or make the pairs as art objects that are not meant to be worn.

Who owns the art. The artist keeps the copyright. A one-page agreement gives Hi-Pointe the right to show and photograph the pair, says who insures it, and says where the money goes. Volunteer Lawyers and Accountants for the Arts helps artists with exactly this.

The auction. Missouri licenses people who are paid to run auctions for someone else, through the county collector. A paid auctioneer needs that license. Ask how it applies to an online auction run by the nonprofit.

Rules are moving. The state published proposed changes to its general facility rule on November 2, 2026. Advertising, section 5, is not on the list of sections being changed. Section 4, which covers what can be seen from outside, is on the list. Read the final version before the cases are ordered.'),
    (7, 'Questions for the lawyer and the state', '1. Does shoe art on display in the store, or photographed on our site, count as advertising under 19 CSR 100-1.100(5)?
2. Can the display cases sit in the lobby or waiting area, so more people can see them?
3. Can the closing party be on the property with no marijuana use, or is another venue simpler?
4. Who has to collect sales tax on the auction: the nonprofit, the artist or us?
5. Does an online auction run by the nonprofit need a licensed auctioneer?
6. Can the sponsorship and the donation be deducted? This one is for the accountant. Federal tax treats cannabis companies differently.
7. What insurance covers art that belongs to someone else while it is in our store?'),
    (8, 'Marketing without buying ads', 'The story has five parts, and each one is news on its own: a dispensary backs the 30th year of Paint Louis; local artists are named; the shoes go on display; the public votes; the money pays for something you can see.

Who carries it for us:
The artists. Every one posts their own pair and asks for votes.
Paint Louis. Sponsor posts, flyers, stage time and 250 gift bags.
The shoe shop and the shoe company.
The charity.
Local press. St. Louis Magazine and The St. Louis American both covered Paint Louis 2026. St. Louis Magazine and the Post-Dispatch have each written about a local sneaker painter. Then St. Louis Public Radio, KSDK and Fox 2.
Cannabis press: Greenway covered the 2022 sponsors.

What we make ourselves: a one-minute film of each artist, a page to vote on, a card in every gift bag, and a printed book of the pairs.'),
    (9, 'Local artists to start with', 'Sneaker painters:
Brock Seals. Muralist, designer and musician. Painted cleats worn in Super Bowl LIX, and a downtown mural at 410 N. Tucker.
Trent Colquitt, ColtreKicks. Paints Jordans and Nikes full time. Did a pair for Blues goalie Jordan Binnington.
Frank Anthony. From East St. Louis. Painted Jackie Robinson cleats for Major League Baseball.
Kickin Customs. Hand-painted shoes, St. Louis.

On the wall at Paint Louis in 2026:
Dormir (William Burton III). Deonne Moore. Brooklyn Kingsboro, who also has the Black Nerd clothing line. Cbabi Bayoc. John Harrington.

Closest to the store:
Benjamin Hanvy. "St. Louis City Unbound," on the wall at Southwest and McCausland.
Cori Teer and Adam Sherman. "History of Dogtown," 2165 Hampton.
Rob Armbrister. "On A Walk," 5353 Devonshire.
David Ruggeri. 2828 Brannon.

More local muralists from the city''s mural project:
Lu Ray and Wiegand, Neeka, Amy S. Miller, Carolyn Lewis, 18andCounting, Marley Billie D, Brandon Anschultz, Gregory Michael Carter, Brian Lathan, Zach Chasnoff, Simiya Sudduth, Noah Jodice, Lisa Marie Thalhammer, Killer Napkins, MwazaCarol and Miiyaya Adero, Edo Rosenblith, Michelle L, Fatou Kane, Gonz, Kiley Boyd, McCrae.

Others: Peat Wollaeger, who works in stencil, and Grace McCammond, who has painted in The Grove.

This is a first list from public sources. Nobody on it has been contacted. The organizers know who should be on it, so ask them for ten names.'),
    (10, 'After the first year', 'Sponsor artists, not only the festival. The top three from the sneaker show get their paint, their lift and a fee for Paint Louis 2028.
Change the object each year: sneakers, then skate decks, then something else that fits in the same cases.
A Hi-Pointe wall. One legal wall near the store that a different local artist paints every season.
Our own event, in spring, when Paint Louis is six months away. It should bring what Paint Louis does not have: the people who paint small things. Sneakers, jackets, skate decks, model trains, signs. Working outdoors, in front of people, for one day.
Talk to the Paint Louis organizers before announcing anything of our own. It works if they are part of it.')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Phase 1: Email Bryan Walsh at Paint Louis. Ask for a meeting, the 2027 dates and whether a dispensary can sponsor', '2027-01-08'),
    ('Phase 1: Ask Paint Louis what a "custom experience" for a sponsor can be', '2027-01-29'),
    ('Phase 1: Call Cannvocate and ask how the 2022 cannabis sponsorship went', '2027-01-22'),
    ('Phase 1: Visit Artists First in Maplewood and meet the director', '2027-01-29'),
    ('Phase 1: Visit Sanctioned Sneaker Collective and 39 Castles. Ask who paints shoes well in St. Louis', '2027-02-05'),
    ('Phase 1: Meet three artists in person: one sneaker painter, one graffiti writer, one muralist', '2027-02-12'),
    ('Phase 1: Choose the charity idea: a wall for every pair, cover an artist, or breathe easy', '2027-02-19'),
    ('Phase 1: Send the questions for the state to the Division of Cannabis Regulation in writing', '2027-02-19'),
    ('Phase 1: Take the rest of the questions to a lawyer and the accountant', '2027-02-26'),
    ('Phase 1: Set the budget and choose the Paint Louis sponsor level', '2027-02-26'),
    ('Phase 2: Send the San Diego example to three shoe companies and ask for plain pairs and written permission', '2027-03-19'),
    ('Phase 2: Choose the local artists Hi-Pointe will sponsor on the wall, before artist applications close', '2027-04-30')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Phase 2: Write the one-page artist agreement with Volunteer Lawyers and Accountants for the Arts', '2027-05-14'),
    ('Phase 2: Send the sponsor agreement, the payment and the logo to Paint Louis', '2027-06-18'),
    ('Phase 2: Make the gift bag card that invites artists to the sneaker show', '2027-07-30'),
    ('Phase 2: Plan the booth: tent, table, chairs, staff with agent IDs, no marijuana on site', '2027-08-13'),
    ('Phase 3: Confirm the artists and hand out the pairs', '2027-08-20'),
    ('Phase 3: Measure the store and order locking glass cases', '2027-08-20'),
    ('Phase 3: Get insurance in place for the pairs', '2027-09-10'),
    ('Phase 3: Film each artist for one minute', '2027-09-17'),
    ('Phase 3: Build the voting page. Free, one vote each, no names kept', '2027-09-17'),
    ('Phase 3: Choose three judges from outside the company', '2027-09-10'),
    ('Phase 3: Send the story to local press with photos', '2027-09-24'),
    ('Phase 4: Write down what worked, what it cost and how many people came in for it', '2027-11-19')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');

INSERT INTO project_tasks (project_id, text, due_on, owner_name, created_at)
  SELECT projects.id, seed.column1, seed.column2, '', projects.created_at FROM projects, (VALUES
    ('Phase 4: Sign the winning artists for Paint Louis 2028', '2027-12-10')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');

INSERT INTO project_milestones (project_id, title, on_date, created_at)
  SELECT projects.id, seed.column1, seed.column2, projects.created_at FROM projects, (VALUES
    ('Paint Louis meeting held', '2027-01-29'),
    ('Charity, budget and sponsor level decided', '2027-02-26'),
    ('Paint Louis artist applications close (May 31 in 2026)', '2027-05-31'),
    ('Paint Louis sponsor payment and logo due (July 1 in 2026)', '2027-07-01'),
    ('Paint Louis weekend, if it stays on Labor Day weekend', '2027-09-03'),
    ('Sneaker show opens in the store', '2027-10-01'),
    ('Auction closes and winners are named', '2027-11-06'),
    ('Decide on year two', '2027-12-10')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');

INSERT INTO project_ideas (project_id, text, status, created_by, created_at)
  SELECT projects.id, seed.column1, 'open', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('Left and right. Sell the two shoes of one pair separately. Two strangers each own half, and both names go on the card.'),
    ('The invitation is a shoelace. Every gift bag at Paint Louis gets one printed lace. The other one is waiting at the store with the show.'),
    ('Paint a giant sneaker on the Paint Louis wall and unveil the show in front of it.'),
    ('Pair a graffiti writer with an artist from Artists First. One shoe each, one finished pair.'),
    ('Give one artist the same pair of shoes the whole team wears on the floor. Staff wear the design during the show.'),
    ('Live painting in the store on Saturdays during the show, behind glass or on a small stage.'),
    ('A blank pair in the last case. People write what it should be, and one artist paints the best idea.'),
    ('Every artist designs a shoebox too. The box is the certificate that comes with the pair.'),
    ('A map of the artists’ murals around the city, so the show sends people out to see the work.'),
    ('Trade with the Hi-Pointe Theatre: a sneaker or graffiti documentary on its screen the week the show opens.'),
    ('Ask Blues, Cardinals or CITY SC players from St. Louis to have an artist paint their pair for the auction.'),
    ('Shoes that already have a story: a nurse’s, a bus driver’s, a line cook’s. The artist paints that person’s life on them.')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');

INSERT INTO project_ideas (project_id, text, status, created_by, created_at)
  SELECT projects.id, seed.column1, 'open', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('Let the crew that wins the vote choose which wall gets painted.'),
    ('A show inside a show: pairs painted by kids from Paint Littles, shown away from the store with Paint Louis or the charity.'),
    ('Print the pairs as a small book with no ads, sold for the charity.'),
    ('Hide one pair somewhere in St. Louis each week of the show with a clue. Whoever finds it brings it to the charity and keeps a print.'),
    ('A jar label or rolling tray by the winning artist. Packaging needs state approval and allows only limited color and no people, animals or fruit.'),
    ('Invite other dispensaries that are independent to sponsor one artist each at Paint Louis 2028.'),
    ('Skate decks in year two, with a local skate shop as the partner.'),
    ('Our own spring event for people who paint small things: sneakers, jackets, decks, signs and models.')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');

INSERT INTO project_partners (project_id, name, organization, role, contact, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, projects.created_at FROM projects, (VALUES
    ('Bryan Walsh', 'Paint Louis', 'Artist coordinator and sponsor contact', 'paintlouisforever@gmail.com, 314-479-5464'),
    ('Paint Louis sponsorship', 'Paint Louis', 'Sponsor questions', 'paintlouisinfo@gmail.com, paintlouis.com'),
    ('John Harrington', 'Paint Louis', 'Co-founder and muralist', 'Through Paint Louis'),
    ('TechArtista Foundation', 'Paint Louis', 'Nonprofit that takes tax-deductible gifts for Paint Louis', 'paintlouis.com/donate-techartista'),
    ('Douglas Hall', 'Cannvocate', 'President in 2022. Arranged the cannabis sponsors that year', 'Find a current contact'),
    ('Sheila Suderwalla', 'Artists First', 'Executive director. Art studio in Maplewood for artists of all abilities', '314-781-4440, info@artistsfirststl.org, 7190 Manchester'),
    ('Volunteer Lawyers and Accountants for the Arts', 'VLAA', 'Artist agreements. Runs Every Artist Insured', '314-863-6930, vlaa@vlaa.org'),
    ('Sanctioned Sneaker Collective', 'Sneaker store', 'Possible shoe partner and place to vote. 3700 Forest Park Ave', '314-669-4440, community@sanctionedsc.com'),
    ('Darryl Jones', '39 Castles', 'Owner. Sneaker shop with ties to local art', '1328 Washington Ave. Confirm the address'),
    ('Regional Arts Commission', 'RAC', 'Largest arts funder in St. Louis. Ran the 28-mural project', 'racstl.org'),
    ('Gina Grafos', 'Kranzberg Arts Foundation', 'Curator of The Walls Off Washington', 'Through the foundation'),
    ('Fifteen Windows Gallery', 'Gallery', 'Held a graffiti crew show during Paint Louis 2026', 'Find a contact')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');

INSERT INTO project_partners (project_id, name, organization, role, contact, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, projects.created_at FROM projects, (VALUES
    ('Division of Cannabis Regulation', 'State of Missouri', 'Written answers on display, advertising and events', 'health.mo.gov/safety/cannabis')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');

INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, '', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('paint-louis:sponsor', 'Paint Louis 2026 sponsor agreement', 'Every level, price and deadline', 'https://freight.cargo.site/m/B2740834583376323077728692799374/PaintLouis2026_Sponsorship.pdf'),
    ('paint-louis:about', 'About Paint Louis', 'History, dates and contacts', 'https://www.paintlouis.com/about'),
    ('paint-louis:stlmag', 'St. Louis Magazine on Paint Louis 2026', 'The organizers, the 30 years and the crowd', 'https://www.stlmag.com/culture/paint-louis-returns-for-a-weekend-of-hip-hop-and-graffiti-on-the-riverfront/'),
    ('paint-louis:american', 'The St. Louis American on the 2026 artists', 'Dormir, Deonne Moore, Brooklyn Kingsboro and Cbabi Bayoc', 'https://www.stlamerican.com/?p=341913'),
    ('paint-louis:cannabis-2022', 'Cannabis brands at Paint Louis in 2022', 'Greenway: who sponsored and what the money paid for', 'https://mogreenway.com/2022/08/31/cannabis-fuels-creativity-at-paint-louis/'),
    ('sneakers:san-diego', '96 pairs, 39 artists: the Vans auction in San Diego', 'The example to show a shoe company', 'https://www.artreachsandiego.org/charityartauction/vans-2022/'),
    ('sneakers:nike-surgeon', 'Nike and The Shoe Surgeon settle', 'What Nike objected to and what was allowed', 'https://www.proskauer.com/newsletters/three-point-shot-august-2025'),
    ('artists:mural-project', 'St. Louis Mural Project', '28 murals by local artists, with locations', 'https://stlouisarts.org/stlmp/'),
    ('artists:brock-seals', 'Brock Seals paints Super Bowl cleats', 'Post-Dispatch', 'https://www.stltoday.com/life-entertainment/local/article_db24b234-e7d1-11ef-b97e-4fe2dca3abe4.html'),
    ('artists:coltrekicks', 'Trent Colquitt of ColtreKicks', 'St. Louis Magazine', 'https://www.stlmag.com/design/style/trent-colquitt-coltrekicks-st-louis/'),
    ('artists:frank-anthony', 'Frank Anthony paints cleats for Major League Baseball', 'The St. Louis American', 'https://www.stlamerican.com/entertainment/batter-up/'),
    ('charity:artists-insured', 'Every Artist Insured', 'Health coverage help for St. Louis artists', 'https://vlaa.org/get-help/every-artist-insured/')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');

INSERT INTO project_materials (project_id, item_key, title, detail, path, note, added_by, created_at)
  SELECT projects.id, seed.column1, seed.column2, seed.column3, seed.column4, '', (SELECT display_name FROM accounts WHERE id = projects.owner_id), projects.created_at FROM projects, (VALUES
    ('rules:proposed', 'Proposed changes to the facility rule, November 2, 2026', 'Missouri Register, volume 51, number 21', 'https://www.sos.mo.gov/CMSImages/AdRules/moreg/2026/v51n21Nov2/v51n21.pdf'),
    ('rules:events', 'Missouri regulations on this site', 'Events, advertising, promotions and community involvement', '/missouri-regulations')) AS seed WHERE projects.id = (SELECT projects.id FROM projects JOIN accounts ON accounts.id = projects.owner_id WHERE accounts.username = 'tim kosuge' AND projects.title = 'Paint Louis and the artist sneaker show');
