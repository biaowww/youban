/* 游戏内容在线更新：启动先用内嵌 / 缓存数据，后台按内容哈希增量刷新。 */
(function (root) {
  const MANIFEST_KEY = 'yb_content_hashes_v1';
  const GAME_PREFIX = 'yb_content_game_v1_';

  function storageOf(value) {
    if (value) return value;
    if (root.window !== root) return null;
    try { return root.localStorage; } catch { return null; }
  }
  function read(storage, key) { try { return storage && storage.getItem(key); } catch { return null; } }
  function write(storage, key, value) { try { if (storage) storage.setItem(key, value); } catch { /* 存储满时继续使用内存数据 */ } }
  function validGame(game, id) {
    if (!game || typeof game !== 'object' || Array.isArray(game) || game.id !== id) return false;
    if (typeof (game.titleMain || game.name) !== 'string' || !(game.titleMain || game.name)) return false;
    if (!game.overview || typeof game.overview !== 'object' || !game.gameTheme || typeof game.gameTheme !== 'object') return false;
    return ['chapters', 'bossSaves', 'hypePeaks', 'entryPoints', 'protagonistJourney'].every(key => Array.isArray(game[key]));
  }
  function validManifest(row) {
    return row && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(row.id) && /^[a-f0-9]{16,64}$/i.test(row.hash);
  }

  function createContentClient(options) {
    const opts = options || {};
    const storage = storageOf(opts.storage);
    const fetchImpl = opts.fetchImpl || (root.fetch && root.fetch.bind(root));
    const configuredBase = opts.baseUrl || (root.YBAccount && root.YBAccount.base && root.YBAccount.base()) || root.__YB_BFF__ || 'http://127.0.0.1:8787';
    const baseUrl = String(configuredBase).replace(/\/$/, '');
    const timeoutMs = opts.timeoutMs || 5000;

    function readCache() {
      const hashes = Object.create(null);
      const games = Object.create(null);
      let saved = {};
      try { saved = JSON.parse(read(storage, MANIFEST_KEY)) || {}; } catch { /* 损坏的清单视为无缓存 */ }
      for (const [id, hash] of Object.entries(saved)) {
        if (!validManifest({ id, hash })) continue;
        try {
          const game = JSON.parse(read(storage, GAME_PREFIX + id));
          if (!validGame(game, id)) continue;
          hashes[id] = hash;
          games[id] = game;
        } catch { /* 单条损坏不影响其它游戏 */ }
      }
      return { hashes, games };
    }

    function cached(localGames) {
      const local = Array.isArray(localGames) ? localGames : [];
      const bundled = new Map(local.filter(g => g && g.id).map(g => [g.id, g]));
      const cache = readCache();
      const ids = [...Object.keys(cache.hashes)];
      for (const id of bundled.keys()) if (!ids.includes(id)) ids.push(id);
      return ids.map(id => cache.games[id] || bundled.get(id)).filter(Boolean);
    }

    async function request(path) {
      if (!fetchImpl) throw new Error('当前环境无法联网');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(baseUrl + path, { headers: { Accept: 'application/json' }, credentials: 'omit', signal: controller.signal });
        if (!response.ok) throw new Error(`内容服务返回 ${response.status}`);
        return await response.json();
      } finally { clearTimeout(timer); }
    }

    async function refresh(localGames) {
      const local = Array.isArray(localGames) ? localGames : [];
      const bundled = new Map(local.filter(g => g && g.id).map(g => [g.id, g]));
      const cache = readCache();
      const nextHashes = Object.assign(Object.create(null), cache.hashes);
      let downloaded = 0;
      let failed = 0;
      try {
        const manifest = await request('/api/content/manifest');
        if (!manifest || !Array.isArray(manifest.games) || !manifest.games.length || manifest.games.length > 100 || !manifest.games.every(validManifest)) throw new Error('内容清单无效');
        if (new Set(manifest.games.map(row => row.id)).size !== manifest.games.length) throw new Error('内容清单含重复游戏');
        const games = [];
        for (const row of manifest.games) {
          if (cache.hashes[row.id] === row.hash && cache.games[row.id]) {
            games.push(cache.games[row.id]);
            continue;
          }
          try {
            const game = await request('/api/content/games/' + encodeURIComponent(row.id));
            if (!validGame(game, row.id)) throw new Error('游戏文档结构无效');
            games.push(game);
            nextHashes[row.id] = row.hash;
            write(storage, GAME_PREFIX + row.id, JSON.stringify(game));
            downloaded += 1;
          } catch {
            failed += 1;
            const fallback = cache.games[row.id] || bundled.get(row.id);
            if (fallback) games.push(fallback);
          }
        }
        if (!games.length) throw new Error('没有可用的游戏内容');
        write(storage, MANIFEST_KEY, JSON.stringify(nextHashes));
        return { games, updated: downloaded > 0, source: failed ? 'mixed' : 'online' };
      } catch {
        return { games: cached(local), updated: false, source: 'cache' };
      }
    }

    return { cached, refresh };
  }

  const api = {
    createContentClient,
    cached: (localGames, options) => createContentClient(options).cached(localGames),
    refresh: (localGames, options) => createContentClient(options).refresh(localGames),
  };
  root.YBContent = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
