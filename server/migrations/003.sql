CREATE TABLE archive_entries (
 kind TEXT NOT NULL, subject INTEGER NOT NULL, label TEXT NOT NULL,
 payload TEXT NOT NULL, archived_at TEXT NOT NULL, PRIMARY KEY(kind,subject)
);
CREATE TABLE app_content (
 id INTEGER PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, payload TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX one_live_android_release ON app_content(kind) WHERE kind='release' AND active=1;
CREATE TABLE app_checks (build INTEGER PRIMARY KEY, checks INTEGER NOT NULL, seen_at TEXT NOT NULL);
