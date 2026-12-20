CREATE TABLE stores (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_hi_pointe INTEGER NOT NULL,
  address TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  miles_from_hi_pointe REAL NOT NULL,
  serves_medical INTEGER NOT NULL,
  has_pickup INTEGER NOT NULL,
  has_delivery INTEGER NOT NULL,
  google_rating REAL,
  google_review_count INTEGER,
  menu_captured_on TEXT
) STRICT;

CREATE TABLE promotions (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES stores (id),
  captured_on TEXT NOT NULL,
  category TEXT NOT NULL,
  category_order INTEGER NOT NULL,
  brand TEXT NOT NULL,
  product_name TEXT NOT NULL,
  form_weight TEXT NOT NULL,
  is_single INTEGER NOT NULL,
  list_cents INTEGER NOT NULL,
  promo_cents INTEGER NOT NULL,
  percent_off INTEGER NOT NULL,
  promo_out_the_door_adult_use_cents INTEGER NOT NULL,
  promo_out_the_door_medical_cents INTEGER NOT NULL
) STRICT;

CREATE INDEX promotions_store_id ON promotions (store_id);

CREATE TABLE calendar_items (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('event', 'reminder')),
  title TEXT NOT NULL,
  on_date TEXT NOT NULL,
  at_time TEXT,
  note TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  done_at INTEGER
) STRICT;

CREATE INDEX calendar_items_account_id ON calendar_items (account_id, on_date);

CREATE TABLE journal_entries (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  entry_date TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX journal_entries_account_id ON journal_entries (account_id, entry_date);
