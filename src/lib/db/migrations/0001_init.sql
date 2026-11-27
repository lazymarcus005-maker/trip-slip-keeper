-- Trip Slip Keeper — Initial Schema Migration (0001_init.sql)
-- Requires PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#0B625B',
  auth_provider TEXT NOT NULL DEFAULT 'local' CHECK (auth_provider IN ('local')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 2. Sessions (Opaque DB-backed session tokens; stores SHA-256 hash only)
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

-- 3. Trips
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  destination TEXT NOT NULL DEFAULT '' CHECK (length(destination) <= 120),
  start_date TEXT NOT NULL CHECK (length(start_date) = 10),
  end_date TEXT NOT NULL CHECK (length(end_date) = 10 AND end_date >= start_date),
  currency TEXT NOT NULL CHECK (currency IN ('THB', 'USD', 'EUR', 'GBP', 'SGD', 'MYR', 'AUD', 'JPY', 'KRW', 'VND')),
  budget_minor INTEGER CHECK (budget_minor IS NULL OR budget_minor >= 0),
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  storage_mode TEXT NOT NULL DEFAULT 'local_fallback' CHECK (storage_mode IN ('google_drive', 'local_fallback')),
  drive_folder_id TEXT,
  drive_receipts_folder_id TEXT,
  drive_exports_folder_id TEXT,
  drive_sync_status TEXT NOT NULL DEFAULT 'local_only' CHECK (drive_sync_status IN ('synced', 'syncing', 'sync_failed', 'local_only')),
  drive_sync_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_trips_owner_id ON trips(owner_id);

-- 4. Trip Members (Soft-remove via left_at preserves historical expense/settlement integrity)
CREATE TABLE IF NOT EXISTS trip_members (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  joined_at TEXT NOT NULL,
  left_at TEXT,
  UNIQUE (trip_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_trip_members_user_active ON trip_members(user_id, left_at);
CREATE INDEX IF NOT EXISTS idx_trip_members_trip_active ON trip_members(trip_id, left_at);

-- 5. Trip Invites
CREATE TABLE IF NOT EXISTS trip_invites (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  code_hash TEXT NOT NULL UNIQUE,
  code_display TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
  target_email TEXT COLLATE NOCASE,
  max_uses INTEGER NOT NULL DEFAULT 10 CHECK (max_uses BETWEEN 1 AND 100),
  uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0 AND uses_count <= max_uses),
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_trip_invites_trip_id ON trip_invites(trip_id);

-- 6. Expenses
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  merchant TEXT NOT NULL DEFAULT '' CHECK (length(merchant) <= 120),
  expense_date TEXT NOT NULL CHECK (length(expense_date) = 10),
  category TEXT NOT NULL CHECK (category IN ('food', 'transport', 'hotel', 'shopping', 'activity', 'other')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL CHECK (currency IN ('THB', 'USD', 'EUR', 'GBP', 'SGD', 'MYR', 'AUD', 'JPY', 'KRW', 'VND')),
  paid_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  split_type TEXT NOT NULL CHECK (split_type IN ('equal', 'custom')),
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 1000),
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_expenses_trip_date ON expenses(trip_id, expense_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_trip_category ON expenses(trip_id, category);
CREATE INDEX IF NOT EXISTS idx_expenses_trip_paid_by ON expenses(trip_id, paid_by);

-- 7. Expense Splits (Exact minor units per participant; Σ share_minor = expense.amount_minor enforced in service transaction)
CREATE TABLE IF NOT EXISTS expense_splits (
  id TEXT PRIMARY KEY,
  expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  share_minor INTEGER NOT NULL CHECK (share_minor >= 0),
  UNIQUE (expense_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_expense_splits_expense_id ON expense_splits(expense_id);
CREATE INDEX IF NOT EXISTS idx_expense_splits_user_id ON expense_splits(user_id);

-- 8. Receipts (Created on upload/extract; linked to expense_id on confirm; ON DELETE SET NULL preserves receipt if expense deleted)
CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  expense_id TEXT REFERENCES expenses(id) ON DELETE SET NULL,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  original_file_name TEXT NOT NULL,
  safe_file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0),
  storage_mode TEXT NOT NULL CHECK (storage_mode IN ('google_drive', 'local_fallback')),
  local_path TEXT,
  drive_file_id TEXT,
  drive_web_view_link TEXT,
  sync_status TEXT NOT NULL CHECK (sync_status IN ('synced', 'syncing', 'sync_failed', 'local_only')),
  sync_error TEXT,
  ai_provider TEXT NOT NULL CHECK (ai_provider IN ('local', 'openai', 'gemini')),
  ai_status TEXT NOT NULL CHECK (ai_status IN ('pending', 'scanning', 'ai_extracted', 'needs_review', 'local_fallback', 'failed')),
  ai_draft_json TEXT,
  ai_raw_result TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_receipts_trip_created ON receipts(trip_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_receipts_expense_id ON receipts(expense_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_receipts_unique_expense ON receipts(expense_id) WHERE expense_id IS NOT NULL;

-- 9. Exports (History of exported CSV/JSON reports saved to Drive or Local Mirror)
CREATE TABLE IF NOT EXISTS exports (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  format TEXT NOT NULL CHECK (format IN ('csv', 'json')),
  date_from TEXT,
  date_to TEXT,
  file_name TEXT NOT NULL,
  storage_mode TEXT NOT NULL CHECK (storage_mode IN ('google_drive', 'local_fallback')),
  local_path TEXT,
  drive_file_id TEXT,
  drive_web_view_link TEXT,
  sync_status TEXT NOT NULL CHECK (sync_status IN ('synced', 'syncing', 'sync_failed', 'local_only')),
  sync_error TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_exports_trip_created ON exports(trip_id, created_at DESC);
