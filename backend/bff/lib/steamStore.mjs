import { requireSteamId } from './playtime.mjs';

const copy = value => value == null ? value : structuredClone(value);
const linkView = row => row ? { steamId: row.steamId || row.platform_uid, linkedAt: row.linkedAt || row.linked_at } : null;
const snapshotView = row => row ? {
  capturedOn: row.capturedOn || row.captured_on,
  capturedAt: row.capturedAt || row.captured_at,
  gameCount: Number(row.gameCount ?? row.game_count ?? 0),
  games: row.games || {},
} : null;

export function createMemorySteamStore() {
  const links = new Map();
  const snapshots = new Map();
  const allSnapshots = userId => [...(snapshots.get(userId)?.values() || [])].sort((a, b) => a.capturedOn.localeCompare(b.capturedOn));
  return {
    name: 'memory',
    async getLink(userId) { return copy(linkView(links.get(userId))); },
    async upsertLink(userId, steamId) {
      const row = { steamId: requireSteamId(steamId), linkedAt: links.get(userId)?.linkedAt || new Date().toISOString() };
      links.set(userId, row);
      return copy(linkView(row));
    },
    async deleteLink(userId) {
      links.delete(userId);
      snapshots.delete(userId);
      return { ok: true };
    },
    async listLinks() { return [...links.entries()].map(([userId, row]) => ({ userId, ...copy(linkView(row)) })); },
    async saveSnapshot(userId, snapshot) {
      if (!snapshots.has(userId)) snapshots.set(userId, new Map());
      snapshots.get(userId).set(snapshot.capturedOn, copy(snapshot));
      return copy(snapshot);
    },
    async latestSnapshot(userId) { return copy(allSnapshots(userId).at(-1) || null); },
    async latestCapture(userId) {
      const latest = allSnapshots(userId).at(-1);
      return latest ? { capturedOn: latest.capturedOn, capturedAt: latest.capturedAt } : null;
    },
    async listSnapshots(userId, { from, to } = {}) {
      const all = allSnapshots(userId);
      if (!from && !to) return copy(all);
      const baseline = from ? all.filter(s => s.capturedOn < from).at(-1) : null;
      const rows = all.filter(s => (!from || s.capturedOn >= from) && (!to || s.capturedOn <= to));
      return copy([...(baseline ? [baseline] : []), ...rows]);
    },
  };
}

export function createSupabaseSteamStore({ url, serviceKey, fetchImpl = fetch }) {
  if (!url || !serviceKey) throw new Error('Steam 时长存储需要 SUPABASE_URL 与 SERVICE_ROLE_KEY');
  const REST = `${url.replace(/\/$/, '')}/rest/v1`;
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
  async function query(method, pathAndQuery, body, extraHeaders = {}) {
    const response = await fetchImpl(`${REST}/${pathAndQuery}`, {
      method,
      headers: { ...headers, ...extraHeaders },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`Supabase Steam ${method} ${pathAndQuery} → ${response.status}: ${(await response.text().catch(() => '')).slice(0, 200)}`);
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }
  return {
    name: 'supabase',
    async getLink(userId) {
      const rows = await query('GET', `user_platform_links?select=platform_uid,linked_at&user_id=eq.${encodeURIComponent(userId)}&platform=eq.steam&limit=1`) || [];
      return linkView(rows[0]);
    },
    async upsertLink(userId, steamId) {
      const row = { user_id: userId, platform: 'steam', platform_uid: requireSteamId(steamId), meta: { source: 'public_steam_id' } };
      const rows = await query('POST', 'user_platform_links?on_conflict=user_id,platform&select=platform_uid,linked_at', row, { Prefer: 'resolution=merge-duplicates,return=representation' });
      return linkView(Array.isArray(rows) ? rows[0] : row);
    },
    async deleteLink(userId) {
      const filter = `user_id=eq.${encodeURIComponent(userId)}`;
      await query('DELETE', `user_platform_links?${filter}&platform=eq.steam`);
      await query('DELETE', `steam_playtime_snapshots?${filter}`);
      return { ok: true };
    },
    async listLinks() {
      const rows = [];
      const size = 1000;
      for (let offset = 0; ; offset += size) {
        const page = await query('GET', `user_platform_links?select=user_id,platform_uid,linked_at&platform=eq.steam&order=linked_at.asc&limit=${size}&offset=${offset}`) || [];
        rows.push(...page);
        if (page.length < size) break;
      }
      return rows.map(row => ({ userId: row.user_id, ...linkView(row) }));
    },
    async saveSnapshot(userId, snapshot) {
      const row = {
        user_id: userId,
        captured_on: snapshot.capturedOn,
        captured_at: snapshot.capturedAt,
        game_count: snapshot.gameCount,
        games: snapshot.games,
      };
      await query('POST', 'steam_playtime_snapshots?on_conflict=user_id,captured_on', row, { Prefer: 'resolution=merge-duplicates,return=minimal' });
      return snapshotView(snapshot);
    },
    async latestSnapshot(userId) {
      const rows = await query('GET', `steam_playtime_snapshots?select=captured_on,captured_at,game_count,games&user_id=eq.${encodeURIComponent(userId)}&order=captured_on.desc&limit=1`) || [];
      return snapshotView(rows[0]);
    },
    async latestCapture(userId) {
      const rows = await query('GET', `steam_playtime_snapshots?select=captured_on,captured_at&user_id=eq.${encodeURIComponent(userId)}&order=captured_on.desc&limit=1`) || [];
      return rows[0] ? { capturedOn: rows[0].captured_on, capturedAt: rows[0].captured_at } : null;
    },
    async listSnapshots(userId, { from, to } = {}) {
      const filter = `user_id=eq.${encodeURIComponent(userId)}`;
      let baseline = [];
      if (from) baseline = await query('GET', `steam_playtime_snapshots?select=captured_on,captured_at,game_count,games&${filter}&captured_on=lt.${from}&order=captured_on.desc&limit=1`) || [];
      const range = [
        ...(from ? [`captured_on=gte.${from}`] : []),
        ...(to ? [`captured_on=lte.${to}`] : []),
      ];
      const rows = await query('GET', `steam_playtime_snapshots?select=captured_on,captured_at,game_count,games&${filter}&${range.join('&')}&order=captured_on.asc`) || [];
      const byDate = new Map([...baseline, ...rows].map(row => [row.captured_on, snapshotView(row)]));
      return [...byDate.values()].sort((a, b) => a.capturedOn.localeCompare(b.capturedOn));
    },
  };
}
