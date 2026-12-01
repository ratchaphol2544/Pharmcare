-- schema ของ D1 database "pharmcare-tdm" (สร้างไว้แล้ว ใช้อ้างอิง/สร้างใหม่ได้)
CREATE TABLE IF NOT EXISTS cases (
  an         TEXT PRIMARY KEY,
  bed        TEXT,
  status     TEXT NOT NULL DEFAULT 'active',   -- active | stopped | deleted (tombstone)
  updated_at INTEGER NOT NULL,                  -- epoch ms (last-write-wins)
  updated_by TEXT,                              -- อีเมลจาก Cloudflare Access
  data       TEXT NOT NULL                      -- JSON ของเคสทั้งก้อน
);
CREATE INDEX IF NOT EXISTS idx_cases_updated ON cases(updated_at);
