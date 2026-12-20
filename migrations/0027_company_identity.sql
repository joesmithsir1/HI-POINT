UPDATE company_chapters SET position = position + 1;

INSERT INTO company_chapters (slug, position, title, point, kind, as_of) VALUES
  ('identity', 1, 'Who Hi-Pointe is', 'An independent, locally operated dispensary in the Hi-Pointe neighborhood of St. Louis. It is St. Louis-area owned, and it grows, makes and sells its own.', 'facts', '2026-12-20');

UPDATE company_items SET chapter_id = (SELECT id FROM company_chapters WHERE slug = 'identity'), position = 2 WHERE id = 6;

UPDATE company_items SET headline = 0 WHERE id IN (2, 3, 5);

INSERT INTO company_items (chapter_id, position, label, value, detail, source, happened_on, headline, rows_title) VALUES
  ((SELECT id FROM company_chapters WHERE slug = 'identity'), 1, 'Independent', 'Independent and locally operated', 'The store says it opened here to be a shop that feels like part of the block.', 'Hi-Pointe Cannabis website, About page, read December 20, 2026', '', 1, ''),
  ((SELECT id FROM company_chapters WHERE slug = 'identity'), 3, 'Made here', 'Grows, makes and sells its own', 'Lush Gardens flower, Lush Labs solventless rosin and 1st Smoke pre-rolls and cartridges come from the same company that sells them.', 'Hi-Pointe Cannabis website, About page, read December 20, 2026', '', 1, ''),
  ((SELECT id FROM company_chapters WHERE slug = 'identity'), 4, 'Neighborhood', 'Hi-Pointe, at the southwest corner of Forest Park', 'The neighborhood is named for being one of the highest points in the City of St. Louis. Dogtown is just to the south.', 'Hi-Pointe Cannabis website, About page, read December 20, 2026', '', 1, ''),
  ((SELECT id FROM company_chapters WHERE slug = 'identity'), 5, 'Known for', 'Deli-style flower, craft solventless and a counter that teaches first', 'Flower is weighed to order, so customers can see and smell it before they buy.', 'Hi-Pointe Cannabis website, About page, read December 20, 2026', '', 0, ''),
  ((SELECT id FROM company_chapters WHERE slug = 'identity'), 6, 'The name', 'Hi-Pointe Cannabis, spelled with an e, after the neighborhood', 'Formerly Blue Sage Cannabis Deli: the same address, the same phone number and the same deli counter.', 'Hi-Pointe Cannabis website, About page, read December 20, 2026', '', 0, ''),
  ((SELECT id FROM company_chapters WHERE slug = 'identity'), 7, 'What it says it cares about', 'Quality that can be traced, teaching before selling, sustainable farming and being a good neighbor', 'Being a good neighbor means local artists, musicians, events and the businesses around the store.', 'Hi-Pointe Cannabis website, About page, read December 20, 2026', '', 0, '');
