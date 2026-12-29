import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import content from '../renderer/content.js';
import validator from '../scripts/validate-games.js';

const original = validator.loadGameFiles()[0].game;
const clone = value => JSON.parse(JSON.stringify(value));
const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const memoryStorage = () => {
  const values = new Map();
  return { values, getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, String(value)) };
};
const manifest = hash => ({ games: [{ id: original.id, hash }] });

describe('游戏内容 · 在线更新与离线缓存', () => {
  it('按哈希更新，第二次不重复下载，断网时使用最后可用缓存', async () => {
    const storage = memoryStorage();
    const remote = { ...clone(original), short: '在线修订版' };
    let documentCalls = 0;
    const fetchImpl = async url => {
      if (url.endsWith('/api/content/manifest')) return response(manifest('0123456789abcdef'));
      documentCalls += 1;
      return response(remote);
    };
    const first = await content.refresh([original], { storage, baseUrl: 'https://content.test', fetchImpl });
    expect(first.games[0].short).toBe('在线修订版');
    expect(first.updated).toBe(true);
    expect(documentCalls).toBe(1);

    const second = await content.refresh([original], { storage, baseUrl: 'https://content.test', fetchImpl });
    expect(second.games[0].short).toBe('在线修订版');
    expect(second.updated).toBe(false);
    expect(documentCalls).toBe(1);

    const offline = await content.refresh([original], { storage, fetchImpl: async () => { throw new Error('offline'); } });
    expect(offline).toMatchObject({ updated: false, source: 'cache' });
    expect(offline.games[0].short).toBe('在线修订版');
    expect(content.cached([], { storage })[0].short).toBe('在线修订版');
  });

  it('拒绝错 ID / 损坏文档，不污染已有缓存', async () => {
    const storage = memoryStorage();
    const remote = { ...clone(original), short: '可靠版本' };
    await content.refresh([original], { storage, fetchImpl: async url => response(url.endsWith('/manifest') ? manifest('0123456789abcdef') : remote) });
    const result = await content.refresh([original], {
      storage,
      fetchImpl: async url => response(url.endsWith('/manifest') ? manifest('fedcba9876543210') : { id: 'another_game' }),
    });
    expect(result.games[0].short).toBe('可靠版本');
    expect(result.updated).toBe(false);
    expect(JSON.parse(storage.getItem('yb_content_hashes_v1'))[original.id]).toBe('0123456789abcdef');
  });

  it('重复清单、超时和禁用存储都回退到可用内容', async () => {
    const storage = memoryStorage();
    const duplicate = { games: [{ id: original.id, hash: '0123456789abcdef' }, { id: original.id, hash: '0123456789abcdef' }] };
    expect((await content.refresh([original], { storage, fetchImpl: async () => response(duplicate) })).games).toEqual([original]);
    const timedOut = await content.refresh([original], {
      storage, timeoutMs: 5,
      fetchImpl: (url, { signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
    });
    expect(timedOut).toMatchObject({ updated: false, source: 'cache' });
    expect(timedOut.games).toEqual([original]);
    const disabled = { getItem() { throw new Error('disabled'); }, setItem() { throw new Error('disabled'); } };
    expect(content.cached([original], { storage: disabled })).toEqual([original]);
    expect((await content.refresh([original], { storage: disabled, fetchImpl: async () => { throw new Error('offline'); } })).games).toEqual([original]);
  });

  it('真实 Root 先启动，再把在线内容刷新进应用', async () => {
    const dom = new JSDOM('<div id="host"></div>', { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
    win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    win.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    win.__YB_NO_AUTOMOUNT__ = true;
    win.__YB_BFF__ = 'https://content.test';
    win.__YB_RAW__ = [{ ...clone(original), short: '内嵌版本' }];
    win.localStorage.setItem('yb_progress', JSON.stringify({ [original.id]: 37 }));
    win.fetch = async url => response(url.endsWith('/manifest')
      ? manifest('0123456789abcdef')
      : { ...clone(original), short: '在线版本' });
    const inject = file => {
      const script = win.document.createElement('script');
      script.textContent = readFileSync(new URL(`../renderer/${file}`, import.meta.url), 'utf8');
      win.document.body.appendChild(script);
    };
    for (const file of ['vendor/react.min.js', 'vendor/react-dom.min.js', 'adapt.js', 'content.js', 'dist/components.js', 'annual-poster.js', 'dist/annual.js', 'dist/steam-playtime.js', 'dist/screens.js', 'dist/app.js']) inject(file);
    const root = win.ReactDOM.createRoot(win.document.getElementById('host'));
    win.ReactDOM.flushSync(() => root.render(win.React.createElement(win.Root)));
    await vi.waitFor(() => {
      if (!win.YB || win.YB.games[0].short !== '在线版本' || win.YB.games[0].currentPct !== 37) throw new Error('等待在线内容刷新');
    });
    expect(win.document.getElementById('host').textContent).toContain('游伴');
    expect(win.localStorage.getItem(`yb_content_game_v1_${original.id}`)).toContain('在线版本');
    win.ReactDOM.flushSync(() => root.unmount());
    win.close();
  });
});
