-- BetterGov.ph project status schema
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'Civic Tech',
  description TEXT NOT NULL DEFAULT '',
  is_alive INTEGER,
  status_code INTEGER,
  latency_ms INTEGER,
  error_message TEXT,
  last_checked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS check_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  is_alive INTEGER NOT NULL,
  status_code INTEGER,
  latency_ms INTEGER,
  error_message TEXT,
  checked_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_projects_last_checked ON projects(last_checked_at);
CREATE INDEX IF NOT EXISTS idx_check_logs_project_time ON check_logs(project_id, checked_at DESC);
