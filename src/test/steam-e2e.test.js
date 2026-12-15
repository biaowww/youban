import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { jwtSign } from '../../backend/bff/lib/jwt.mjs';
import { createSnapshot, shiftDate } from '../../backend/bff/lib/playtime.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SECRET = 'steam-e2e-secret-at-least-32-chars-000';
const users = new Map();
const links = new Map();
const snapshots = new Map();
let fake;
let bff;
let fakePort;
let bffPort;
let base;
let log = '';

const readBody = async req => {
  let text = '';
  for await (const chunk of req) text += chunk;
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
    if (url.pathname === '/IPlayerService/GetOwnedGames/v1/') {
      if (url.searchParams.get('key') !== 'steam-e2e-key') return send(res, 403, {});
      return send(res, 200, { response: { games: currentGames } });
    }
    if (url.pathname === '/rest/v1/user_platform_links') {
      const userId = url.searchParams.get('user_id')?.slice(3);
      if (req.method === 'GET') return send(res, 200, links.has(userId) ? [links.get(userId)] : []);
      if (req.method === 'POST') {
        links.set(body.user_id, { platform_uid: body.platform_uid, linked_at: '2026-12-15T00:00:00.000Z' });
        return send(res, 201, [{ platform_uid: body.platform_uid, linked_at: '2026-12-15T00:00:00.000Z' }]);
      }
      if (req.method === 'DELETE') { links.delete(userId); return send(res, 204); }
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
      STEAM_API_BASE: `http://127.0.0.1:${fakePort}`, STEAM_REFRESH_COOLDOWN_SECONDS: '0' },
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

describe('Steam 周报 · 真实 BFF 端到端', () => {
  it('注册 → 绑定 → 采集 → 基线与精确周报 → 解绑清理', async () => {
    const signup = await call('POST', '/api/auth/signup', { account: 'steam_e2e', password: 'correct-horse', invite: 'YB-E2E' });
    expect(signup.status).toBe(200);
    const token = signup.body.accessToken;
    const userId = signup.body.user.id;

    expect((await call('PUT', '/api/me/steam', { steamId: 'bad' }, token)).status).toBe(400);
    const linked = await call('PUT', '/api/me/steam', { steamId: '76561190000000001' }, token);
    expect(linked).toMatchObject({ status: 200, body: { linked: true, link: { steamId: '76561190000000001' } } });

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
    expect((await call('GET', `/api/me/steam/report?from=${to}&to=${from}`, undefined, token)).status).toBe(400);
    expect((await call('GET', `/api/me/steam/report?from=2020-01-01&to=${to}`, undefined, token)).status).toBe(400);

    expect((await call('DELETE', '/api/me/steam', undefined, token)).status).toBe(200);
    const status = await call('GET', '/api/me/steam', undefined, token);
    expect(status).toMatchObject({ status: 200, body: { linked: false, link: null, lastCapture: null } });
    expect(rowsFor(userId)).toEqual([]);

    await call('PUT', '/api/me/steam', { steamId: '76561190000000001' }, token);
    expect((await call('POST', '/api/me/steam/refresh', {}, token)).status).toBe(200);
    expect(rowsFor(userId)).toHaveLength(1);
    expect((await call('DELETE', '/api/me', { password: 'correct-horse' }, token)).status).toBe(200);
    expect(users.size).toBe(0);
    expect(links.has(userId)).toBe(false);
    expect(rowsFor(userId)).toEqual([]);
  });
});
