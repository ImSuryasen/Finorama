CREATE TABLE IF NOT EXISTS transactions (
 id TEXT PRIMARY KEY, date TEXT NOT NULL, merchant TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'Needs review',
 amount_cents INTEGER NOT NULL CHECK(amount_cents > 0), type TEXT NOT NULL CHECK(type IN ('expense','income')),
 account TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '[]', receipt INTEGER NOT NULL DEFAULT 0,
 source TEXT NOT NULL DEFAULT 'manual', fingerprint TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date DESC);
CREATE TABLE IF NOT EXISTS tags(name TEXT PRIMARY KEY, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rules(id TEXT PRIMARY KEY, when_text TEXT NOT NULL, then_text TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS documents(id TEXT PRIMARY KEY, filename TEXT NOT NULL, mime_type TEXT NOT NULL, size INTEGER NOT NULL, object_key TEXT NOT NULL UNIQUE, status TEXT NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_docs_created ON documents(created_at DESC);
