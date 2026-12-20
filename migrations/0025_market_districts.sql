CREATE TABLE districts (
  district INTEGER PRIMARY KEY,
  area TEXT NOT NULL,
  holds_hi_pointe INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE zip_districts (
  zip TEXT NOT NULL REFERENCES zip_areas (zip),
  district INTEGER NOT NULL REFERENCES districts (district),
  PRIMARY KEY (zip, district)
) STRICT;

CREATE TABLE district_years (
  district INTEGER NOT NULL REFERENCES districts (district),
  year INTEGER NOT NULL,
  sales REAL NOT NULL,
  dispensaries INTEGER NOT NULL,
  sales_per_dispensary REAL NOT NULL,
  concentration REAL NOT NULL,
  PRIMARY KEY (district, year)
) STRICT;

CREATE TABLE district_category_sales (
  district INTEGER NOT NULL REFERENCES districts (district),
  year INTEGER NOT NULL,
  category TEXT NOT NULL,
  category_order INTEGER NOT NULL,
  sales_millions REAL NOT NULL,
  share REAL NOT NULL,
  PRIMARY KEY (district, year, category)
) STRICT;

CREATE TABLE district_purchase_factors (
  district INTEGER NOT NULL REFERENCES districts (district),
  factor TEXT NOT NULL,
  share REAL NOT NULL,
  PRIMARY KEY (district, factor)
) STRICT;

CREATE TABLE purchase_factors (
  factor TEXT PRIMARY KEY,
  position INTEGER NOT NULL,
  share REAL NOT NULL,
  most_important REAL
) STRICT;

CREATE TABLE district_economy (
  district INTEGER PRIMARY KEY REFERENCES districts (district),
  direct_jobs INTEGER NOT NULL,
  supplier_jobs INTEGER NOT NULL,
  household_spending_jobs INTEGER NOT NULL,
  all_jobs INTEGER NOT NULL,
  tax_2023_millions REAL NOT NULL,
  tax_2024_millions REAL NOT NULL,
  tax_2025_millions REAL NOT NULL
) STRICT;

CREATE TABLE market_years (
  year INTEGER PRIMARY KEY,
  dispensaries INTEGER,
  dispensary_sales REAL,
  sales_per_dispensary REAL,
  cultivation_grams REAL NOT NULL,
  cultivation_licenses INTEGER NOT NULL,
  manufacturing_sales REAL NOT NULL,
  manufacturing_licenses INTEGER NOT NULL,
  delivery_sales REAL,
  delivery_licenses INTEGER
) STRICT;

CREATE TABLE market_months (
  month TEXT PRIMARY KEY,
  total_millions REAL NOT NULL,
  adult_use_millions REAL NOT NULL,
  medical_millions REAL NOT NULL,
  basis TEXT NOT NULL
) STRICT;

CREATE TABLE consumer_spending (
  category TEXT PRIMARY KEY,
  category_order INTEGER NOT NULL,
  all_consumers REAL NOT NULL,
  adult_use REAL,
  patients REAL
) STRICT;

CREATE TABLE dispensary_survey (
  position INTEGER PRIMARY KEY,
  question TEXT NOT NULL,
  answers TEXT NOT NULL
) STRICT;
