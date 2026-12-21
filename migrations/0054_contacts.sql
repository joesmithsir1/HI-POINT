CREATE TABLE contacts (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  organization TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  other TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  kinds TEXT NOT NULL DEFAULT '',
  copied_from TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX contacts_owner ON contacts (owner_id);

CREATE TABLE contact_ideas (
  contact_id INTEGER NOT NULL REFERENCES contacts (id) ON DELETE CASCADE,
  idea_id INTEGER NOT NULL REFERENCES idea_cards (id) ON DELETE CASCADE,
  PRIMARY KEY (contact_id, idea_id)
) STRICT;
