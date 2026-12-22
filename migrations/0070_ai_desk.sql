ALTER TABLE ai_chats ADD COLUMN desk TEXT NOT NULL DEFAULT '' CHECK (desk IN ('', 'mine', 'project'));

ALTER TABLE ai_chats ADD COLUMN project_id INTEGER REFERENCES projects (id) ON DELETE SET NULL;

ALTER TABLE ai_messages ADD COLUMN suggestions TEXT NOT NULL DEFAULT '';
