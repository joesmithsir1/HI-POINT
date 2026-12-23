CREATE TABLE city_events (
  event_key TEXT PRIMARY KEY,
  job TEXT NOT NULL,
  name TEXT NOT NULL,
  place TEXT NOT NULL,
  cost TEXT NOT NULL,
  starts_on TEXT NOT NULL,
  ends_on TEXT NOT NULL,
  hours TEXT NOT NULL,
  repeats INTEGER NOT NULL,
  festival INTEGER NOT NULL,
  music INTEGER NOT NULL,
  food INTEGER NOT NULL,
  family INTEGER NOT NULL,
  near_store INTEGER NOT NULL,
  link TEXT NOT NULL,
  seen_on TEXT NOT NULL,
  CHECK (ends_on >= starts_on)
) STRICT, WITHOUT ROWID;

ALTER TABLE area_events ADD COLUMN match_words TEXT NOT NULL DEFAULT '';

UPDATE area_events SET match_words = CASE name
  WHEN 'Soulard Mardi Gras: Bud Light Grand Parade' THEN 'bud light grand parade'
  WHEN 'St. Patrick''s Day in Dogtown: parade and Irish festival' THEN 'patricks dogtown'
  WHEN 'St. Louis Earth Day Festival' THEN 'earth day festival -charles'
  WHEN 'Shakespeare in the Park' THEN 'shakespeare in park -streets'
  WHEN 'Shakespeare in the Streets: Dogtown' THEN 'shakespeare streets'
  WHEN 'PrideFest St. Louis' THEN 'pridefest -charles -east -belleville -black'
  WHEN 'MATI (Music at the Intersection)' THEN 'music at intersection'
  WHEN 'Paint Louis' THEN 'paint louis'
  WHEN 'Great Forest Park Balloon Race' THEN 'forest park balloon race'
  WHEN 'Saint Louis Art Fair' THEN 'st louis art fair'
  ELSE '' END
WHERE updated_by = '';

UPDATE area_events
SET held = 'Saturday, April 24, 2027, 10:00 AM to 5:00 PM', starts_on = '2027-04-24', ends_on = '2027-04-24',
  link = 'https://explorestlouis.com/event/st-louis-earth-day-festival/', source = 'Explore St. Louis, read December 23, 2026', as_of = '2026-12-23'
WHERE name = 'St. Louis Earth Day Festival' AND starts_on = '' AND updated_by = '';
