ALTER TABLE project_panels ADD COLUMN x INTEGER NOT NULL DEFAULT 0;

ALTER TABLE project_panels ADD COLUMN y INTEGER NOT NULL DEFAULT 0;

ALTER TABLE project_panels ADD COLUMN w INTEGER NOT NULL DEFAULT 360;

ALTER TABLE project_panels ADD COLUMN h INTEGER NOT NULL DEFAULT 240;

ALTER TABLE project_panels ADD COLUMN z INTEGER NOT NULL DEFAULT 0;

UPDATE project_panels SET x = (col - 1) * 90 + 24, y = (row - 1) * 48 + 24, w = width * 90 - 12, h = height * 48 - 12, z = id;

CREATE TABLE desk_pieces (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'pin', 'contact', 'idea', 'picture', 'list', 'scenario', 'promotion', 'project', 'todos', 'schedule')),
  ref_key TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  w INTEGER NOT NULL,
  h INTEGER NOT NULL,
  z INTEGER NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX desk_pieces_owner ON desk_pieces (owner_id);
CREATE TRIGGER desk_pin_gone AFTER DELETE ON pins BEGIN DELETE FROM desk_pieces WHERE kind = 'pin' AND ref_key = CAST(OLD.id AS TEXT); END;
CREATE TRIGGER desk_contact_gone AFTER DELETE ON contacts BEGIN DELETE FROM desk_pieces WHERE kind = 'contact' AND ref_key = CAST(OLD.id AS TEXT); END;
CREATE TRIGGER desk_idea_gone AFTER DELETE ON idea_cards BEGIN DELETE FROM desk_pieces WHERE kind = 'idea' AND ref_key = CAST(OLD.id AS TEXT); END;
CREATE TRIGGER desk_picture_gone AFTER DELETE ON pictures BEGIN DELETE FROM desk_pieces WHERE kind = 'picture' AND ref_key = CAST(OLD.id AS TEXT); END;
CREATE TRIGGER desk_list_gone AFTER DELETE ON lists BEGIN DELETE FROM desk_pieces WHERE kind = 'list' AND ref_key = CAST(OLD.id AS TEXT); END;
CREATE TRIGGER desk_scenario_gone AFTER DELETE ON scenarios BEGIN DELETE FROM desk_pieces WHERE kind = 'scenario' AND ref_key = CAST(OLD.id AS TEXT); END;
CREATE TRIGGER desk_promotion_gone AFTER UPDATE OF removed_at ON house_promotions WHEN NEW.removed_at IS NOT NULL BEGIN DELETE FROM desk_pieces WHERE kind = 'promotion' AND ref_key = CAST(OLD.id AS TEXT); END;
CREATE TRIGGER desk_project_left AFTER DELETE ON project_members BEGIN DELETE FROM desk_pieces WHERE kind = 'project' AND owner_id = OLD.account_id AND ref_key = CAST(OLD.project_id AS TEXT); END;
