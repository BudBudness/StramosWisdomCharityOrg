-- Donor financial accountability: aggregate population, budgets, confirmed funding and actual expenses.
-- All amounts are whole UGX. Evidence values are private object-storage keys, never public URLs.

CREATE TABLE IF NOT EXISTS reporting_periods (
  id TEXT PRIMARY KEY,
  period_type TEXT NOT NULL CHECK (period_type IN ('daily','weekly','monthly','term','custom')),
  label TEXT NOT NULL,
  starts_on TEXT NOT NULL,
  ends_on TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (date(starts_on) IS NOT NULL AND date(ends_on) IS NOT NULL AND date(starts_on) <= date(ends_on))
);
CREATE INDEX IF NOT EXISTS idx_reporting_periods_dates ON reporting_periods(starts_on,ends_on);

-- Aggregate snapshots only: no child names, birth dates, case details or other identifying data.
CREATE TABLE IF NOT EXISTS beneficiary_count_snapshots (
  id TEXT PRIMARY KEY,
  snapshot_date TEXT NOT NULL CHECK (date(snapshot_date) IS NOT NULL),
  child_count INTEGER NOT NULL CHECK (child_count >= 0),
  source_note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_beneficiary_snapshots_date ON beneficiary_count_snapshots(snapshot_date);

CREATE TABLE IF NOT EXISTS budget_lines (
  id TEXT PRIMARY KEY,
  reporting_period_id TEXT NOT NULL REFERENCES reporting_periods(id),
  category TEXT NOT NULL CHECK (category IN ('food','household_supplies','rent','electricity','water','education','other')),
  amount_ugx INTEGER NOT NULL CHECK (amount_ugx > 0),
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_budget_lines_period ON budget_lines(reporting_period_id);

-- Confirmed contributions only. Donation intents in the existing donations table are not receipts.
CREATE TABLE IF NOT EXISTS funding_received (
  id TEXT PRIMARY KEY,
  donor_label TEXT,
  amount_ugx INTEGER NOT NULL CHECK (amount_ugx > 0),
  received_on TEXT NOT NULL CHECK (date(received_on) IS NOT NULL),
  restriction TEXT,
  reference TEXT,
  evidence_key TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_funding_received_date ON funding_received(received_on);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  reporting_period_id TEXT NOT NULL REFERENCES reporting_periods(id),
  expense_date TEXT NOT NULL CHECK (date(expense_date) IS NOT NULL),
  category TEXT NOT NULL CHECK (category IN ('food','household_supplies','rent','electricity','water','education','other')),
  amount_ugx INTEGER NOT NULL CHECK (amount_ugx > 0),
  description TEXT NOT NULL,
  vendor_label TEXT,
  evidence_key TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_expenses_period ON expenses(reporting_period_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
