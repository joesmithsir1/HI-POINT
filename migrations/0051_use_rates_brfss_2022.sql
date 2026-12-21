INSERT INTO use_rate_source (id, name, survey_year, published_on, covers, url) VALUES
  (1, 'Centers for Disease Control and Prevention, Routes of Marijuana Use, Behavioral Risk Factor Surveillance System', 2022, '2025-04-10',
   '138,625 adults in 22 states and two territories. Missouri is not one of them.', 'https://www.cdc.gov/mmwr/volumes/74/wr/mm7412a1.htm');

INSERT INTO use_rates (position, kind, label, current_use, daily_use, smoke, eat, vape, dab) VALUES
  (1, 'all', 'All adults', 15.3, 7.9, 79.4, 41.6, 30.3, 14.6),
  (2, 'age', '18 to 24', 25.9, 13.4, 86.1, 36.5, 44.7, 28.4),
  (3, 'age', '25 to 34', 24.2, 13.0, 81.7, 42.2, 36.6, 16.8),
  (4, 'age', '35 to 44', 19.2, 10.6, 77.0, 48.3, 30.9, 13.4),
  (5, 'age', '45 to 54', 12.9, 6.6, 76.0, 46.4, 23.4, 11.2),
  (6, 'age', '55 to 64', 11.3, 5.5, 79.8, 34.6, 16.4, 4.6),
  (7, 'age', '65 and older', 6.2, 2.6, 69.0, 39.1, 11.9, 1.6),
  (8, 'sex', 'Women', 12.8, 6.4, 74.2, 46.4, 29.3, 10.9),
  (9, 'sex', 'Men', 18.0, 9.5, 83.3, 38.0, 31.1, 17.4),
  (10, 'education', 'Less than high school', 17.4, 12.1, 92.1, 28.3, 28.8, 23.0),
  (11, 'education', 'High school diploma or GED', 17.2, 10.1, 86.0, 33.9, 32.2, 20.2),
  (12, 'education', 'Some college', 16.9, 8.5, 80.8, 40.9, 31.6, 12.5),
  (13, 'education', 'College degree', 11.5, 4.1, 62.7, 59.0, 26.8, 6.5),
  (14, 'race', 'American Indian or Alaska Native', 20.7, 14.0, 87.2, 34.8, 36.8, 29.3),
  (15, 'race', 'Asian', 5.9, 1.7, 72.9, 31.5, 39.0, 15.9),
  (16, 'race', 'Black or African American', 19.0, 10.4, 89.6, 30.9, 19.8, 8.0),
  (17, 'race', 'Native Hawaiian or Pacific Islander', 17.1, 6.5, 78.5, 34.6, 51.7, 42.9),
  (18, 'race', 'White', 15.0, 7.6, 76.5, 44.7, 31.2, 14.6),
  (19, 'race', 'Hispanic or Latino', 13.4, 7.1, 84.5, 39.4, 33.2, 18.9),
  (20, 'race', 'More than one race', 24.7, 14.0, 79.5, 40.2, 34.6, 16.2);
