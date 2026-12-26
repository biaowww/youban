import { requireSteamId, SteamPlaytimeError } from './playtime.mjs';

const ACCOUNT_BASE = 76561197960265728n;
const RECORD_START = '\\"data\\":';
const RECORD_END = '},\\"dataUpdateCount';
const hours = seconds => (Math.round(Number(seconds || 0) / 36) / 100).toFixed(1);
const percent = value => Number(value || 0) / 100;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function decodeRecord(raw) {
  return JSON.parse(JSON.parse(`"${raw.replace(/\r/g, '\\r').replace(/\n/g, '\\n')}"`));
}

export function parseSteamReplayRecords(html) {
  const records = [];
  let offset = 0;
  while (offset < html.length) {
    const start = html.indexOf(RECORD_START, offset);
    if (start < 0) break;
    const end = html.indexOf(RECORD_END, start);
    if (end < 0) break;
    const nestedStart = html.indexOf(RECORD_START, start + RECORD_START.length);
    if (nestedStart >= 0 && nestedStart < end) {
      offset = start + RECORD_START.length;
      continue;
    }
    const open = html.indexOf('{', start);
    offset = end + RECORD_END.length;
    if (open < 0 || open > end) continue;
    try { records.push(decodeRecord(html.slice(open, end + 1))); } catch { /* 非年度查询记录由后面的年度结构校验拦截 */ }
  }
  return records;
}

function requireReplayStats(html, steamId, year) {
  const records = parseSteamReplayRecords(html);
  const payload = records.find(record => record?.stats?.playtime_stats);
  const stats = payload?.stats;
  if (!stats || payload.eResult !== 1) {
    throw new SteamPlaytimeError('steam_replay_unavailable', 'Steam Replay 尚未生成或暂未公开；不会用快照片段冒充全年', 502);
  }
  const actualSteamId = String(ACCOUNT_BASE + BigInt(stats.account_id || 0));
  if (actualSteamId !== steamId || Number(stats.year) !== year) {
    throw new SteamPlaytimeError('steam_replay_mismatch', 'Steam Replay 与当前绑定账号或年度不一致', 502);
  }
  return { records, stats };
}

export function buildSteamReplayReport(html, { steamId: rawSteamId, year: rawYear }) {
  const steamId = requireSteamId(rawSteamId);
  const year = Number(rawYear);
  const { records, stats } = requireReplayStats(html, steamId, year);
  const data = stats.playtime_stats;
  const details = new Map();
  const tagNames = new Map();
  let player = null;
  for (const record of records) {
    if (record.persona_name) player = { name: record.persona_name, avatarUrl: record.avatar_url || '' };
    const appId = Number(record.appid || record.id || 0);
    if (appId > 0 && record.name) details.set(String(appId), record.name);
    const keys = Object.keys(record);
    if (keys.length > 20 && keys.every(key => /^\d+$/.test(key) && typeof record[key] === 'string')) {
      for (const [id, name] of Object.entries(record)) tagNames.set(id, name);
    }
  }
  const months = Array.from({ length: 12 }, (_, index) => {
    const source = (data.months || []).find(month => new Date(Number(month.rtime_month) * 1000).getUTCMonth() === index);
    const seconds = Number(source?.stats?.total_playtime_seconds || 0);
    return { month: index + 1, seconds, minutes: Math.round(seconds / 60), sessions: Number(source?.stats?.total_sessions || 0) };
  });
  const totalSeconds = months.reduce((sum, month) => sum + month.seconds, 0);
  const totalMinutes = Math.round(totalSeconds / 60);
  const games = (data.games || []).map(game => {
    const appId = String(game.appid);
    const sharePercent = percent(game.stats?.total_playtime_percentagex100);
    return {
      appId,
      name: details.get(appId) || `Steam App ${appId}`,
      sharePercent,
      sessions: Number(game.stats?.total_sessions || 0),
      firstPlayedAt: game.rtime_first_played ? new Date(Number(game.rtime_first_played) * 1000).toISOString() : null,
    };
  }).sort((a, b) => b.sharePercent - a.sharePercent);
  const summaryStats = data.summary_stats || {};
  const byNumbers = data.by_numbers || {};
  const totals = data.total_stats || {};
  const topMonth = months.reduce((best, month) => month.seconds > (best?.seconds || 0) ? month : best, null);
  const tags = (data.tag_stats?.stats || []).slice().sort((a, b) => b.tag_weight - a.tag_weight).slice(0, 6)
    .map(tag => ({ id: String(tag.tag_id), name: tagNames.get(String(tag.tag_id)) || `Tag ${tag.tag_id}`, weight: Math.round(tag.tag_weight * 10) / 10 }));
  const cutoffDay = html.match(/last second of December (\d{1,2}) \(GMT\)/)?.[1] || '14';
  const summary = games.length
    ? `这一年，你在 Steam 留下了 ${hours(totalSeconds)} 小时、${(data.game_summary || []).length} 款游玩项目。最常相伴的是《${games[0].name}》，占年度 ${games[0].sharePercent.toFixed(2)}% 的时光。`
    : '这一年的 Steam 旅程还没有公开记录。';
  return {
    year,
    status: 'ready',
    precision: 'official',
    source: 'steam_replay',
    sourceUrl: `https://store.steampowered.com/replay/${steamId}/${year}`,
    player,
    totalSeconds,
    totalMinutes,
    activeCount: (data.game_summary || []).length,
    newProjectCount: (data.game_summary || []).filter(game => game.new_this_year).length,
    totalSessions: Number(totals.total_sessions || 0),
    games,
    monthly: months,
    topMonth,
    achievements: Number(summaryStats.total_achievements || 0),
    achievementGames: Number(summaryStats.total_games_with_achievements || 0),
    rareAchievements: Number(summaryStats.total_rare_achievements || 0),
    badges: Number(byNumbers.badges_earned || 0),
    reviews: Number(byNumbers.written_reviews || 0),
    screenshots: Number(byNumbers.screenshots_shared || 0),
    platforms: {
      windows: percent(totals.windows_playtime_percentagex100),
      mac: percent(totals.macos_playtime_percentagex100),
      deck: percent(totals.deck_playtime_percentagex100),
      controller: percent(totals.controller_playtime_percentagex100),
    },
    tags,
    coverage: {
      from: `${year}-01-01`,
      to: `${year}-12-${cutoffDay.padStart(2, '0')}`,
      scope: 'steam_replay_year',
      note: 'Steam Replay 不含离线、私密游戏与非游戏软件时长',
    },
    summary,
  };
}

export function createSteamReplay({ baseUrl = 'https://store.steampowered.com', fetchImpl = fetch, timeoutMs = 15000, retries = 2 } = {}) {
  return {
    async annual(steamId, year) {
      requireSteamId(steamId);
      const url = `${baseUrl.replace(/\/$/, '')}/replay/${steamId}/${year}`;
      let response;
      for (let attempt = 0; attempt <= retries; attempt++) {
        try { response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) }); break; } catch {
          if (attempt >= retries) throw new SteamPlaytimeError('steam_replay_network', '暂时无法连接 Steam Replay，请稍后重试', 502);
          await wait(250 * (attempt + 1));
        }
      }
      if (response.status === 404) throw new SteamPlaytimeError('steam_replay_not_found', '这一年的 Steam Replay 尚未生成或暂未公开', 404);
      if (!response.ok) throw new SteamPlaytimeError('steam_replay_upstream', `Steam Replay 暂时不可用（HTTP ${response.status}）`, 502);
      return buildSteamReplayReport(await response.text(), { steamId, year });
    },
  };
}
