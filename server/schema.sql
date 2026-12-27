-- 何度流しても安全(既存の表は消さない)
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  trophies INTEGER NOT NULL DEFAULT 0,
  shield_until INTEGER NOT NULL DEFAULT 0,
  raids INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL,
  offers TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS players_trophies ON players (trophies);

CREATE TABLE IF NOT EXISTS raids (
  id TEXT PRIMARY KEY,
  attacker TEXT NOT NULL,
  defender TEXT,
  created INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  snapshot TEXT NOT NULL,
  outcome TEXT,
  record TEXT
);
CREATE INDEX IF NOT EXISTS raids_attacker ON raids (attacker, done);
CREATE INDEX IF NOT EXISTS raids_defender ON raids (defender, created);

CREATE TABLE IF NOT EXISTS signups (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL
);
