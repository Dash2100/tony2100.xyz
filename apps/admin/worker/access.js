/**
 * Cloudflare Access (Zero Trust) verification.
 *
 * Access already blocks unauthenticated visitors at the edge; this middleware
 * verifies the signed JWT Access attaches to every proxied request
 * (`Cf-Access-Jwt-Assertion`) so the worker never trusts a request that
 * didn't come through Access — defense in depth against misconfigured routes.
 *
 * https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/
 */
import { createRemoteJWKSet, jwtVerify } from 'jose';

/** "team", "team.cloudflareaccess.com" or a full URL → https://team.cloudflareaccess.com */
export function normalizeTeamDomain(v) {
  const s = String(v || '').trim().replace(/\/+$/, '');
  if (!s || s.includes('REPLACE-ME')) return '';
  if (/^https?:\/\//.test(s)) return s.replace(/^http:/, 'https:');
  return s.includes('.') ? `https://${s}` : `https://${s}.cloudflareaccess.com`;
}

// JWKS are cached per isolate (jose also handles key rotation + cooldown).
const jwksCache = new Map();
function jwksFor(team) {
  if (!jwksCache.has(team)) {
    jwksCache.set(team, createRemoteJWKSet(new URL(`${team}/cdn-cgi/access/certs`)));
  }
  return jwksCache.get(team);
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const deny = (c, status, message) =>
  c.req.path.startsWith('/api/')
    ? c.json({ error: message }, status)
    : c.text(`${status} — ${message}`, status);

/** Hono middleware: sets c.var.user = { email } or rejects the request. */
export function requireAccess() {
  return async (c, next) => {
    const url = new URL(c.req.url);

    // Local development only: `vite dev` injects DEV_AUTH_BYPASS, and it is
    // honoured on localhost only — a deployed worker can never skip the check.
    if (c.env.DEV_AUTH_BYPASS === 'true' && LOCAL_HOSTS.has(url.hostname)) {
      c.set('user', { email: 'dev@localhost', dev: true });
      return next();
    }

    const team = normalizeTeamDomain(c.env.ACCESS_TEAM_DOMAIN);
    const aud = String(c.env.ACCESS_AUD || '').trim();
    if (!team || !aud || aud.includes('REPLACE-ME')) {
      return deny(c, 500, 'Cloudflare Access is not configured (ACCESS_TEAM_DOMAIN / ACCESS_AUD)');
    }

    const token = c.req.header('cf-access-jwt-assertion');
    if (!token) return deny(c, 403, 'missing Cloudflare Access token');

    let payload;
    try {
      ({ payload } = await jwtVerify(token, jwksFor(team), { issuer: team, audience: aud }));
    } catch {
      return deny(c, 403, 'invalid Cloudflare Access token');
    }

    const email = String(payload.email || '').toLowerCase();
    if (!email) return deny(c, 403, 'Access token has no user identity');

    const allow = String(c.env.ADMIN_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (allow.length && !allow.includes(email)) return deny(c, 403, 'this account is not an admin');

    c.set('user', { email });
    return next();
  };
}
