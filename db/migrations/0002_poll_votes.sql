-- One row per voter per poll: the primary key is what makes a vote final.
-- `voter` is a salted SHA-256 of the poll id + the visitor's IP, so raw IP
-- addresses are never stored and voters can't be linked across polls.
CREATE TABLE poll_votes (
  poll_id    TEXT    NOT NULL,
  voter      TEXT    NOT NULL,
  choice     INTEGER NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (poll_id, voter)
);
