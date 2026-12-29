CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  topic TEXT NOT NULL,
  slot_start_utc TEXT NOT NULL,
  slot_end_utc TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  status TEXT NOT NULL DEFAULT 'confirmed',
  host_note TEXT NOT NULL DEFAULT '',
  manage_token_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_active_slot
  ON bookings(slot_start_utc) WHERE status IN ('pending', 'confirmed');

CREATE TABLE IF NOT EXISTS rate_limits (
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_ip_time
  ON rate_limits(ip_hash, created_at);

CREATE TABLE IF NOT EXISTS schedule_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  weekly_json TEXT NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 60,
  min_lead_hours INTEGER NOT NULL DEFAULT 4,
  lookahead_days INTEGER NOT NULL DEFAULT 28,
  rate_id TEXT NOT NULL DEFAULT 'Mulai Rp 500.000/sesi',
  rate_en TEXT NOT NULL DEFAULT 'From Rp 500,000/session',
  gcal_ics_url TEXT NOT NULL DEFAULT '',
  require_approval INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS blocked_dates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date_wib TEXT NOT NULL,
  block_type TEXT NOT NULL DEFAULT 'all_day',
  slots_json TEXT NOT NULL DEFAULT '[]',
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_blocked_dates_date
  ON blocked_dates(date_wib);
