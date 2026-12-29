CREATE TABLE IF NOT EXISTS html_objects (
  storage_key TEXT PRIMARY KEY,
  body BLOB NOT NULL,
  size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 32768),
  sha256 TEXT NOT NULL CHECK(length(sha256)=64)
);
