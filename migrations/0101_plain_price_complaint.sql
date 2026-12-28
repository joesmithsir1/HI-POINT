UPDATE review_points SET detail = 'Reviewers call Hi-Pointe the most expensive store in town, by $80 to $160 an ounce.'
WHERE detail = 'Reviewers call it the most expensive store in town and name a gap of $80 to $160 per ounce against nearby stores.';
UPDATE products SET form = 'Single pre-rolls', is_single = 1, form_weight = REPLACE(form_weight, 'Multi-pack', 'Single pre-roll')
WHERE category = 'Pre-Rolls' AND form = 'Multi-packs' AND COALESCE(pack_count, 0) < 2 AND CAST(weight_or_size AS REAL) <= 2;
UPDATE answers_version SET number = number + 1;
