/** Tiny dependency-free helpers (safe to import from the public worker). */

export function safeJson(s, fallback) {
  try {
    return s ? JSON.parse(s) : fallback;
  } catch {
    return fallback;
  }
}

export const readingMinutes = (words) => Math.max(1, Math.round((words || 0) / 350));
