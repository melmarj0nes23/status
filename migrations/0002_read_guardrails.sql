-- Indexes and O(1) daily counter to eliminate full-table scans on check_logs

CREATE INDEX IF NOT EXISTS idx_check_logs_checked_at
  ON check_logs(checked_at DESC, is_alive, latency_ms);

CREATE INDEX IF NOT EXISTS idx_check_logs_alive_time
  ON check_logs(is_alive, checked_at DESC, project_id);

CREATE INDEX IF NOT EXISTS idx_check_logs_project_alive
  ON check_logs(project_id, is_alive, checked_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS daily_check_counts (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0
);
