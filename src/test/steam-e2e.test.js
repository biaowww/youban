import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { jwtSign } from '../../backend/bff/lib/jwt.mjs';
import { createSnapshot, shiftDate } from '../../backend/bff/lib/playtime.mjs';
import { makeSteamReplayHtml, REPLAY_STEAM_ID } from './steam-replay-fixture.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SECRET = 'steam-e2e-secret-at-least-32-chars-000';
const users = new Map();
const links = new Map();
const snapshots = new Map();
const linkStates = new Map();
let fake;
let bff;
let fakePort;
let bffPort;
let base;
let log = '';
let failOpenIdOnce = false;

const readBody = async req => {
  let text = '';
  for await (const chunk of req) text += chunk;
  if (req.headers['content-type'] === 'application/x-www-form-urlencoded') return Object.fromEntries(new URLSearchParams(text));
  return text ? JSON.parse(text) : {};
};
const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(status === 204 || body === undefined ? '' : JSON.stringify(body));
};
const rowsFor = userId => [...(snapshots.get(userId)?.values() || [])];
const currentGames = [
  { appid: 1, name: 'Game A', playtime_forever: 1200, playtime_2weeks: 300, rtime_last_played: 1800000000 },
  { appid: 2, name: 'Game B', playtime_forever: 600, playtime_2weeks: 60, rtime_last_played: 1800000000 },
  { appid: 3, name: 'Game C', playtime_forever: 0, playtime_2weeks: 0, rtime_last_played: 0 },
];

async function freePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

beforeAll(async () => {
  fake = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    const body = await readBody(req);
    if (req.method === 'POST' && url.pathname === '/auth/v1/admin/users') {
      const id = `uid-${body.email}`;
      users.set(body.email, { id, email: body.email, password: body.password, metadata: body.user_metadata });
      return send(res, 200, { id, email: body.email });
    }
    if (req.method === 'POST' && url.pathname === '/auth/v1/token') {
      const user = users.get(body.email);
      if (!user || user.password !== body.password) return send(res, 400, { error_description: 'Invalid login credentials' });
      return send(res, 200, {
        access_token: jwtSign({ sub: user.id, role: 'authenticated', email: user.email, user_metadata: user.metadata }, SECRET, 3600),
        refresh_token: `refresh-${user.id}`, expires_in: 3600,
        user: { id: user.id, email: user.email, user_metadata: user.metadata },
      });
    }
    if (req.method === 'DELETE' && url.pathname.startsWith('/auth/v1/admin/users/')) {
      const id = decodeURIComponent(url.pathname.split('/').pop());
      const entry = [...users.entries()].find(([, user]) => user.id === id);
      if (entry) users.delete(entry[0]);
      return send(res, 204);
    }
    if (req.method === 'POST' && url.pathname === '/openid/login') {
      if (failOpenIdOnce) { failOpenIdOnce = false; return send(res, 500, { error: 'temporary upstream failure' }); }
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end(body['openid.mode'] === 'check_authentication' ? 'is_valid:true\n' : 'is_valid:false\n');
    }
    if (url.pathname.startsWith('/replay/')) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end(makeSteamReplayHtml({ seconds: [12000, 24000] }));
    }
    if (url.pathname === '/IPlayerService/GetOwnedGames/v1/') {
      if (url.searchParams.get('key') !== 'steam-e2e-key') return send(res, 403, {});
      return send(res, 200, { response: { games: currentGames } });
    }
    if (url.pathname === '/rest/v1/user_platform_links') {
      const userId = url.searchParams.get('user_id')?.slice(3);
      if (req.method === 'GET') return send(res, 200, links.has(userId) ? [links.get(userId)] : []);
      if (req.method === 'POST') {
        links.set(body.user_id, { platform_uid: body.platform_uid, linked_at: '2026-12-15T00:00:00.000Z', meta: body.meta });
        return send(res, 201, [{ platform_uid: body.platform_uid, linked_at: '2026-12-15T00:00:00.000Z' }]);
      }
      if (req.method === 'DELETE') { links.delete(userId); return send(res, 204); }
    }
    if (url.pathname === '/rest/v1/steam_link_states') {
      if (req.method === 'GET') {
        const hash = url.searchParams.get('state_hash')?.slice(3);
        const row = linkStates.get(hash);
        const expiresAfter = url.searchParams.get('expires_at=gt.');
        const valid = row && !row.consumed_at && (!expiresAfter || row.expires_at > expiresAfter);
        return send(res, 200, valid ? [{ user_id: row.user_id, return_to: row.return_to }] : []);
      }
      if (req.method === 'POST') {
        linkStates.set(body.state_hash, { ...body, consumed_at: null });
        return send(res, 201, {});
      }
      if (req.method === 'PATCH') {
        const hash = url.searchParams.get('state_hash')?.slice(3);
        const row = linkStates.get(hash);
        const expiresAfter = url.searchParams.get('expires_at=gt.');
        if (!row || row.consumed_at || (expiresAfter && row.expires_at <= expiresAfter)) return send(res, 200, []);
        row.consumed_at = body.consumed_at;
        return send(res, 200, [{ user_id: row.user_id, return_to: row.return_to }]);
      }
      if (req.method === 'DELETE') {
        const userId = url.searchParams.get('user_id')?.slice(3);
        for (const [hash, row] of linkStates) if (row.user_id === userId) linkStates.delete(hash);
        return send(res, 204);
      }
    }
    if (url.pathname === '/rest/v1/steam_playtime_snapshots') {
      const userId = url.searchParams.get('user_id')?.slice(3) || body.user_id;
      if (req.method === 'POST') {
        if (!snapshots.has(userId)) snapshots.set(userId, new Map());
        snapshots.get(userId).set(body.captured_on, body);
        return send(res, 204);
      }
      if (req.method === 'DELETE') { snapshots.delete(userId); return send(res, 204); }
      if (req.method === 'GET') {
        let rows = rowsFor(userId);
        const filters = Object.fromEntries(['lt', 'lte', 'gte', 'gt'].map(op => [op, url.searchParams.get(`captured_on=${op}.`)]));
        rows = rows.filter(row => Object.entries(filters).every(([op, value]) => {
          if (!value) return true;
          if (op === 'lt') return row.captured_on < value;
          if (op === 'lte') return row.captured_on <= value;
          if (op === 'gte') return row.captured_on >= value;
          return row.captured_on > value;
        }));
        rows.sort((a, b) => a.captured_on.localeCompare(b.captured_on));
        if (url.searchParams.get('order') === 'captured_on.desc') rows.reverse();
        const limit = Number(url.searchParams.get('limit') || rows.length);
        rows = rows.slice(0, limit).map(row => Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'user_id')));
        return send(res, 200, rows);
      }
    }
    return send(res, 500, { error: `unhandled fake route ${req.method} ${url.pathname}` });
  });
  await new Promise(resolve => fake.listen(0, '127.0.0.1', resolve));
  fakePort = fake.address().port;
  bffPort = await freePort();
  base = `http://127.0.0.1:${bffPort}`;
  bff = spawn(process.execPath, ['server.mjs'], {
    cwd: path.join(ROOT, 'backend', 'bff'),
    env: { ...process.env, PORT: String(bffPort), PROVIDER: 'mock', COMPANION_STORE: 'supabase', SUPABASE_URL: `http://127.0.0.1:${fakePort}`,
      SERVICE_ROLE_KEY: 'service-e2e', ANON_KEY: 'anon-e2e', JWT_SECRET: SECRET, INVITE_CODES: 'YB-E2E', STEAM_API_KEY: 'steam-e2e-key',
      STEAM_API_BASE: `http://127.0.0.1:${fakePort}`, STEAM_REPLAY_BASE: `http://127.0.0.1:${fakePort}`, STEAM_REFRESH_COOLDOWN_SECONDS: '0', PUBLIC_BASE_URL: base,
      STEAM_OPENID_ENDPOINT: `http://127.0.0.1:${fakePort}/openid/login` },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  bff.stdout.on('data', data => { log += data; });
  bff.stderr.on('data', data => { log += data; });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${base}/health`)).ok) return; } catch { /* 服务尚未就绪 */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`BFF failed to start: ${log}`);
}, 15000);

afterAll(async () => {
  if (bff) bff.kill('SIGTERM');
  if (fake) await new Promise(resolve => fake.close(resolve));
});

async function call(method, route, body, token) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function completeSteamBinding(token, retryAfterFailure = false) {
  const connected = await call('POST', '/api/me/steam/connect', { returnTo: 'http://127.0.0.1:18081/renderer/preview.html' }, token);
  expect(connected.status).toBe(200);
  const login = new URL(connected.body.loginUrl);
  expect(login.searchParams.get('openid.mode')).toBe('checkid_setup');
  const callback = new URL(login.searchParams.get('openid.return_to'));
  callback.searchParams.set('openid.ns', 'http://specs.openid.net/auth/2.0');
  callback.searchParams.set('openid.mode', 'checkid_setup');
  callback.searchParams.set('openid.op_endpoint', `${login.origin}${login.pathname}`);
  callback.searchParams.set('openid.claimed_id', `https://steamcommunity.com/openid/id/${REPLAY_STEAM_ID}`);
  if (retryAfterFailure) {
    failOpenIdOnce = true;
    const failed = await fetch(callback);
    expect(failed.status).toBe(502);
    expect(await failed.text()).toContain('直接刷新本页重试');
  }
  const response = await fetch(callback);
  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).toContain('Steam 绑定成功');
  expect(html).toContain('返回游伴');
  expect(html).toContain('http://127.0.0.1:18081/renderer/preview.html');
  return { connected, callback };
}

describe('Steam 周报 · 真实 BFF 端到端', () => {
  it('注册 → 绑定 → 采集 → 基线与精确周报 → 解绑清理', async () => {
    const signup = await call('POST', '/api/auth/signup', { account: 'steam_e2e', password: 'correct-horse', invite: 'YB-E2E' });
    expect(signup.status).toBe(200);
    const token = signup.body.accessToken;
    const userId = signup.body.user.id;

    expect((await call('PUT', '/api/me/steam', { steamId: REPLAY_STEAM_ID }, token)).status).toBe(404);
    const { callback } = await completeSteamBinding(token, true);
    expect((await fetch(callback)).status).toBe(400);
    expect(links.get(userId).meta.source).toBe('openid');

    const refreshed = await call('POST', '/api/me/steam/refresh', {}, token);
    expect(refreshed).toMatchObject({ status: 200, body: { ok: true, gameCount: 3 } });
    const to = refreshed.body.capturedOn;
    const from = shiftDate(to, -6);
    const baseline = await call('GET', `/api/me/steam/report?from=${from}&to=${to}`, undefined, token);
    expect(baseline).toMatchObject({ status: 200, body: { status: 'baseline', periodLabel: '近两周', totalMinutes: 360, activeCount: 2, backlogCount: 1 } });
    expect(JSON.stringify(baseline.body)).not.toContain('steam-e2e-key');

    const previous = createSnapshot([
      { appid: 1, name: 'Game A', playtime_forever: 900 },
      { appid: 2, name: 'Game B', playtime_forever: 300 },
    ], `${shiftDate(to, -7)}T12:00:00.000Z`);
    snapshots.get(userId).set(previous.capturedOn, {
      user_id: userId, captured_on: previous.capturedOn, captured_at: previous.capturedAt, game_count: previous.gameCount, games: previous.games,
    });
    const report = await call('GET', `/api/me/steam/report?from=${from}&to=${to}`, undefined, token);
    expect(report).toMatchObject({ status: 200, body: { status: 'ready', totalMinutes: 600, activeCount: 2, gameCount: 3, backlogCount: 1 } });
    expect(report.body.games.map(game => [game.name, game.minutes])).toEqual([['Game A', 300], ['Game B', 300]]);
    expect(report.body.markdown).toContain('Steam 游戏周报');
    const annual = await call('GET', `/api/me/steam/annual?year=${to.slice(0, 4)}`, undefined, token);
    expect(annual).toMatchObject({ status: 200, body: { totalMinutes: 600, activeCount: 2, precision: 'official', source: 'steam_replay', achievements: 3 } });
    expect(annual.body.coverage).toMatchObject({ from: '2026-01-01', to: '2026-12-14', scope: 'steam_replay_year' });
    expect((await call('GET', '/api/me/steam/annual?year=bad', undefined, token)).status).toBe(400);
    expect((await call('GET', `/api/me/steam/report?from=${to}&to=${from}`, undefined, token)).status).toBe(400);
    expect((await call('GET', `/api/me/steam/report?from=2020-01-01&to=${to}`, undefined, token)).status).toBe(400);

    expect((await call('DELETE', '/api/me/steam', undefined, token)).status).toBe(200);
    const status = await call('GET', '/api/me/steam', undefined, token);
    expect(status).toMatchObject({ status: 200, body: { linked: false, link: null, lastCapture: null } });
    expect(rowsFor(userId)).toEqual([]);

    await completeSteamBinding(token);
    expect((await call('POST', '/api/me/steam/refresh', {}, token)).status).toBe(200);
    expect(rowsFor(userId)).toHaveLength(1);
    expect((await call('DELETE', '/api/me', { password: 'correct-horse' }, token)).status).toBe(200);
    expect(users.size).toBe(0);
    expect(links.has(userId)).toBe(false);
    expect(rowsFor(userId)).toEqual([]);
  });
});
