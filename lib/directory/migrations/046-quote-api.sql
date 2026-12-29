CREATE TABLE quote_api_keys (
  account_id INTEGER PRIMARY KEY REFERENCES member_accounts(id) ON DELETE CASCADE,
  digest TEXT UNIQUE,
  suffix TEXT,
  window_start INTEGER NOT NULL DEFAULT 0,
  requests INTEGER NOT NULL DEFAULT 0,
  CHECK ((digest IS NULL) = (suffix IS NULL))
) STRICT;
