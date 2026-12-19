ALTER TABLE paypal_orders
ADD COLUMN currency TEXT NOT NULL
DEFAULT 'NZD'
CHECK(currency IN ('NZD','USD'));
