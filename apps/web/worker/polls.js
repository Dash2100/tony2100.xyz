/**
 * Reader polls. Votes live in D1 and are deduplicated per IP (hashed, see
 * db/migrations/0002_poll_votes.sql); the browser additionally remembers its
 * own vote in localStorage (src/blog/polls.js). A vote is final: there is no
 * update path, and INSERT OR IGNORE keeps the first choice.
 */
import { normalizeIp, pollMarker, pollOptionCount, tallyVotes } from '@tony2100/shared/polls';

async function voterHash(env, ip, pollId) {
  const salt = env.POLL_SALT || 'tony2100-poll-v1';
  const bytes = new TextEncoder().encode(`${salt}:${pollId}:${normalizeIp(ip)}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const countStmt = (db, id) =>
  db.prepare('SELECT choice, COUNT(*) AS n FROM poll_votes WHERE poll_id = ? GROUP BY choice').bind(id);
const mineStmt = (db, id, voter) =>
  db.prepare('SELECT choice FROM poll_votes WHERE poll_id = ? AND voter = ?').bind(id, voter);

/** { [pollId]: { votes: number[], mine: number | null } } */
export async function readPolls(env, ids, ip) {
  const voters = await Promise.all(ids.map((id) => voterHash(env, ip, id)));
  const results = await env.DB.batch(
    ids.flatMap((id, i) => [countStmt(env.DB, id), mineStmt(env.DB, id, voters[i])])
  );
  return Object.fromEntries(
    ids.map((id, i) => [
      id,
      {
        votes: tallyVotes(results[i * 2].results),
        mine: results[i * 2 + 1].results[0]?.choice ?? null,
      },
    ])
  );
}

/** Option count of a poll in a published entry; 0 when no such poll is public. */
async function publishedOptionCount(db, id) {
  const row = await db
    .prepare('SELECT html FROM entries WHERE draft = 0 AND instr(html, ?) > 0 LIMIT 1')
    .bind(pollMarker(id))
    .first();
  return row ? pollOptionCount(row.html, id) : 0;
}

/**
 * Record a vote. Returns null for a poll or option that doesn't exist;
 * `alreadyVoted` is true when this IP had voted before (its first choice stands).
 */
export async function castVote(env, id, choice, ip) {
  const options = await publishedOptionCount(env.DB, id);
  if (!options || !Number.isInteger(choice) || choice < 0 || choice >= options) return null;

  const voter = await voterHash(env, ip, id);
  const [insert, counts, mine] = await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO poll_votes (poll_id, voter, choice) VALUES (?, ?, ?)').bind(id, voter, choice),
    countStmt(env.DB, id),
    mineStmt(env.DB, id, voter),
  ]);
  return {
    votes: tallyVotes(counts.results, options),
    mine: mine.results[0].choice,
    alreadyVoted: insert.meta.changes === 0,
  };
}
