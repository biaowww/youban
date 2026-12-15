import { requireSteamId, SteamPlaytimeError } from './playtime.mjs';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export function createSteamApi({ apiKey, baseUrl = 'https://api.steampowered.com', fetchImpl = fetch, timeoutMs = 10000, retries = 2 }) {
  const enabled = Boolean(apiKey);
  async function request(steamId) {
    if (!enabled) throw new SteamPlaytimeError('steam_key_missing', '服务端尚未配置 Steam Web API Key', 503);
    const url = new URL(`${baseUrl.replace(/\/$/, '')}/IPlayerService/GetOwnedGames/v1/`);
    url.searchParams.set('key', apiKey);
    url.searchParams.set('steamid', requireSteamId(steamId));
    url.searchParams.set('include_appinfo', '1');
    url.searchParams.set('include_played_free_games', '1');
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await fetchImpl(url.toString(), { signal: AbortSignal.timeout(timeoutMs) });
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) throw new SteamPlaytimeError('steam_profile_private_or_forbidden', 'Steam 拒绝读取，请检查 Key 与公开游戏详情设置', 502);
          if (response.status === 429) throw new SteamPlaytimeError('steam_rate_limited', 'Steam 正在限流，请稍后再试', 429);
          throw new SteamPlaytimeError('steam_upstream', `Steam 暂时不可用（HTTP ${response.status}）`, 502);
        }
        const body = await response.json();
        const games = body?.response?.games;
        if (!Array.isArray(games)) throw new SteamPlaytimeError('steam_upstream', 'Steam 返回了无法识别的数据', 502);
        if (!games.length) throw new SteamPlaytimeError('steam_library_empty_or_private', '没有读到游戏库；请确认 Steam「游戏详情」已设为公开', 502);
        return games;
      } catch (error) {
        const retryable = !(error instanceof SteamPlaytimeError) || ['steam_rate_limited', 'steam_upstream'].includes(error.code);
        if (!retryable || attempt >= retries) {
          if (error instanceof SteamPlaytimeError) throw error;
          throw new SteamPlaytimeError('steam_network', '连不上 Steam API，请检查服务端网络后重试', 502);
        }
        await wait(250 * (attempt + 1));
      }
    }
    return [];
  }
  return { enabled, ownedGames: request };
}
