CREATE TABLE IF NOT EXISTS discovery (
 cik INTEGER PRIMARY KEY, ticker TEXT NOT NULL, company TEXT NOT NULL, industry TEXT NOT NULL,
 checked TEXT NOT NULL, score INTEGER NOT NULL, result TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS discovery_score ON discovery(score DESC,checked DESC);
CREATE TABLE IF NOT EXISTS discovery_cursor (id INTEGER PRIMARY KEY, after_cik INTEGER, updated TEXT, total INTEGER, message TEXT);
