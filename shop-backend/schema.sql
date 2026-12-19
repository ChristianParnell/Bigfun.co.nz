CREATE TABLE IF NOT EXISTS paypal_orders (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL UNIQUE,
  product TEXT NOT NULL CHECK(product IN ('pulse','kiwi')),
  price_id TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NZD' CHECK(currency IN ('NZD','USD')),
  expected_amount INTEGER NOT NULL CHECK(expected_amount > 0),
  shipping_amount INTEGER NOT NULL DEFAULT 0 CHECK(shipping_amount >= 0),
  capture_id TEXT UNIQUE,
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

CREATE INDEX IF NOT EXISTS paypal_orders_status
ON paypal_orders(status, email_sent_at);

CREATE TABLE IF NOT EXISTS shop_order_contacts (
  order_id TEXT PRIMARY KEY REFERENCES paypal_orders(id),
  details_json TEXT NOT NULL,
  company_email_attempt_at TEXT,
  company_email_sent_at TEXT,
  company_email_id TEXT
);
