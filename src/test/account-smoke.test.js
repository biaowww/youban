import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { jwtSign } from '../../backend/bff/lib/jwt.mjs';
import { runAccountSmoke } from '../../backend/bff/account-smoke.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SECRET = 'account-smoke-secret-at-least-32-chars-000';
const users = new Map();
let authServer;
let bff;
let base;
let dataDir;
let output = '';

const freePort = async () => {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
};
const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(status === 204 ? '' : JSON.stringify(body));
};

beforeAll(async () => {
  dataDir = await mkdtemp(path.join(os.tmpdir(), 'youban-account-smoke-'));
  authServer = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    let body = {};
    for await (const chunk of req) body = JSON.parse(chunk);
    if (req.method === 'POST' && url.pathname === '/auth/v1/admin/users') {
      const id = `uid-${body.email}`;
      users.set(body.email, { id, email: body.email, password: body.password, metadata: body.user_metadata });
      return send(res, 200, { id, email: body.email });
    }
    if (req.method === 'POST' && url.pathname === '/auth/v1/token') {
      const user = url.searchParams.get('grant_type') === 'refresh_token'
        ? [...users.values()].find(item => `refresh-${item.id}` === body.refresh_token)
        : users.get(body.email);
      if (!user || (body.password !== undefined && user.password !== body.password)) return send(res, 400, { error_description: 'Invalid login credentials' });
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
    return send(res, 500, { error: `Unhandled ${req.method} ${url.pathname}` });
  });
  await new Promise(resolve => authServer.listen(0, '127.0.0.1', resolve));
  const authPort = authServer.address().port;
  const bffPort = await freePort();
  base = `http://127.0.0.1:${bffPort}`;
  bff = spawn(process.execPath, ['server.mjs'], {
    cwd: path.join(ROOT, 'backend', 'bff'),
    env: {
      ...process.env, PORT: String(bffPort), PROVIDER: 'mock', COMPANION_STORE: 'file', COMPANION_DATA_DIR: dataDir,
      SUPABASE_URL: `http://127.0.0.1:${authPort}`, SERVICE_ROLE_KEY: 'service-smoke', ANON_KEY: 'anon-smoke',
      JWT_SECRET: SECRET, INVITE_CODES: 'YB-SMOKE', STEAM_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  bff.stdout.on('data', chunk => { output += chunk; });
  bff.stderr.on('data', chunk => { output += chunk; });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${base}/health`)).ok) return; } catch { /* 等待服务就绪 */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`BFF failed to start: ${output}`);
}, 15000);

afterAll(async () => {
  if (bff) bff.kill('SIGTERM');
  if (authServer) await new Promise(resolve => authServer.close(resolve));
  if (dataDir) await rm(dataDir, { recursive: true, force: true });
});

describe('隔离账号 · 完整生命周期', () => {
  it('注册、登录、进度、游客认领、AI 持久化、续期与删除全部闭环', async () => {
    const result = await runAccountSmoke({ baseUrl: base, invite: 'YB-SMOKE' });
    expect(result.stages).toEqual([
      'register', 'login', 'progress', 'claim-device', 'ai-persistence', 'refresh',
      'delete-password-guard', 'delete-and-cleanup',
    ]);
    expect(users.size).toBe(0);
    expect(output).not.toContain('YB-SMOKE');
  }, 20000);
});
