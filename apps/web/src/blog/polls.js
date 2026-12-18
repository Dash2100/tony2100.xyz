/**
 * Reader polls (```poll blocks). A vote is final and counted once: the worker
 * deduplicates by IP, and this browser also remembers its own vote, so either
 * signal alone is enough to lock the poll.
 */
const storageKey = (id) => `md-poll-vote-${id}`;

function rememberedVote(id) {
  try {
    const value = localStorage.getItem(storageKey(id));
    return value === null ? null : Number(value);
  } catch {
    return null;
  }
}

function rememberVote(id, choice) {
  try {
    localStorage.setItem(storageKey(id), String(choice));
  } catch {
    /* the IP check on the worker still applies */
  }
}

const options = (poll) => [...poll.querySelectorAll('.md-poll-opt')];

function setNote(poll, text) {
  const note = poll.querySelector('.md-poll-note');
  if (note) note.textContent = text;
}

function setBusy(poll, busy) {
  options(poll).forEach((o) => (o.disabled = busy));
  poll.toggleAttribute('aria-busy', busy);
}

/** Lock the poll and reveal results. `votes` is null when they couldn't be loaded. */
function reveal(poll, mine, votes, note) {
  const total = votes ? votes.reduce((sum, n) => sum + (n || 0), 0) : 0;
  poll.classList.add('md-poll-done');
  poll.removeAttribute('aria-busy');
  options(poll).forEach((opt, i) => {
    opt.disabled = true;
    opt.classList.toggle('mine', mine === i);
    if (!votes) return;
    const pct = total ? Math.round(((votes[i] || 0) / total) * 100) : 0;
    opt.querySelector('.md-poll-pct').textContent = `${pct}%`;
    opt.querySelector('.md-poll-fill').style.width = `${pct}%`;
  });
  setNote(poll, note ?? `共 ${total} 票 · 你已投票，投票後無法更改`);
}

async function vote(poll, choice) {
  const id = poll.dataset.poll;
  setBusy(poll, true);
  try {
    const res = await fetch(`/api/polls/${encodeURIComponent(id)}/vote`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ option: choice }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { votes, mine, alreadyVoted } = await res.json();
    rememberVote(id, mine);
    const total = votes.reduce((sum, n) => sum + n, 0);
    reveal(poll, mine, votes, alreadyVoted ? `共 ${total} 票 · 這個網路已經投過票了` : undefined);
  } catch {
    setBusy(poll, false);
    setNote(poll, '投票失敗，請稍後再試');
  }
}

/** Hydrate every poll under `root`; returns the cleanup function. */
export function attachPolls(root) {
  const polls = [...root.querySelectorAll('.md-poll')];
  if (!polls.length) return undefined;

  const controller = new AbortController();
  const ids = polls.map((p) => p.dataset.poll);
  // entries rendered before votes moved to the server still carry the old hint
  polls.forEach((poll) => setNote(poll, '每人限投一次，投票後無法更改'));

  fetch(`/api/polls?ids=${encodeURIComponent(ids.join(','))}`, { signal: controller.signal })
    .then((res) => (res.ok ? res.json() : {}))
    .catch(() => ({}))
    .then((state) => {
      if (controller.signal.aborted) return;
      for (const poll of polls) {
        const id = poll.dataset.poll;
        const server = state[id];
        const mine = server?.mine ?? rememberedVote(id);
        if (mine === null) continue;
        if (server?.mine != null) rememberVote(id, server.mine);
        reveal(poll, mine, server ? server.votes : null, server ? undefined : '你已投票，投票後無法更改');
      }
    });

  const onClick = (e) => {
    const button = e.target.closest('.md-poll-opt');
    if (!button || !root.contains(button) || button.disabled) return;
    const poll = button.closest('.md-poll');
    if (poll.classList.contains('md-poll-done')) return;
    vote(poll, options(poll).indexOf(button));
  };
  root.addEventListener('click', onClick);

  return () => {
    controller.abort();
    root.removeEventListener('click', onClick);
  };
}
