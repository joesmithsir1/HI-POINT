ALTER TABLE accounts ADD COLUMN manages_accounts INTEGER NOT NULL DEFAULT 0 CHECK (manages_accounts IN (0, 1));
UPDATE accounts SET manages_accounts = 1 WHERE username = 'tim kosuge';

ALTER TABLE area_events ADD COLUMN cannabis INTEGER NOT NULL DEFAULT 0 CHECK (cannabis IN (0, 1));
