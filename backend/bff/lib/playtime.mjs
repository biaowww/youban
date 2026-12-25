const DAY_MS = 24 * 60 * 60 * 1000;

export class SteamPlaytimeError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function requireSteamId(raw) {
  const value = String(raw || '').trim();
  if (!/^7656\d{13}$/.test(value)) throw new SteamPlaytimeError('bad_steam_id', '请输入正确的 17 位 SteamID64（7656 开头）');
  return value;
}

export function requireDate(raw, label = '日期') {
  const value = String(raw || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new SteamPlaytimeError('bad_date', `${label}需为 YYYY-MM-DD`);
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new SteamPlaytimeError('bad_date', `${label}不是有效日期`);
  return value;
}

export function shiftDate(value, days) {
  const date = new Date(`${requireDate(value)}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(from, to) {
  return Math.round((new Date(`${to}T00:00:00.000Z`) - new Date(`${from}T00:00:00.000Z`)) / DAY_MS);
}

export function dateInZone(value = new Date(), timeZone = 'Asia/Shanghai') {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
  const get = type => parts.find(part => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const nonNegativeInt = value => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

export function normalizeOwnedGames(rows) {
  const games = {};
  for (const row of rows || []) {
    const appId = String(row.appid ?? row.appId ?? '');
    if (!/^\d+$/.test(appId)) continue;
    const lastPlayed = nonNegativeInt(row.rtime_last_played);
    const priorLastPlayed = row.lastPlayedAt ? new Date(row.lastPlayedAt) : null;
    games[appId] = {
      name: String(row.name || `Steam ${appId}`).slice(0, 200),
      playtimeForeverMin: nonNegativeInt(row.playtime_forever ?? row.playtimeForeverMin),
      playtime2weeksMin: nonNegativeInt(row.playtime_2weeks ?? row.playtime2weeksMin),
      lastPlayedAt: lastPlayed > 0 ? new Date(lastPlayed * 1000).toISOString() : (priorLastPlayed && Number.isFinite(priorLastPlayed.getTime()) ? priorLastPlayed.toISOString() : null),
    };
  }
  return games;
}

export function createSnapshot(rows, capturedAt = new Date(), timeZone = 'Asia/Shanghai') {
  const captured = capturedAt instanceof Date ? capturedAt : new Date(capturedAt);
  if (!Number.isFinite(captured.getTime())) throw new SteamPlaytimeError('bad_capture_time', '采集时间无效');
  const games = normalizeOwnedGames(rows);
  return {
    capturedOn: dateInZone(captured, timeZone),
    capturedAt: captured.toISOString(),
    gameCount: Object.keys(games).length,
    games,
  };
}

function normalizeSnapshot(raw) {
  const capturedOn = raw.capturedOn || raw.captured_on || raw.date;
  const rows = Object.entries(raw.games || {}).map(([appId, game]) => ({ ...game, appid: game.appid ?? game.appId ?? appId }));
  return {
    capturedOn,
    capturedAt: raw.capturedAt || raw.captured_at || `${capturedOn}T00:00:00.000Z`,
    gameCount: Number(raw.gameCount ?? raw.game_count ?? rows.length),
    games: normalizeOwnedGames(rows),
  };
}

export function normalizedSnapshots(snapshots) {
  return (snapshots || []).map(normalizeSnapshot)
    .filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s.capturedOn))
    .sort((a, b) => a.capturedOn.localeCompare(b.capturedOn));
}

export function diffSnapshots(start, end) {
  const games = [];
  const newGames = [];
  for (const [appId, game] of Object.entries(end.games)) {
    const before = start.games[appId];
    if (!before) newGames.push(game.name);
    const minutes = Math.max(0, game.playtimeForeverMin - (before?.playtimeForeverMin || 0));
    if (minutes > 0) {
      games.push({
        appId,
        name: game.name,
        minutes,
        totalMinutes: game.playtimeForeverMin,
        lastPlayedAt: game.lastPlayedAt,
        isNew: !before,
      });
    }
  }
  games.sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
  newGames.sort((a, b) => a.localeCompare(b));
  return { games, newGames, totalMinutes: games.reduce((sum, game) => sum + game.minutes, 0) };
}

function latestBefore(snapshots, date, inclusive = true) {
  return snapshots.filter(s => inclusive ? s.capturedOn <= date : s.capturedOn < date).at(-1) || null;
}

export function libraryStats(snapshot) {
  const all = Object.values(snapshot?.games || {});
  const backlog = all.filter(game => game.playtimeForeverMin === 0).map(game => game.name).sort((a, b) => a.localeCompare(b));
  return {
    gameCount: snapshot?.gameCount || all.length,
    totalLibraryMinutes: all.reduce((sum, game) => sum + game.playtimeForeverMin, 0),
    backlogCount: backlog.length,
    backlogSample: backlog.slice(0, 8),
  };
}

export const hoursOf = minutes => Math.round((Number(minutes || 0) / 60) * 10) / 10;

function summaryFor(report) {
  if (report.status === 'empty') return '还没有 Steam 时长快照。先完成一次采集，周报会从这里开始。';
  if (report.status === 'baseline') {
    if (!report.totalMinutes) return `已开始采集。Steam 最近两周没有记录到游玩时长；保留下次快照后，就能生成精确的区间周报。`;
    const top = report.games[0];
    return `已开始采集。Steam 最近两周共记录 ${hoursOf(report.totalMinutes)} 小时、${report.activeCount} 个活跃项目${top ? `，其中《${top.name}》最多，为 ${hoursOf(top.minutes)} 小时` : ''}。当前是近两周基线，不冒充本周精确值。`;
  }
  if (!report.totalMinutes) return `${report.range.from} 至 ${report.range.to} 没有记录到 Steam 游玩时长。`;
  const top = report.games[0];
  const share = Math.round((top.minutes / report.totalMinutes) * 100);
  let text = `这段时间共游玩 ${hoursOf(report.totalMinutes)} 小时，分布在 ${report.activeCount} 个 Steam 项目。主力是《${top.name}》，${hoursOf(top.minutes)} 小时，占 ${share}%。`;
  if (report.comparison) {
    const delta = report.totalMinutes - report.comparison.totalMinutes;
    text += delta === 0 ? '与上一周期持平。' : `较上一周期${delta > 0 ? '增加' : '减少'} ${hoursOf(Math.abs(delta))} 小时。`;
  }
  if (report.status === 'partial') text += ` 当前从 ${report.coverage.from} 起有数据，区间前段未计入。`;
  return text;
}

export function renderPlaytimeMarkdown(report) {
  const lines = [`# Steam 游戏周报 · ${report.range.from} — ${report.range.to}`, '', report.summary, ''];
  if (report.status === 'baseline') lines.push('> 当前展示 Steam 官方近两周数据。积累第二份快照后，开始生成精确区间差值。', '');
  if (report.status === 'partial') lines.push(`> 数据覆盖从 ${report.coverage.from} 开始，早于这一天的区间未计入。`, '');
  lines.push('## 概览', '');
  if (report.status !== 'empty') {
    lines.push(`- **${report.periodLabel}时长**：${hoursOf(report.totalMinutes)} 小时`);
    lines.push(`- **有游玩记录**：${report.activeCount} 款`);
    lines.push(`- **库存**：${report.gameCount} 款，累计 ${hoursOf(report.totalLibraryMinutes)} 小时`);
    lines.push(`- **尚未开封**：${report.backlogCount} 款`, '');
    lines.push('## 项目分布', '');
    if (report.games.length) {
      for (const game of report.games.slice(0, 10)) lines.push(`- **${game.name}**：+${hoursOf(game.minutes)} 小时（累计 ${hoursOf(game.totalMinutes)} 小时）`);
    } else lines.push('- 这一周期没有新增游玩时长。');
  }
  if (report.comparison) {
    const delta = report.totalMinutes - report.comparison.totalMinutes;
    lines.push('', '## 环比', '', `上一周期 ${hoursOf(report.comparison.totalMinutes)} 小时，本周期 ${delta > 0 ? '+' : delta < 0 ? '-' : '±'}${hoursOf(Math.abs(delta))} 小时。`);
  }
  if (report.newGames?.length) lines.push('', '## 新入库', '', report.newGames.slice(0, 10).map(name => `《${name}》`).join('、'));
  lines.push('', '---', `数据截至 ${report.capturedAt || '尚无快照'}；时长来自 Steam 公开游戏数据。`);
  return `${lines.join('\n')}\n`;
}

export function buildPlaytimeReport(inputSnapshots, options = {}) {
  const to = requireDate(options.to || dateInZone());
  const from = requireDate(options.from || shiftDate(to, -6));
  if (daysBetween(from, to) < 0) throw new SteamPlaytimeError('bad_date_range', '开始日期不能晚于结束日期');
  const periodDays = daysBetween(from, to) + 1;
  const snapshots = normalizedSnapshots(inputSnapshots);
  const end = latestBefore(snapshots, to);
  const base = {
    range: { from, to },
    capturedAt: end?.capturedAt || null,
    games: [],
    trend: [],
    newGames: [],
    comparison: null,
    totalMinutes: 0,
    activeCount: 0,
    ...libraryStats(end),
  };
  if (!end) {
    const report = { ...base, status: 'empty', periodLabel: '本周期', coverage: null };
    const summarized = { ...report, summary: summaryFor(report) };
    return { ...summarized, markdown: renderPlaytimeMarkdown(summarized) };
  }

  let start = latestBefore(snapshots, from);
  if (!start) start = snapshots.find(s => s.capturedOn < end.capturedOn) || end;
  if (start.capturedOn === end.capturedOn) {
    const recentGames = Object.entries(end.games)
      .filter(([, game]) => game.playtime2weeksMin > 0)
      .map(([appId, game]) => ({ appId, name: game.name, minutes: game.playtime2weeksMin, totalMinutes: game.playtimeForeverMin, lastPlayedAt: game.lastPlayedAt, isNew: false }))
      .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
    const report = {
      ...base,
      status: 'baseline',
      periodLabel: '近两周',
      coverage: { from: end.capturedOn, to: end.capturedOn, days: 1, partial: true },
      games: recentGames,
      totalMinutes: recentGames.reduce((sum, game) => sum + game.minutes, 0),
      activeCount: recentGames.length,
    };
    const summarized = { ...report, summary: summaryFor(report) };
    return { ...summarized, markdown: renderPlaytimeMarkdown(summarized) };
  }

  const delta = diffSnapshots(start, end);
  const trend = [];
  let previous = start;
  for (const snapshot of snapshots.filter(s => s.capturedOn > start.capturedOn && s.capturedOn <= end.capturedOn)) {
    const step = diffSnapshots(previous, snapshot);
    trend.push({ from: previous.capturedOn, to: snapshot.capturedOn, days: daysBetween(previous.capturedOn, snapshot.capturedOn), minutes: step.totalMinutes });
    previous = snapshot;
  }

  const previousFrom = shiftDate(from, -periodDays);
  const previousStart = latestBefore(snapshots, previousFrom) || snapshots.find(s => s.capturedOn < start.capturedOn) || null;
  let comparison = null;
  if (previousStart && previousStart.capturedOn < start.capturedOn) {
    const previousDelta = diffSnapshots(previousStart, start);
    comparison = { from: previousStart.capturedOn, to: start.capturedOn, totalMinutes: previousDelta.totalMinutes };
  }
  const partial = start.capturedOn > from;
  const report = {
    ...base,
    status: partial ? 'partial' : 'ready',
    periodLabel: '本周期',
    coverage: { from: start.capturedOn, to: end.capturedOn, days: daysBetween(start.capturedOn, end.capturedOn) + 1, partial },
    games: delta.games,
    totalMinutes: delta.totalMinutes,
    activeCount: delta.games.length,
    trend,
    newGames: delta.newGames,
    comparison,
  };
  const summarized = { ...report, summary: summaryFor(report) };
  return { ...summarized, markdown: renderPlaytimeMarkdown(summarized) };
}
