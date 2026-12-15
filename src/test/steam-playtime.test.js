import { describe, it, expect, vi } from 'vitest';
import {
  buildPlaytimeReport, createSnapshot, dateInZone, hoursOf, normalizeOwnedGames,
  requireDate, requireSteamId, shiftDate, SteamPlaytimeError,
} from '../../backend/bff/lib/playtime.mjs';
import { createMemorySteamStore } from '../../backend/bff/lib/steamStore.mjs';
import { createSteamApi } from '../../backend/bff/lib/steamApi.mjs';
import { collectSteamSnapshots } from '../../backend/bff/collect-steam.mjs';

const game = (name, total, recent = 0, lastPlayed = 0) => ({ name, playtime_forever: total, playtime_2weeks: recent, rtime_last_played: lastPlayed });
const snapshot = (date, games) => createSnapshot(games, `${date}T12:00:00.000Z`);

describe('Steam 时长 · 输入与快照', () => {
  it('只接受合法 SteamID64 与真实日期', () => {
    expect(requireSteamId(' 76561190000000001 ')).toBe('76561190000000001');
    for (const bad of ['', '123', '7656119000000000a', '86561190000000001']) expect(() => requireSteamId(bad)).toThrow(SteamPlaytimeError);
    expect(shiftDate('2026-12-15', -6)).toBe('2026-12-09');
    expect(requireDate('2026-02-28')).toBe('2026-02-28');
    for (const bad of ['2026-02-30', '2026-2-3', 'junk']) expect(() => requireDate(bad)).toThrow(SteamPlaytimeError);
  });

  it('按配置时区生成每日快照，统一字段与非负分钟', () => {
    const s = createSnapshot([{ appid: 10, ...game('A', 120, 30, 1800000000) }, { appid: 20, ...game('B', -5, -2) }], '2026-12-15T16:30:00.000Z');
    expect(s.capturedOn).toBe('2026-12-16');
    expect(s.gameCount).toBe(2);
    expect(s.games['10']).toMatchObject({ name: 'A', playtimeForeverMin: 120, playtime2weeksMin: 30 });
    expect(s.games['20'].playtimeForeverMin).toBe(0);
    expect(dateInZone(new Date('2026-12-15T16:30:00.000Z'))).toBe('2026-12-16');
    expect(hoursOf(90)).toBe(1.5);
  });

  it('再次归一化时保留 lastPlayedAt', () => {
    const rows = normalizeOwnedGames([{ appid: 10, ...game('A', 120) }]);
    rows['10'].lastPlayedAt = '2026-12-15T01:00:00.000Z';
    const s = snapshot('2026-12-15', []);
    s.games = rows;
    const report = buildPlaytimeReport([s], { from: '2026-12-09', to: '2026-12-15' });
    expect(report.capturedAt).toBe('2026-12-15T12:00:00.000Z');
  });
});

describe('Steam 时长 · 区间报告', () => {
  it('首份快照显示官方近两周基线，不冒充本周', () => {
    const report = buildPlaytimeReport([
      snapshot('2026-12-15', [{ appid: 1, ...game('A', 600, 180) }, { appid: 2, ...game('B', 300, 0) }]),
    ], { from: '2026-12-09', to: '2026-12-15' });
    expect(report).toMatchObject({ status: 'baseline', periodLabel: '近两周', totalMinutes: 180, activeCount: 1 });
    expect(report.games[0]).toMatchObject({ name: 'A', minutes: 180, totalMinutes: 600 });
    expect(report.summary).toContain('不冒充本周精确值');
    expect(report.markdown).toContain('近两周');
    expect(report.markdown).toContain(report.summary);
  });

  it('区间内只有较晚快照时可算差值，并明确标注覆盖不完整', () => {
    const report = buildPlaytimeReport([
      snapshot('2026-12-10', [{ appid: 1, ...game('A', 600) }]),
      snapshot('2026-12-15', [{ appid: 1, ...game('A', 900) }]),
    ], { from: '2026-12-09', to: '2026-12-15' });
    expect(report).toMatchObject({ status: 'partial', totalMinutes: 300, activeCount: 1 });
    expect(report.coverage).toMatchObject({ from: '2026-12-10', to: '2026-12-15', partial: true });
    expect(report.summary).toContain('区间前段未计入');
  });

  it('计算游戏分布、新入库、待开封、趋势与上一周期环比', () => {
    const report = buildPlaytimeReport([
      snapshot('2026-12-01', [{ appid: 1, ...game('A', 600) }]),
      snapshot('2026-12-08', [{ appid: 1, ...game('A', 900) }, { appid: 2, ...game('B', 0) }]),
      snapshot('2026-12-12', [{ appid: 1, ...game('A', 1020) }, { appid: 2, ...game('B', 60) }]),
      snapshot('2026-12-15', [{ appid: 1, ...game('A', 1200) }, { appid: 2, ...game('B', 120) }, { appid: 3, ...game('C', 0) }]),
    ], { from: '2026-12-09', to: '2026-12-15' });
    expect(report).toMatchObject({ status: 'ready', totalMinutes: 420, activeCount: 2, gameCount: 3, backlogCount: 1 });
    expect(report.games.map(g => [g.name, g.minutes])).toEqual([['A', 300], ['B', 120]]);
    expect(report.newGames).toEqual(['C']);
    expect(report.trend).toEqual([
      { from: '2026-12-08', to: '2026-12-12', days: 4, minutes: 180 },
      { from: '2026-12-12', to: '2026-12-15', days: 3, minutes: 240 },
    ]);
    expect(report.comparison).toMatchObject({ totalMinutes: 300 });
    expect(report.summary).toContain('增加 2 小时');
    expect(report.markdown).toContain('《C》');
    expect(report.markdown).toContain(report.summary);
  });

  it('Steam 累计时长向下修正时不产生负时长', () => {
    const report = buildPlaytimeReport([
      snapshot('2026-12-08', [{ appid: 1, ...game('A', 900) }]),
      snapshot('2026-12-15', [{ appid: 1, ...game('A', 600) }, { appid: 2, ...game('B', 60) }]),
    ], { from: '2026-12-09', to: '2026-12-15' });
    expect(report.totalMinutes).toBe(60);
    expect(report.games).toHaveLength(1);
    expect(report.games[0].name).toBe('B');
  });

  it('结束日之后的数据不混入；没有任何快照时给空状态', () => {
    const snapshots = [snapshot('2026-12-16', [{ appid: 1, ...game('A', 600, 60) }])];
    const report = buildPlaytimeReport(snapshots, { from: '2026-12-09', to: '2026-12-15' });
    expect(report).toMatchObject({ status: 'empty', totalMinutes: 0, capturedAt: null, games: [] });
    expect(report.summary).toContain('还没有');
  });
});

describe('Steam 时长 · 存储', () => {
  it('按用户隔离；列表带区间前基线；解绑同时删快照', async () => {
    const store = createMemorySteamStore();
    await store.upsertLink('u1', '76561190000000001');
    await store.upsertLink('u2', '76561190000000002');
    await store.saveSnapshot('u1', snapshot('2026-12-08', [{ appid: 1, ...game('A', 600) }]));
    await store.saveSnapshot('u1', snapshot('2026-12-15', [{ appid: 1, ...game('A', 900) }]));
    await store.saveSnapshot('u2', snapshot('2026-12-15', [{ appid: 2, ...game('B', 300) }]));
    expect((await store.listSnapshots('u1', { from: '2026-12-09', to: '2026-12-15' })).map(s => s.capturedOn)).toEqual(['2026-12-08', '2026-12-15']);
    expect((await store.listSnapshots('u2')).map(s => s.capturedOn)).toEqual(['2026-12-15']);
    expect((await store.listLinks()).map(l => l.userId)).toEqual(['u1', 'u2']);
    await store.deleteLink('u1');
    expect(await store.getLink('u1')).toBeNull();
    expect(await store.listSnapshots('u1')).toEqual([]);
    expect(await store.getLink('u2')).not.toBeNull();
  });
});

describe('Steam 时长 · Web API', () => {
  const response = (status, body) => ({ ok: status < 300, status, json: async () => body });
  it('读取公开游戏库；Key 只在服务端请求中', async () => {
    const calls = [];
    const api = createSteamApi({ apiKey: 'SECRET-STEAM-KEY', fetchImpl: async url => {
      calls.push(url);
      return response(200, { response: { games: [{ appid: 1, name: 'A', playtime_forever: 60 }] } });
    }, retries: 0 });
    const rows = await api.ownedGames('76561190000000001');
    expect(rows).toHaveLength(1);
    expect(calls[0]).toContain('SECRET-STEAM-KEY');
    expect(calls[0]).toContain('include_played_free_games=1');
  });
  it('私密或空库不会覆盖成空快照；错误不泄 Key', async () => {
    const api = createSteamApi({ apiKey: 'SECRET-STEAM-KEY', fetchImpl: async () => response(200, { response: { games: [] } }), retries: 0 });
    await expect(api.ownedGames('76561190000000001')).rejects.toMatchObject({ code: 'steam_library_empty_or_private', status: 502 });
    await expect(api.ownedGames('76561190000000001')).rejects.not.toThrow(/SECRET-STEAM-KEY/);
  });
  it('未配置 Key 明确回 503，不发请求', async () => {
    let called = false;
    const api = createSteamApi({ apiKey: '', fetchImpl: async () => { called = true; } });
    await expect(api.ownedGames('76561190000000001')).rejects.toMatchObject({ code: 'steam_key_missing', status: 503 });
    expect(called).toBe(false);
  });
});


describe('Steam 时长 · 每日采集器', () => {
  it('逐账号保存快照，单账号失败不阻断其它账号', async () => {
    const store = createMemorySteamStore();
    await store.upsertLink('u1', '76561190000000001');
    await store.upsertLink('u2', '76561190000000002');
    const api = { ownedGames: async steamId => {
      if (steamId.endsWith('2')) throw new SteamPlaytimeError('steam_network', 'offline', 502);
      return [{ appid: 1, ...game('A', 600, 60) }];
    } };
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const result = await collectSteamSnapshots({ store, api, intervalMs: 0 });
      expect(result).toEqual({ total: 2, succeeded: 1, failed: 1 });
      expect((await store.listSnapshots('u1'))).toHaveLength(1);
      expect((await store.listSnapshots('u2'))).toHaveLength(0);
    } finally { log.mockRestore(); warn.mockRestore(); }
  });
});
