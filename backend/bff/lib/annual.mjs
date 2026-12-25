import { daysBetween, diffSnapshots, hoursOf, libraryStats, normalizedSnapshots, shiftDate } from './playtime.mjs';

const monthKey = month => `${String(month).padStart(2, '0')}`;
const maxDate = (a, b) => a > b ? a : b;
const minDate = (a, b) => a < b ? a : b;

function monthRange(year, month) {
  const start = `${year}-${monthKey(month)}-01`;
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${monthKey(month + 1)}-01`;
  return { start, next };
}

export function buildAnnualReport(inputSnapshots, { year, today } = {}) {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 2000 || y > 2100) throw new Error('无效年度');
  const from = `${y}-01-01`;
  const to = `${y}-12-31`;
  const expectedTo = today && today.startsWith(String(y)) && today < to ? today : to;
  const sorted = normalizedSnapshots(inputSnapshots);
  const byDate = new Map(sorted.filter(s => s.capturedOn <= expectedTo).map(s => [s.capturedOn, s]));
  const snapshots = [...byDate.values()].sort((a, b) => a.capturedOn.localeCompare(b.capturedOn));
  const baseline = snapshots.filter(s => s.capturedOn < from).at(-1) || null;
  const yearRows = snapshots.filter(s => s.capturedOn >= from && s.capturedOn <= to);
  const latest = yearRows.at(-1) || null;
  const rows = [...(baseline ? [baseline] : []), ...yearRows];
  const monthly = Array.from({ length: 12 }, (_, index) => ({ month: index + 1, minutes: null, estimated: false }));
  const gamesById = new Map();
  const newProjectIds = new Set();
  let totalMinutes = 0;
  let intervalCount = 0;
  let estimated = false;
  let longestGapDays = 0;

  for (let index = 1; index < rows.length; index++) {
    const start = rows[index - 1];
    const end = rows[index];
    const intervalDays = daysBetween(start.capturedOn, end.capturedOn);
    if (intervalDays <= 0 || end.capturedOn <= from) continue;
    longestGapDays = Math.max(longestGapDays, intervalDays);
    const clipStart = maxDate(start.capturedOn, from);
    const clipEnd = minDate(end.capturedOn, to);
    const visibleDays = daysBetween(clipStart, clipEnd);
    if (visibleDays <= 0) continue;
    const factor = Math.min(1, visibleDays / intervalDays);
    const delta = diffSnapshots(start, end);
    intervalCount++;
    if (intervalDays > 1 || factor < 1) estimated = true;
    totalMinutes += delta.totalMinutes * factor;
    for (const game of delta.games) {
      const current = gamesById.get(game.appId) || { ...game, minutes: 0 };
      current.minutes += game.minutes * factor;
      current.name = game.name;
      current.totalMinutes = game.totalMinutes;
      current.lastPlayedAt = game.lastPlayedAt;
      gamesById.set(game.appId, current);
      if (game.isNew) newProjectIds.add(game.appId);
    }
    for (let month = 1; month <= 12; month++) {
      const range = monthRange(y, month);
      const overlapStart = maxDate(clipStart, range.start);
      const overlapEnd = minDate(clipEnd, range.next);
      const overlapDays = daysBetween(overlapStart, overlapEnd);
      if (overlapDays <= 0) continue;
      const target = monthly[month - 1];
      target.minutes = (target.minutes || 0) + delta.totalMinutes * overlapDays / intervalDays;
      if (intervalDays > 1 || factor < 1) target.estimated = true;
    }
  }

  const games = [...gamesById.values()].map(game => ({ ...game, minutes: Math.round(game.minutes) }))
    .filter(game => game.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
  const months = monthly.map(month => ({ ...month, minutes: month.minutes == null ? null : Math.round(month.minutes) }));
  const topMonth = months.filter(month => month.minutes != null).sort((a, b) => b.minutes - a.minutes)[0] || null;
  const coverage = {
    from: yearRows[0]?.capturedOn || from,
    to: latest?.capturedOn || from,
    snapshotCount: yearRows.length,
    intervalCount,
    longestGapDays,
  };
  const stats = libraryStats(latest);
  const total = Math.round(totalMinutes);
  const partial = coverage.from > from || coverage.to < expectedTo || estimated || intervalCount === 0;
  let summary;
  if (!intervalCount) summary = '记录刚刚启程。积累下一份快照后，这里才会出现真实的年度变化，不会用库存累计冒充今年时长。';
  else if (!total) summary = `${y} 年已记录的采集区间内没有新增 Steam 时长。`;
  else summary = `已记录的区间里，你走过了 ${hoursOf(total)} 小时、${games.length} 个活跃项目${games[0] ? `，最常相伴的是《${games[0].name}》` : ''}。`;
  if (estimated && intervalCount) summary += ' 月度节奏按采集区间均摊估算。';

  return {
    year: y,
    status: partial ? 'partial' : 'ready',
    precision: estimated ? 'estimated' : 'exact',
    totalMinutes: total,
    activeCount: games.length,
    newProjectCount: newProjectIds.size,
    games,
    monthly: months,
    topMonth,
    coverage,
    capturedAt: latest?.capturedAt || null,
    summary,
    ...stats,
  };
}
