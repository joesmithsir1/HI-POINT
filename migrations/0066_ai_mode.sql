CREATE TABLE ai_settings (
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('openai', 'xai', 'anthropic', 'google', 'meta')),
  model TEXT NOT NULL DEFAULT '',
  key_cipher TEXT NOT NULL,
  key_iv TEXT NOT NULL,
  key_end TEXT NOT NULL,
  web_search INTEGER NOT NULL DEFAULT 1 CHECK (web_search IN (0, 1)),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  updated_at INTEGER NOT NULL
) STRICT;

CREATE TABLE ai_chats (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX ai_chats_account ON ai_chats (account_id, updated_at);

CREATE TABLE ai_messages (
  id INTEGER PRIMARY KEY,
  chat_id INTEGER NOT NULL REFERENCES ai_chats(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('person', 'assistant')),
  text TEXT NOT NULL,
  sources TEXT NOT NULL DEFAULT '[]',
  data_used TEXT NOT NULL DEFAULT '[]',
  provider TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX ai_messages_chat ON ai_messages (chat_id, id);
