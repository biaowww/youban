import { describe, it, expect } from 'vitest';
import poster from '../renderer/annual-poster.js';

const report = (overrides = {}) => ({
  year: 2026,
  status: 'partial',
  precision: 'estimated',
  totalMinutes: 19620,
  activeCount: 1,
  newProjectCount: 1,
  games: [{ appId: '2358720', name: '游戏 <A & B> "试玩"', minutes: 4860 }],
  monthly: Array.from({ length: 12 }, (_, index) => ({ month: index + 1, minutes: index === 5 ? 4860 : null })),
  topMonth: { month: 6, minutes: 4860 },
  coverage: { from: '2026-06-01', to: '2026-06-02', snapshotCount: 2 },
  summary: '真实 <记录> & 值得珍藏。',
  ...overrides,
});

describe('年度海报 SVG', () => {
  it('固定导出 1080 × 1440 并转义游戏名与文案', () => {
    const svg = poster.render(report());
    expect(svg).toContain('width="1080" height="1440"');
    expect(svg).toContain('viewBox="0 0 1080 1440"');
    expect(svg).toContain('游戏 &lt;A &amp; B&gt; &quot;试玩&quot;');
    expect(svg).toContain('真实 &lt;记录&gt; &amp; 值得珍藏。');
    expect(svg).not.toContain('游戏 <A & B>');
    expect(poster.render(report(), {}, { page: 1 })).toContain('区间均摊估算');
    expect(poster.coverUrl('2358720')).toBe('https://cdn.cloudflare.steamstatic.com/steam/apps/2358720/header.jpg');
  });

  it('封面不可用时保留排版降级，不输出损坏的外链图片', () => {
    const svg = poster.render(report(), {});
    expect(svg).not.toContain('<image ');
    expect(svg).toContain('>01</text>');
    expect(svg).toContain('81.0 小时');
    expect(poster.coverUrl('not-an-app-id')).toBe('');
  });

  it('只有显式演示报告会带演示标记，真实缺省月份显示为未记录', () => {
    expect(poster.render(report({ demo: true }))).toContain('设计演示数据');
    const empty = poster.render(report({ games: [], monthly: null, totalMinutes: 0, activeCount: 0, newProjectCount: 0, precision: 'exact' }), {}, { page: 1 });
    expect(empty).not.toContain('设计演示数据');
    expect(empty).not.toContain('<image ');
    expect(empty).toContain('12月');
    expect(empty).toContain('快照差值');
  });

  it('三页海报与三套品牌配色都可导出', () => {
    const official = report({ source: 'steam_replay', precision: 'official', achievements: 679, rareAchievements: 56, achievementGames: 50, badges: 25, totalSessions: 491, platforms: { windows: 78.2, mac: 15.95, deck: 5.84, controller: 12.73 }, tags: [{ name: 'Souls-like', weight: 19.9 }] });
    for (let page = 0; page < 3; page++) {
      for (const palette of ['gold', 'clay', 'jade']) {
        const svg = poster.render(official, {}, { page, palette });
        expect(svg).toContain('width="1080" height="1440"');
        expect(svg).toContain(poster.palettes[palette].accent);
      }
    }
    expect(poster.render(official, {}, { page: 1, palette: 'clay' })).toContain('月度节奏');
    expect(poster.render(official, {}, { page: 2, palette: 'jade' })).toContain('679');
    expect(poster.render(official, {}, { page: 2, palette: 'jade' })).toContain('Souls-like');
  });
});
