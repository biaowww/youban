import { requireSteamId, SteamPlaytimeError } from './playtime.mjs';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
export const STEAM_OPENID_ENDPOINT = 'https://steamcommunity.com/openid/login';

export function buildSteamLoginUrl({ returnTo, state, endpoint = STEAM_OPENID_ENDPOINT }) {
  const callback = new URL(returnTo);
  if (!['http:', 'https:'].includes(callback.protocol)) throw new SteamPlaytimeError('bad_return_url', 'Steam 回调地址无效');
  callback.searchParams.set('state', state);
  const url = new URL(endpoint);
  url.searchParams.set('openid.ns', 'http://specs.openid.net/auth/2.0');
  url.searchParams.set('openid.mode', 'checkid_setup');
  url.searchParams.set('openid.return_to', callback.toString());
  url.searchParams.set('openid.realm', callback.origin);
  url.searchParams.set('openid.identity', 'http://specs.openid.net/auth/2.0/identifier_select');
  url.searchParams.set('openid.claimed_id', 'http://specs.openid.net/auth/2.0/identifier_select');
  return url.toString();
}

export function parseSteamOpenId(query, endpoint = STEAM_OPENID_ENDPOINT) {
  if (query['openid.op_endpoint'] !== endpoint) return null;
  const match = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/.exec(query['openid.claimed_id'] || '');
  return match ? requireSteamId(match[1]) : null;
}

export async function verifySteamAssertion(query, { endpoint = STEAM_OPENID_ENDPOINT, fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (key.startsWith('openid.')) body.set(key, value);
  body.set('openid.mode', 'check_authentication');
  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error('upstream');
    return /(^|\n)is_valid\s*:\s*true\s*($|\n)/.test(await response.text());
  } catch {
    throw new SteamPlaytimeError('steam_openid_verify', 'Steam 登录验证失败，请返回游伴重新绑定', 502);
  }
}

export function normalizeAppReturnUrl(raw, allowedHosts = ['biaowww.github.io']) {
  if (!raw) return '';
  try {
    const url = new URL(String(raw));
    const loopback = ['127.0.0.1', 'localhost'].includes(url.hostname);
    const allowed = (url.protocol === 'https:' && allowedHosts.includes(url.hostname))
      || (url.protocol === 'http:' && loopback)
      || (url.protocol === 'file:' && /\/renderer\/(index|preview)\.html$/.test(url.pathname))
      || url.protocol === 'youban:';
    if (!allowed) throw new Error('not allowed');
    return url.toString();
  } catch {
    throw new SteamPlaytimeError('bad_app_return_url', '应用回跳地址不在允许范围内');
  }
}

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
