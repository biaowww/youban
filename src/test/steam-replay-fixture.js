export const REPLAY_STEAM_ID = '76561198000000000';

export function makeSteamReplayHtml({ seconds = [3600, 7200], accountId = 39734272 } = {}) {
  const monthly = Array.from({ length: 12 }, (_, month) => ({
    rtime_month: Date.UTC(2026, month, 1) / 1000,
    stats: { total_playtime_seconds: seconds[month] || 0, total_sessions: month + 1 },
    appid: [],
  }));
  const records = [{
    eResult: 1,
    stats: {
      account_id: accountId,
      year: 2026,
      playtime_stats: {
        total_stats: {
          total_sessions: 33,
          windows_playtime_percentagex100: 6000,
          macos_playtime_percentagex100: 2500,
          deck_playtime_percentagex100: 1000,
          controller_playtime_percentagex100: 1250,
        },
        games: [
          { appid: 1, stats: { total_playtime_percentagex100: 7500, total_sessions: 20 }, rtime_first_played: 1767225600 },
          { appid: 2, stats: { total_playtime_percentagex100: 2500, total_sessions: 13 }, rtime_first_played: 1767225600 },
        ],
        months: monthly,
        game_summary: [{ appid: 1, new_this_year: true }, { appid: 2, new_this_year: false }],
        summary_stats: { total_achievements: 3, total_games_with_achievements: 2, total_rare_achievements: 1 },
        tag_stats: { stats: [{ tag_id: 7, tag_weight: 20 }, { tag_id: 8, tag_weight: 10 }] },
        by_numbers: { badges_earned: 2, written_reviews: 1, screenshots_shared: 4 },
      },
    },
  }, { persona_name: 'Test Player', avatar_url: '' },
  { appid: 1, name: 'Game <A> & "One"' }, { appid: 2, name: 'Game B' },
  Object.fromEntries([...Array.from({ length: 20 }, (_, i) => [100 + i, `Tag ${i}`]), ['7', 'Souls-like'], ['8', 'Stealth']])];
  return records.map(record => `\\"data\\":${JSON.stringify(JSON.stringify(record)).slice(1, -1)},\\"dataUpdateCount\\":1`).join('\n')
    + '<p>Steam Replay 2026 includes all of your play time between the first second of January 1 and the last second of December 14 (GMT).</p>';
}
