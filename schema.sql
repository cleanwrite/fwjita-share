CREATE TABLE IF NOT EXISTS library(
 id INTEGER PRIMARY KEY,
 data TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','live','archived')),
 revision INTEGER NOT NULL DEFAULT 1,
 updated TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS activity(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 label TEXT NOT NULL,
 at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER IF NOT EXISTS journal_insert AFTER INSERT ON library WHEN NEW.state='pending'
BEGIN INSERT INTO activity(label) VALUES ('投稿 · ' || json_extract(NEW.data,'$.title')); END;
CREATE TRIGGER IF NOT EXISTS journal_update AFTER UPDATE ON library
BEGIN INSERT INTO activity(label) VALUES (
 (CASE WHEN NEW.state='archived' THEN '下架' WHEN NEW.state='live' AND OLD.state!='live' THEN '发布' ELSE '编辑' END)
  || ' · ' || json_extract(NEW.data,'$.title')); END;
