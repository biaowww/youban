import { describe, it, expect } from 'vitest';
import { buildAnnualReport } from '../../backend/bff/lib/annual.mjs';
import { createSnapshot } from '../../backend/bff/lib/playtime.mjs';

const game = (name, total) => ({ name, playtime_forever: total, playtime_2weeks: 0, rtime_last_played: 0 });
const snap = (date, games) => createSnapshot(games, `${date}T12:00:00.000Z`);

describe('Steam 年度旅程', () => {
  it('没有或只有一份快照时不伪造年度时长', () => {
    const empty = buildAnnualReport([], { year: 2026, today: '2026-12-26' });
    expect(empty).toMatchObject({ status: 'partial', totalMinutes: 0, activeCount: 0, coverage: { intervalCount: 0 } });
    const one = buildAnnualReport([snap('2026-12-26', [{ appid: 1, ...game('A', 6000) }])], { year: 2026, today: '2026-12-26' });
    expect(one).toMatchObject({ totalMinutes: 0, activeCount: 0, gameCount: 1, totalLibraryMinutes: 6000, coverage: { intervalCount: 0 } });
    expect(one.summary).toContain('不会用库存累计冒充今年时长');
    expect(one.monthly.every(month => month.minutes === null)).toBe(true);
  });

  it('逐日快照生成精确项目分布与月度时长', () => {
    const report = buildAnnualReport([
      snap('2026-06-01', [{ appid: 1, ...game('A', 600) }]),
      snap('2026-06-02', [{ appid: 1, ...game('A', 900) }, { appid: 2, ...game('B', 120) }]),
      snap('2026-06-03', [{ appid: 1, ...game('A', 960) }, { appid: 2, ...game('B', 120) }]),
    ], { year: 2026, today: '2026-12-26' });
    expect(report).toMatchObject({ totalMinutes: 480, activeCount: 2, precision: 'exact', newProjectCount: 1 });
    expect(report.games.map(game => [game.name, game.minutes])).toEqual([['A', 360], ['B', 120]]);
    expect(report.monthly[5]).toMatchObject({ month: 6, minutes: 480, estimated: false });
    expect(report.monthly[0].minutes).toBeNull();
  });

  it('跨月采集区间按天均摊并明确标记估算', () => {
    const report = buildAnnualReport([
      snap('2026-06-28', [{ appid: 1, ...game('A', 0) }]),
      snap('2026-07-05', [{ appid: 1, ...game('A', 420) }]),
    ], { year: 2026, today: '2026-12-26' });
    expect(report.totalMinutes).toBe(420);
    expect(report.precision).toBe('estimated');
    expect(report.monthly[5]).toMatchObject({ minutes: 180, estimated: true });
    expect(report.monthly[6]).toMatchObject({ minutes: 240, estimated: true });
    expect(report.summary).toContain('均摊估算');
  });

  it('跨年区间只计入当年覆盖比例，不把去年时长全算进来', () => {
    const report = buildAnnualReport([
      snap('2025-12-25', [{ appid: 1, ...game('A', 0) }]),
      snap('2026-01-08', [{ appid: 1, ...game('A', 840) }]),
      snap('2026-01-09', [{ appid: 1, ...game('A', 900) }]),
    ], { year: 2026, today: '2026-12-26' });
    expect(report.totalMinutes).toBe(480);
    expect(report.monthly[0].minutes).toBe(480);
    expect(report.precision).toBe('estimated');
  });

  it('当前年度不计入今天之后的快照', () => {
    const report = buildAnnualReport([
      snap('2026-12-25', [{ appid: 1, ...game('A', 0) }]),
      snap('2026-12-26', [{ appid: 1, ...game('A', 600) }]),
      snap('2026-12-27', [{ appid: 1, ...game('A', 1200) }]),
    ], { year: 2026, today: '2026-12-26' });
    expect(report.totalMinutes).toBe(600);
    expect(report.coverage.to).toBe('2026-12-26');
  });

  it('兼容旧采集器 snake_case 快照并处理时长向下修正', () => {
    const legacy = (date, total) => ({ date, captured_at: `${date}T12:00:00.000Z`, game_count: 1, games: { 1: { name: 'A', playtime_forever: total, playtime_2weeks: 0, rtime_last_played: 0 } } });
    const report = buildAnnualReport([
      legacy('2026-06-01', 900),
      legacy('2026-06-08', 600),
      legacy('2026-06-15', 1020),
    ], { year: 2026, today: '2026-12-26' });
    expect(report.totalMinutes).toBe(420);
    expect(report.games).toHaveLength(1);
    expect(report.games[0]).toMatchObject({ name: 'A', minutes: 420 });
  });
});
