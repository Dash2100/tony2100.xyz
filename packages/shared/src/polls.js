/** Pure helpers behind the public poll API (apps/web/worker/polls.js). */

/** Ids end up in `data-poll="…"` verbatim and in a comma-separated query string. */
export const isPollId = (id) => /^[^,\s"'<>&]{1,64}$/u.test(String(id));

/** The attribute that identifies a poll inside an entry's rendered HTML. */
export const pollMarker = (id) => `data-poll="${id}"`;

/** How many options the poll has in this rendered HTML (0 = no such poll). */
export function pollOptionCount(html, id) {
  const start = String(html).indexOf(pollMarker(id));
  if (start === -1) return 0;
  const end = html.indexOf('class="md-poll-note"', start);
  const block = html.slice(start, end === -1 ? undefined : end);
  return (block.match(/class="md-poll-opt"/g) || []).length;
}

/**
 * The part of an address that identifies one visitor. IPv6 clients usually own
 * a whole /64 and rotate inside it, so only that prefix counts.
 */
export function normalizeIp(ip) {
  const raw = String(ip || '').trim().toLowerCase();
  if (!raw.includes(':')) return raw;
  const [head, tail = ''] = raw.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const missing = raw.includes('::') ? Math.max(0, 8 - left.length - right.length) : 0;
  return [...left, ...Array(missing).fill('0'), ...right]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ''))
    .join(':');
}

/** Turn `[{ choice, n }]` rows into `[votes for option 0, option 1, …]`. */
export function tallyVotes(rows, optionCount = 0) {
  const size = Math.max(optionCount, ...rows.map((r) => r.choice + 1), 0);
  const votes = Array(size).fill(0);
  for (const { choice, n } of rows) votes[choice] = n;
  return votes;
}
