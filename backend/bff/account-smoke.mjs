import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export async function runAccountSmoke(options = {}) {
  const baseUrl = String(options.baseUrl || process.env.YB_BFF_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '');
  const invite = options.invite || process.env.YB_TEST_INVITE || String(process.env.INVITE_CODES || '').split(',')[0].trim();
  const fetchImpl = options.fetchImpl || fetch;
  const account = options.account || `smoke_${randomBytes(6).toString('hex')}`;
  const password = options.password || `${randomBytes(24).toString('base64url')}Aa1!`;
  const deviceId = options.deviceId || randomUUID();
  const gameId = options.gameId || 'black_myth_wukong';
  assert.match(account, /^smoke_[a-f0-9]{12}$/, '只允许自动生成的隔离测试账号');
  assert.ok(invite, '需要 YB_TEST_INVITE，或服务端 INVITE_CODES');
  const host = new URL(baseUrl).hostname;
  assert.ok(['127.0.0.1', 'localhost', '::1'].includes(host) || process.env.YB_SMOKE_CONFIRM === 'yes', '公网验收需显式设置 YB_SMOKE_CONFIRM=yes');

  let session;
  let deleted = false;
  let failure;
  const stages = [];
  const call = async (method, path, body, { token, device, status = 200 } = {}) => {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(device ? { 'x-yb-device': device } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    const text = await response.text();
    let data;
    try { data = text ? JSON.parse(text) : {}; } catch { throw new Error(`${method} ${path} 返回非 JSON（${response.status}）`); }
    if (response.status !== status) throw new Error(`${method} ${path} 预期 ${status}，实际 ${response.status}：${data.code || data.error || '未知错误'}`);
    return data;
  };
  const chat = async (token) => {
    const response = await fetchImpl(`${baseUrl}/api/companion/${gameId}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: '这是上线前验收。请只用一句中文说明：保持当前进度时，你能怎样帮助我？', pct: 67, guard: true }),
      signal: AbortSignal.timeout(120000),
    });
    assert.equal(response.status, 200, 'AI 对话 HTTP 状态');
    const decoder = new TextDecoder();
    let buffer = '';
    let answer = '';
    let done = null;
    const consume = block => {
      const data = block.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
      if (!data) return;
      const event = JSON.parse(data);
      if (event.error) throw new Error(`AI 对话失败：${event.error}`);
      if (event.delta) answer += event.delta;
      if (event.done) done = event;
    };
    for await (const chunk of response.body) {
      buffer += decoder.decode(chunk, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop();
      blocks.forEach(consume);
    }
    buffer += decoder.decode();
    if (buffer.trim()) consume(buffer);
    assert.ok(done, 'AI SSE 必须正常收尾');
    assert.ok(answer.trim(), 'AI 回答不能为空');
    return done;
  };

  try {
    session = await call('POST', '/api/auth/signup', { account, password, invite, nickname: '内测验收' });
    assert.ok(session.accessToken && session.refreshToken && session.user.id);
    stages.push('register');

    session = await call('POST', '/api/auth/login', { account, password });
    const me = await call('GET', '/api/me', undefined, { token: session.accessToken });
    assert.equal(me.id, session.user.id);
    stages.push('login');

    await call('PUT', `/api/me/progress/${gameId}`, { pct: 23, source: 'manual' }, { token: session.accessToken });
    await call('PUT', `/api/me/progress/${gameId}`, { pct: 67, source: 'manual' }, { token: session.accessToken });
    const progress = await call('GET', '/api/me/progress', undefined, { token: session.accessToken });
    assert.equal(Number(progress.progress.find(row => row.gameId === gameId).pct), 67);
    stages.push('progress');

    await call('PATCH', `/api/companion/${gameId}/profile`, { goals: ['隔离验收目标'] }, { device: deviceId });
    const claim = await call('POST', '/api/me/claim-device', {}, { token: session.accessToken, device: deviceId });
    assert.deepEqual(claim.claimed, [gameId]);
    const before = await call('GET', `/api/companion/${gameId}`, undefined, { token: session.accessToken });
    assert.deepEqual(before.card.goals, ['隔离验收目标']);
    stages.push('claim-device');

    const done = await chat(session.accessToken);
    assert.equal(done.turns, 1);
    const after = await call('GET', `/api/companion/${gameId}`, undefined, { token: session.accessToken });
    assert.equal(after.turns, 1);
    assert.equal(after.messages.length, 2);
    assert.equal(Number(after.messages[0].pct), 67);
    assert.ok(after.messages[1].content.trim());
    stages.push('ai-persistence');

    session = await call('POST', '/api/auth/refresh', { refreshToken: session.refreshToken });
    assert.equal((await call('GET', '/api/me', undefined, { token: session.accessToken })).id, session.user.id);
    stages.push('refresh');

    await call('DELETE', '/api/me', { password: 'definitely-wrong-password' }, { token: session.accessToken, status: 401 });
    await call('GET', '/api/me', undefined, { token: session.accessToken });
    stages.push('delete-password-guard');
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    if (session && !deleted) {
      try {
        const current = await call('POST', '/api/auth/login', { account, password });
        await call('DELETE', '/api/me', { password }, { token: current.accessToken });
        deleted = true;
        await call('POST', '/api/auth/login', { account, password }, { status: 401 });
        stages.push('delete-and-cleanup');
      } catch (error) {
        if (!failure) throw error;
        console.error(`隔离测试账号 ${account} 自动清理失败：${error.message}`);
      }
    }
  }
  return { account, stages };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await runAccountSmoke();
    console.log(`PASS ${result.stages.join(' → ')}`);
    console.log(`隔离测试账号 ${result.account} 已删除，未使用任何个人账号。`);
  } catch (error) {
    console.error(`FAIL ${error.message}`);
    process.exitCode = 1;
  }
}
