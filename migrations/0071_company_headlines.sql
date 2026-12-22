UPDATE company_items SET headline = CASE WHEN id IN (5, 27, 30, 37, 44, 54) THEN 1 ELSE 0 END WHERE id <= 88;
