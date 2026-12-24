# Open work

Everything asked for that is not finished, in the order it will be built. Each numbered heading is one patch. An item is removed from this file by the patch that finishes it.

Last updated December 23, 2026, after patch 81.

## Waiting on Tim. More ready-made projects

- [ ] One or two more real projects, when Tim names them.

## Later. Regulations: rule tables

- [ ] Rule tables, only if a clean source is found.

## Waiting on data that does not exist yet

- [ ] Drive-through for 60 dispensaries and delivery for 70: their websites do not say. A phone call to each, or someone who knows, fills it in on the companies page.
- [ ] Cannabis events after January 2027: no dates are published yet for the April 20 festivals, the July 10 events or the awards. They are listed with their last dates.
- [ ] The owners of Kind Goods: no public page names them.
- [ ] What customers say in reviews is refreshed when the reviews are read again. The figures in the site end on November 8, 2026.
- [ ] Missouri monthly sales: the state publishes them only in a dashboard that needs a viewer token, not as a file the site can read. Market figures are updated by a patch when new reports are out.

## Next, on the live site

- [ ] Connect the `hi-pointe` Worker to GitHub in Cloudflare, so a change to `main` is checked and published without the laptop. The settings are in `README.md`.
- [ ] Read the rows used on the first full day with all eight menus, in Cloudflare under the database's Metrics. Worked out here: about 730,000 of 5,000,000 rows read for the menus, and about 86,000 of 100,000 written on the first day a menu is loaded, 63,000 after.
- [ ] Run `npm run live -- measure` after patch 68. After patch 67 one address was over the limit every time, sign-in (11 to 13 ms), and the rule text was over twice in three tries (8 to 13 ms). Sign-in now makes two trips to the database in place of eight, and the database builds the rule text itself. Both need a new reading.
- [ ] Measure an AI question on Cloudflare against the 10 ms limit, with the largest parts of the site data and a large project; time waiting on the provider does not count.
- [ ] Measure each daily league read on Cloudflare against the 10 ms limit. The soccer schedule read grows when the 2027 to 2028 schedule is published.

## Later. Customer groups, measured

- [ ] Replace the estimates on the customer groups page with Hi-Pointe's own records when they are available: zip code, age and purchases, no names.

## Checks only Tim can do

- [ ] The map on an iPhone: the store marks and dots keep their size when the closer view is chosen.

- [ ] Open one Word, one PowerPoint and one Excel export in real Office.
- [ ] Look at the site icon in a browser tab.

## Decisions waiting on Tim

- [ ] The crossword on the opening screen: same bolder HIPOINTE letters as the Hi-Pointe page, or leave it.
- [ ] A neighborhood association for Hi-Pointe: none is on the city's neighborhood page or its registry of neighborhood organizations, which opened August 3, 2026. Dogtown United, already listed, says it is not a neighborhood association. Ask Jordan which one the store deals with.
- [ ] Crossword rule "no repeating letters" is built as: no word uses the same letter twice. The other reading is no letter used twice anywhere on a line. Say which.
- [ ] The crossword wall needs a signed-in browser. A screen in the store would sign out when its session ends. For a public screen or customer play, decide whether the wall gets its own address that needs no sign-in.
- [ ] Email from the site: not planned. Tim said "eventually".
- [ ] What counts as on promotion. The menu data marks 97 Hi-Pointe products as on promotion on December 19, 2026, and 295 have a sale price below list. The site counts the 97. Which is right is being checked where the data comes from.
- Phone-location traffic data for a single intersection by hour is sold under license, not published free. Buy it or stay with the public counts.

## Decided

- People are added, given a new password or removed in Settings, by an account that manages people. Tim's account does. Each change asks for the manager's own password, and a new password is shown once. An account that manages people cannot be removed there.
- Price history is a view on the Competitors page, and each menu row links to it. It starts from the first day the daily menus were loaded; nothing earlier was kept. It compares other stores only on the same brand, category, form and weight, and keeps list and promotional prices apart.
- The customer count is a form at `/count`: how long the person has used cannabis, first visit or not, what they bought first, and how they heard of the store. It keeps only a number of people for each set of answers on each day, with nothing that identifies anyone. An account limited to the count sees that form and nothing else on the site.
- The state's dispensary license list and its rules page are read every day from 4 AM Central. A new, moved, renamed or closed license updates the companies page and the map on its own and is listed for 90 days. A list that is cut short, or that changes more than 60 licenses at once, is refused and the last good one stays.
- When the state puts newer rules in effect, the regulations page says so at once. The rule text and the entries built from it still change by a patch, because each entry is written from reading the rules.
- Cannabis events have their own list on the St. Louis events page and share the 12-month calendar.
- The arrows logo sits faintly behind the desk and does not scroll. Pieces cover it. The desk has the neon sign at the top, which opens the main site.
- The workspace saves each change as it is made. The top of the desk says when the last change was saved, or that it was not.
- The workspace is a desk. The tools sit at the left and right edges; each opens a drawer over the desk and folds back. Pieces are placed freely, like paper: dragged anywhere, overlapped, brought to the front, sized, and left where they are put. Each person has their own desk, and any project can be laid out on the desk in its place. A project's desk is shared by the people on it. Taking a piece off the desk does not remove what it shows; removing the thing itself takes its piece off every desk. On a phone the tools are two rows at the bottom and the pieces are one column that can be reordered.

- Sections that are mostly figures or reading now open with a picture of the main point: the regulations page with the entries in each area of the business, the events page with the next 12 months, and statewide sales with sales by year. The organization and government office pages stay as lists, because they are directories to look a name up in.
- The three-part list-price comparison and the zip code map can each be copied or downloaded as a picture. The map picture carries its key: the shading steps, the stores and the map marks.
- A picture from your workspace can be put on an idea card. Everyone who signs in then sees it on the card; anyone can take it off, and deleting the picture takes it off the card.
- A pin or grabbed item from a Missouri market data section opens that section.

- Traffic by hour comes from the Federal Highway Administration's continuous counter on I-64 0.6 miles west of McKnight Road (stations 006002 eastbound and 006004 westbound), 3.7 miles west of the store: 314 days of 2025, January 11 to December 30, holidays included. The traffic page shows the busiest morning and afternoon hour each way, an hour-by-hour chart for weekdays or any one day, and vehicles a day by day of the week. The Highway 40 and Skinker project's hours section carries the same figures, in copies nobody has changed too.

- The workspace offers ready-made projects. Each person adds a copy to their own workspace with one press, once; it then opens like any project they started and can be shared the same way. The first is the Highway 40 and Skinker traffic jam: the idea, the 2025 daily vehicle counts at the interchange, and a note that counts by hour are not yet on the site, with the highway count and Hi-Pointe's location, hours, parking and ordering as its material. Tasks, timeline and budget start empty.
- The sign-in page shows the arch logo in an oval on the brick. It turns over to an oval neon sign that flickers on and lights the bricks: the framed HI-POINTE CANNABIS logo above the username and password. There is no heading and no crossword.
- On a phone the whole neon oval fits the screen, the glow stays close to the tubes, and there is no light mode button. The laptop sign-in is unchanged.
- The phone version works like an app. Four tabs: Home, Hi-Pointe, Competitors, Workspace. Home is one screen: today at the top, every reference page below as buttons, Settings on the name. Every page opens as a short menu, each entry opens its own screen, and Back goes up one. Table rows fold to one line and open with a tap. The screens are in the address after ?go=, so the phone's own Back button works.
- There is no facts panel. The figures it cycled through are on their own pages, and the AI still reads them.
- On a phone the four main tabs end with the 3D heart and the 3D sign, one swipe below the buttons. Every screen opened from them ends with the heart, or the sign on the Hi-Pointe ones. On a laptop the two stand side by side at the end of each page without a margin.
- The site can be added to a phone's home screen, where it opens without the browser's bars.
- The hi panel on the Hi-Pointe page shows six facts that are not in the sentence beside them: house brands, hours, deli counter, dispensaries carrying Lush Labs, Google rating, and grows its own flower.
- Grab is in the left panel above Settings. On a phone it is a button in the top bar. It never covers a page.

- The crossword game writes boards on its own. The free writer joins a written setup, which crosses H I P O, to a written ending, which crosses I N T E, in eight kinds plus rhyming, and does not repeat any of the last 400. With AI mode on, it writes new ones on any theme; every board is checked by the same rules as one written by hand before it is shown. The endless wall writes a new board every 15 seconds.
- The crossword on the Hi-Pointe page opens a game. Each of the eight lines must cross HIPOINTE on its own letter; when a line has that letter more than once, the player picks which one. A game has a name, an optional theme, and rules: most letters on a line, fewest and most words on a line, no word used twice, no word uses a letter twice, and a poem or song hook (lines rhyme in pairs, every other line, or all on one sound). Profanity and sexual words are blocked in every game, in lines and names, checked on the server; cannabis words such as weed, pot and toke are allowed. Rhymes are checked against the Carnegie Mellon pronouncing dictionary. Boards are kept per game; a game can be closed and reopened. The wall shows a game's boards full screen, a new one every 15 seconds, newest first. The first game holds the board from the opening screen.

- Each St. Louis-area dispensary shows its hours, whether it is open now (Central time), drive-through, delivery and online ordering, as of December 21, 2026. Of 88 dispensaries, hours are known for 76, drive-through for 28 and delivery for 18, as of December 23, 2026. The rest publish nothing about it, so it stays Not stated until someone who knows fills it in. Hours not posted by the store itself say "Hours not confirmed by the store". Anyone signed in can change a store's hours and services; the old values are kept with who and when. A chart shows every dispensary within 2.5 miles of Hi-Pointe, by day, from 6 AM to 3 AM.
- Companies show owners and leaders (for the St. Louis-area owned and Missouri owned companies), partnerships and causes, and events. No source is named for any of this or for store hours, as for all competitor data.
- St. Louis Public Radio is added to the organizations. The Riverfront Times is left out: its newsroom was laid off after a 2024 sale and print has stopped. Greater St. Louis NORML is left out: NORML lists no St. Louis chapter.

- A saved scenario is private to the person who saved it and lives in the Scenarios section of the workspace. Its sheet is worked out again each time it is opened, so it follows the current rules and filing. Its three lists (best practice, what to document, questions to answer first) start empty. The Word file holds the scenario, the three lists and the whole sheet.
- Scenario mode is in the regulations tab, built from the site's own rules with no AI. Each of the 222 rule rows is filed under one or more of 24 things that can be present; the first filing was made by reading every row, and anyone signed in can change it, with who and when shown. Choosing a kind of situation ticks its usual factors. The sheet lists the rules filed under what is ticked, the deadlines, the open questions, and up to 15 paragraphs of rule text that use the words of the description, the rarest words first.
- Search covers what each person can see in the workspace: projects and events they are on (with every task, idea, section, milestone, partner, shopping item and cost in them), pinned items and links, lists, contacts, idea cards, pictures, to-dos, reminders, schedule and the whole journal. It matches any part of a word, with or without capital letters, and shows up to 25 matches of each kind. A match in a project opens the project; any other match opens its drawer at the edge of the desk.
- Pictures put on a project's desk go into its finished Word file under Pictures, and onto one slide each in the PowerPoint file.
- A task has one of four statuses: Not started, In progress, Waiting, Done. Ticking a task done and choosing Done are the same thing.
- A project's timeline is drawn from its milestones, its tasks that have a due date, and the event day. Undated tasks are not on it.
- A project's budget counts its costs and its shopping list together. A shopping item with no price is not counted, and the budget says how many are left out.
- Open tasks with a due date and open milestones show on the Home calendar and in the upcoming alerts for everyone on the project. A late one stays in the alerts until it is done. Archived projects are left out.
- A saved link is a pinned item that opens the address in a new tab. It goes into a project or onto a desk like any other pinned item. Only https addresses are kept.
- A shopping list belongs to a project. It shows on the project page under Plan and as a desk piece, and it travels with a copy of the project. The store buttons open a search on Amazon or Google Shopping; the site does not read prices from stores.
- Pictures are private to the person who added them. A picture put on a project's desk is seen by the people on that project. Each is saved as a JPEG of at most 1,600 pixels on its long side and 300 KB, 100 per person, which is about 30 MB per person at the limit, inside the free database storage. Pictures do not travel with a whole-workspace copy. A format the browser cannot open, such as HEIC on Windows, is refused with a message.
- Grab works with the mouse or a tap. From the keyboard, the Pin buttons do the same job.
- Contacts are private to each person. One contact, or all of them with a whole-workspace copy when ticked, can be sent as a copy. Links to idea cards do not travel with a copy.
- The teams' own logos are not used. Each team has a plain symbol for its sport. Home games are magenta and filled; away games are cerulean and open.
- Team games show on the calendar and in St. Louis events. They do not raise the upcoming-event alerts.
- Consumers by product use the age of the adults in each zip code and nothing else. The survey publishes shares by sex, education, and race and ethnicity, but not for age and those together, and not by income. The shares are from 22 states, Missouri not among them.
- Pictures come first on every page: bars, maps and cards, with the table behind them.
- The jar photo is not used. The words on it are wrong.
- The opening screen plays once per sign-in. HIPOINT is written down the middle of the crossword first. Then every letter of the lines is written in reading order at the pace of someone saying it, with a breath between words. It waits one second after the dots of "in st louis..." and one second after the dots of "a contest...", then writes "but we win", E of HIPOINTE included.
- The live site is on its own Cloudflare account, separate from Tim's other sites. The live database and the laptop's database are separate.
- The St. Louis market view shows the range of discounts only, never a middle value.
- The St. Louis market view uses the same day as the six-store pages.
- Article XIV of the Missouri Constitution is shown in full, both sections, as published by the Revisor of Missouri. Every Art. XIV citation opens its paragraph.
- AI mode: each person saves their own provider key in Settings. The key is stored encrypted, tied to that person's account, and only its last four characters are ever shown. Every call goes through the server.
- AI mode supports OpenAI, xAI, Anthropic, Google and Meta. Meta's hosted service is the Meta Model API; Meta retired its Llama API in July 2026.
- AI chat is a button, not a tab: Ask AI, beside the name on a laptop and in the top bar on a phone. AI mode is off until a key is saved and On is pressed in Settings. While it is off, that button, the AI tool on the desk and every other AI option are not shown. Chats are private to each person.
- Each question makes two requests to the provider: one picks which site data it needs, up to eight parts, and one answers with that data and, when on, web search. Answers list the site data used and the web sources. At most 200,000 characters of site data go with one question.
- The AI can read every part of the site and everything the person asking can see in the workspace: the inside of every project they are on, their desk, journal, lists, contacts, saved scenarios and idea cards. It reads the names and notes of pictures, not the pictures.
- AI is a tool at the edge of the desk. It works on whatever is on the desk: the whole project, or the person's own desk, goes with every question. The same help is in AI chat.
- The AI suggests and the person adds. Suggestions can be tasks, changes to tasks, ideas, notes, written sections, timeline dates, costs, shopping items, people, desk pieces, to-dos, reminders, events, journal entries, contacts, list entries, idea cards and whole new projects. Nothing goes in until Add is pressed, each goes in once, and the AI cannot remove anything.
- Scenario mode with AI: Analyze with AI sends exactly the rules, deadlines, questions and rule text on the scenario sheet, and nothing else, with no web search. The answer comes in six sections: Hard rules, Gray areas, Hi-Pointe best practice, Escalation triggers, Documentation checklist, Questions to answer first. Each point carries a tag for its source, shown as a link to that rule; a tag that was not sent is shown in magenta and listed under the answer.
- A scenario session keeps its instructions and sources on every follow-up, however long it runs. End session ends it for good: nothing more can be sent to it, and other chats never carry its instructions.
- No scenario library or scoring. Saved scenarios already live in the workspace.
- Team schedules, scores and standings are read from the National Hockey League, Major League Baseball and Major League Soccer each day from 4 AM Central, one league read per scheduled run. A failed read keeps the last good data and is tried again 25 minutes later. Before a season starts, the standings show last season's final table and the date the new season opens.
- All scheduled work shares the one scheduled trigger, every 30 minutes. News is read on the runs that have no daily read due.
