UPDATE facts
SET basis = 'U.S. Census Bureau, American Community Survey, 2020 to 2024 five-year estimates'
WHERE category = 'Local demographics' AND basis = '2020 to 2024 five-year estimate';

UPDATE facts
SET basis = replace(basis, 'Estimate. Range', 'Estimate from Missouri''s 2023 to 2024 past-month use rates in the National Survey on Drug Use and Health. Range')
WHERE category = 'Local demographics' AND basis LIKE 'Estimate. Range%';

UPDATE facts
SET basis = 'Missouri Division of Cannabis Regulation, Verified Dispensary Map, updated December 10, 2026'
WHERE slug IN ('missouri-market-data-licenses-statewide', 'missouri-market-data-licenses-stl');

UPDATE facts
SET basis = 'Licenses from the Missouri Division of Cannabis Regulation, Verified Dispensary Map, updated December 10, 2026. Ownership is confirmed for 76 of 89 licenses'
WHERE slug = 'missouri-market-data-licenses-stl-local';
