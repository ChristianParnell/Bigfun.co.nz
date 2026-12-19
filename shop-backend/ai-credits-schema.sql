CREATE TABLE IF NOT EXISTS ai_credit_accounts (
  mode TEXT NOT NULL CHECK(mode IN ('test','live')),
  account_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(mode, account_id)
);

CREATE TABLE IF NOT EXISTS ai_credit_ledger (
  mode TEXT NOT NULL,
  event_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(
    kind IN ('purchase','generation','generation_refund')
  ),
  delta INTEGER NOT NULL CHECK(
    typeof(delta)='integer' AND
    ((kind='generation' AND delta=-1) OR
     (kind='generation_refund' AND delta=1) OR
     (kind='purchase' AND delta IN (100,500,1000)))
  ),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(mode, event_id),
  FOREIGN KEY(mode, account_id)
    REFERENCES ai_credit_accounts(mode, account_id)
);

CREATE INDEX IF NOT EXISTS ai_credit_ledger_account
ON ai_credit_ledger(mode, account_id);

CREATE TRIGGER IF NOT EXISTS ai_credit_no_overdraft
BEFORE INSERT ON ai_credit_ledger
WHEN NEW.delta < 0 AND (
  COALESCE((SELECT SUM(delta) FROM ai_credit_ledger
    WHERE mode=NEW.mode AND account_id=NEW.account_id),0)
  + NEW.delta < 0
)
BEGIN
  SELECT RAISE(ABORT, 'Insufficient AI credits');
END;
