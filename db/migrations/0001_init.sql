-- Posts and notes share one table, keyed by (type, slug).
-- `content` is the Markdown source the admin edits; `html`, `toc`, `words`
-- and `summary` are derived on save (packages/shared/src/entry.js) so the
-- public worker only ever reads.
CREATE TABLE entries (
  type       TEXT    NOT NULL CHECK (type IN ('posts', 'notes')),
  slug       TEXT    NOT NULL,
  title      TEXT    NOT NULL DEFAULT '',
  subtitle   TEXT    NOT NULL DEFAULT '',
  date       TEXT    NOT NULL DEFAULT '',          -- YYYY-MM-DD
  tags       TEXT    NOT NULL DEFAULT '[]',        -- JSON array of strings
  cover      TEXT    NOT NULL DEFAULT '',
  pinned     INTEGER NOT NULL DEFAULT 0,
  draft      INTEGER NOT NULL DEFAULT 0,           -- drafts never reach the public site
  excerpt    TEXT    NOT NULL DEFAULT '',          -- author-written summary (optional)
  summary    TEXT    NOT NULL DEFAULT '',          -- excerpt, or the first 120 chars of text
  content    TEXT    NOT NULL DEFAULT '',
  html       TEXT    NOT NULL DEFAULT '',
  toc        TEXT    NOT NULL DEFAULT '[]',        -- JSON [{ id, text, level }]
  words      INTEGER NOT NULL DEFAULT 0,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (type, slug)
);

CREATE INDEX entries_listing ON entries (type, draft, date DESC);
