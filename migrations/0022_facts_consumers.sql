UPDATE facts
SET label = replace(label, 'cannabis users', 'cannabis consumers')
WHERE slug IN ('local-demographics-hi-pointe-users', 'local-demographics-seven-users');
