import { describe, it, expect } from 'vitest';
import { buildSteamReplayReport, createSteamReplay, parseSteamReplayRecords } from '../../backend/bff/lib/steamReplay.mjs';
import { makeSteamReplayHtml, REPLAY_STEAM_ID } from './steam-replay-fixture.js';

const html = makeSteamReplayHtml();

describe('Steam Replay 官方年度数据', () => {
  it('从真实页面查询结构中只提取年度记录并解析真实月度秒数', () => {
    expect(parseSteamReplayRecords(html).length).toBe(5);
    const report = buildSteamReplayReport(html, { steamId: REPLAY_STEAM_ID, year: 2026 });
    expect(report).toMatchObject({
      year: 2026, status: 'ready', precision: 'official', source: 'steam_replay',
      totalSeconds: 10800, totalMinutes: 180, activeCount: 2, newProjectCount: 1,
      achievements: 3, rareAchievements: 1, badges: 2, totalSessions: 33,
      topMonth: { month: 2, seconds: 7200, minutes: 120 },
      coverage: { from: '2026-01-01', to: '2026-12-14', scope: 'steam_replay_year' },
      platforms: { windows: 60, mac: 25, deck: 10, controller: 12.5 },
    });
    expect(report.games.map(game => [game.name, game.sharePercent])).toEqual([['Game <A> & "One"', 75], ['Game B', 25]]);
    expect(report.tags.map(tag => tag.name)).toEqual(['Souls-like', 'Stealth']);
    expect(report.summary).toContain('3.0 小时');
    expect(report.monthly.every(month => Number.isInteger(month.seconds))).toBe(true);
  });

  it('拒绝把其他账号的 Replay 归给当前绑定账号', () => {
    expect(() => buildSteamReplayReport(makeSteamReplayHtml({ accountId: 1 }), { steamId: REPLAY_STEAM_ID, year: 2026 }))
      .toThrow(expect.objectContaining({ code: 'steam_replay_mismatch' }));
    expect(() => buildSteamReplayReport('<html></html>', { steamId: REPLAY_STEAM_ID, year: 2026 }))
      .toThrow(expect.objectContaining({ code: 'steam_replay_unavailable' }));
  });

  it('从官方 Replay 地址读取，不需要把 Web API Key 放进 URL', async () => {
    let requested = '';
    const replay = createSteamReplay({ fetchImpl: async url => {
      requested = url;
      return new Response(html, { status: 200 });
    } });
    const report = await replay.annual(REPLAY_STEAM_ID, 2026);
    expect(requested).toBe(`https://store.steampowered.com/replay/${REPLAY_STEAM_ID}/2026`);
    expect(requested).not.toContain('key=');
    expect(report.player.name).toBe('Test Player');
  });

  it('瞬时网络失败会自动进行有限重试', async () => {
    let calls = 0;
    const replay = createSteamReplay({ fetchImpl: async () => {
      calls++;
      if (calls === 1) throw new Error('temporary network failure');
      return new Response(html, { status: 200 });
    } });
    const report = await replay.annual(REPLAY_STEAM_ID, 2026);
    expect(calls).toBe(2);
    expect(report.source).toBe('steam_replay');
  });

  it('Replay 未生成时如实返回错误，不退回片段数据', async () => {
    const replay = createSteamReplay({ fetchImpl: async () => new Response('', { status: 404 }) });
    await expect(replay.annual(REPLAY_STEAM_ID, 2026)).rejects.toMatchObject({ code: 'steam_replay_not_found', status: 404 });
  });
});
