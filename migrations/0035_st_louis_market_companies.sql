CREATE TABLE stl_market (
  captured_on TEXT PRIMARY KEY,
  listings INTEGER NOT NULL,
  brands INTEGER NOT NULL,
  common_brands INTEGER NOT NULL,
  common_brand_dispensaries INTEGER NOT NULL,
  rating_low REAL NOT NULL,
  rating_high REAL NOT NULL
) STRICT;

CREATE TABLE stl_dispensaries (
  position INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  store_name TEXT NOT NULL,
  ownership_group TEXT,
  store_id INTEGER REFERENCES stores (id),
  promotion_percent INTEGER NOT NULL CHECK (promotion_percent BETWEEN 0 AND 100),
  discount_low_percent INTEGER,
  discount_high_percent INTEGER,
  flower_strains INTEGER NOT NULL,
  listings INTEGER NOT NULL,
  CHECK ((discount_low_percent IS NULL) = (discount_high_percent IS NULL))
) STRICT;

CREATE TABLE stl_categories (
  category TEXT PRIMARY KEY,
  category_order INTEGER NOT NULL,
  percent INTEGER NOT NULL,
  listings INTEGER
) STRICT;

CREATE TABLE stl_common_brands (
  position INTEGER PRIMARY KEY,
  brand TEXT NOT NULL UNIQUE
) STRICT;

CREATE TABLE stl_flower_prices (
  position INTEGER PRIMARY KEY,
  weight TEXT NOT NULL,
  cents INTEGER NOT NULL,
  product TEXT NOT NULL,
  sold_at TEXT NOT NULL,
  standing TEXT NOT NULL CHECK (standing IN ('lowest', 'between', 'highest'))
) STRICT;

CREATE TABLE stl_review_counts (
  position INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  reviews INTEGER NOT NULL,
  rounded INTEGER NOT NULL CHECK (rounded IN (0, 1))
) STRICT;

CREATE TABLE company_directory (
  state_map_updated_on TEXT PRIMARY KEY
) STRICT;

CREATE TABLE companies (
  id INTEGER PRIMARY KEY,
  company TEXT NOT NULL UNIQUE,
  trades_as TEXT NOT NULL,
  ownership_group TEXT NOT NULL,
  home_base TEXT NOT NULL,
  brands TEXT NOT NULL,
  cultivation TEXT NOT NULL,
  cultivation_location TEXT NOT NULL,
  basis TEXT NOT NULL
) STRICT;

CREATE TABLE area_dispensaries (
  id INTEGER PRIMARY KEY,
  license TEXT NOT NULL UNIQUE,
  name_on_state_record TEXT NOT NULL,
  trades_as TEXT NOT NULL,
  ownership_group TEXT NOT NULL,
  operator TEXT NOT NULL,
  grows_own_flower TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  county TEXT NOT NULL,
  latitude REAL,
  longitude REAL,
  phone TEXT NOT NULL
) STRICT;

CREATE TABLE cultivation_licenses (
  id INTEGER PRIMARY KEY,
  original_licensee TEXT NOT NULL,
  address TEXT NOT NULL,
  operator_today TEXT NOT NULL,
  brand_grown TEXT NOT NULL
) STRICT;

CREATE TABLE area_brands (
  id INTEGER PRIMARY KEY,
  brand TEXT NOT NULL,
  maker TEXT NOT NULL,
  ownership_group TEXT NOT NULL,
  maker_grows_in_missouri TEXT NOT NULL
) STRICT;
