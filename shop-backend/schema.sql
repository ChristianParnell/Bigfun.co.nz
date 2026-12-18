CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL UNIQUE,
  product TEXT NOT NULL CHECK(product IN ('pulse','kiwi')),
  price_id TEXT NOT NULL,
  expected_amount INTEGER NOT NULL CHECK(expected_amount > 0),
  device TEXT,
  mode TEXT NOT NULL CHECK(mode IN ('test','live')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','expired','failed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TEXT,
  email TEXT,
  amount_total INTEGER,
  shipping_json TEXT,
  licence_json TEXT,
  email_id TEXT,
  email_sent_at TEXT,
  email_attempt_at TEXT,
  fulfilment TEXT NOT NULL DEFAULT 'unfulfilled' CHECK(fulfilment IN ('unfulfilled','shipped','digital')),
  tracking TEXT
);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status, email_sent_at);
