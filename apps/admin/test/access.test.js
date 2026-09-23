import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { SignJWT, generateKeyPair, exportJWK } from 'jose';
import { requireAccess, normalizeTeamDomain } from '../worker/access.js';

const TEAM = 'https://unit-test.cloudflareaccess.com';
const AUD = 'aud-123';
const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };

let privateKey;
let otherKey;

before(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  otherKey = (await generateKeyPair('RS256')).privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  // the team's JWKS endpoint (jose fetches it through the global fetch)
  globalThis.fetch = async (url) => {
    if (String(url) === `${TEAM}/cdn-cgi/access/certs`) return Response.json({ keys: [jwk] });
    throw new Error(`unexpected fetch ${url}`);
  };
});

const sign = ({ email = 'me@example.com', aud = AUD, iss = TEAM, exp = '5m', key } = {}) =>
  new SignJWT(email ? { email } : {})
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(iss)
    .setAudience(aud)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(key || privateKey);

const app = new Hono();
app.use('*', requireAccess());
app.get('*', (c) => c.json(c.get('user')));

const call = (token, { host = 'admin.example.com', path = '/api/me', vars = {} } = {}) =>
  app.fetch(
    new Request(`https://${host}${path}`, { headers: token ? { 'cf-access-jwt-assertion': token } : {} }),
    { ...env, ...vars }
  );

test('a valid Access token is accepted and exposes the email', async () => {
  const res = await call(await sign({ email: 'Me@Example.com' }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { email: 'me@example.com' });
});

test('missing, forged, expired or foreign tokens are rejected', async () => {
  assert.equal((await call(null)).status, 403);
  assert.equal((await call('not-a-jwt')).status, 403);
  assert.equal((await call(await sign({ key: otherKey }))).status, 403);
  assert.equal((await call(await sign({ exp: Math.floor(Date.now() / 1000) - 60 }))).status, 403);
  assert.equal((await call(await sign({ aud: 'another-app' }))).status, 403);
  assert.equal((await call(await sign({ iss: 'https://evil.cloudflareaccess.com' }))).status, 403);
  assert.equal((await call(await sign({ email: null }))).status, 403);
});

test('ADMIN_EMAILS narrows who gets in', async () => {
  const token = await sign({ email: 'friend@example.com' });
  assert.equal((await call(token, { vars: { ADMIN_EMAILS: 'me@example.com' } })).status, 403);
  assert.equal((await call(token, { vars: { ADMIN_EMAILS: 'me@example.com, FRIEND@example.com' } })).status, 200);
});

test('fails closed when Access is not configured', async () => {
  const res = await call(await sign(), { vars: { ACCESS_AUD: 'REPLACE-ME' } });
  assert.equal(res.status, 500);
  const res2 = await call(await sign(), { vars: { ACCESS_TEAM_DOMAIN: '' } });
  assert.equal(res2.status, 500);
});

test('the dev bypass only works on localhost', async () => {
  const vars = { DEV_AUTH_BYPASS: 'true' };
  assert.equal((await call(null, { host: 'localhost:5199', vars })).status, 200);
  assert.equal((await call(null, { host: 'admin.example.com', vars })).status, 403);
});

test('non-API paths get a plain-text denial', async () => {
  const res = await call(null, { path: '/' });
  assert.equal(res.status, 403);
  assert.match(res.headers.get('content-type'), /text\/plain/);
});

test('team domain normalisation', () => {
  assert.equal(normalizeTeamDomain('myteam'), 'https://myteam.cloudflareaccess.com');
  assert.equal(normalizeTeamDomain('myteam.cloudflareaccess.com/'), 'https://myteam.cloudflareaccess.com');
  assert.equal(normalizeTeamDomain('http://myteam.cloudflareaccess.com'), 'https://myteam.cloudflareaccess.com');
  assert.equal(normalizeTeamDomain('https://REPLACE-ME.cloudflareaccess.com'), '');
});
