UPDATE idea_cards SET
  title = 'A smaller drink cooler',
  idea = 'Only the cannabis drinks that sell, with the space they leave given to flower or pre-rolls.',
  basis = 'Hi-Pointe lists 28 cannabis drinks, 5.6% of its products, as of December 19, 2026. Drinks were 0.6% of Missouri cannabis sales in November 2026.'
WHERE title = 'The drink cooler as a feature' AND basis LIKE 'Hi-Pointe lists 28 cannabis drinks%';
UPDATE idea_cards SET
  title = 'A better-selling pre-roll shelf',
  idea = 'Slow pre-rolls swapped for the brands every nearby store carries and Hi-Pointe does not. The number on the shelf stays about the same.',
  basis = 'Pre-rolls are 12% of the products Hi-Pointe lists, as of December 19, 2026, and were 14% of dispensary sales in District 1 in 2025. District 1 sales of pre-rolls rose 55% from 2023 to 2025.'
WHERE title = 'A longer single pre-roll shelf' AND basis LIKE 'Hi-Pointe lists 19 single 1 g pre-rolls%';
