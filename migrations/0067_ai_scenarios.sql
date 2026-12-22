ALTER TABLE ai_chats ADD COLUMN kind TEXT NOT NULL DEFAULT 'chat' CHECK (kind IN ('chat', 'scenario'));

ALTER TABLE ai_chats ADD COLUMN scenario TEXT NOT NULL DEFAULT '';

ALTER TABLE ai_chats ADD COLUMN ended_at INTEGER;
