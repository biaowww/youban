/* ============================================================
   游伴 YouBan · BFF 配置（全部来自环境变量，零依赖）
   本地开发：backend/bff/.env（已 gitignore），用 node --env-file 注入。
   线上：/opt/youban/bff/.env（600），systemd EnvironmentFile。
   密钥纪律：GLM_API_KEY / SERVICE_ROLE_KEY / STEAM_API_KEY 只在这里读，绝不回传客户端。
   ============================================================ */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);
const num = (k, d) => { const v = Number(env(k, d)); return Number.isFinite(v) ? v : d; };

export const config = {
  port: num('PORT', 8787),
  corsOrigin: env('CORS_ORIGIN', '*'),            // Electron renderer 是 file:// → Origin "null"，默认放开
  publicBaseUrl: env('PUBLIC_BASE_URL', 'http://127.0.0.1:8787'),
  appReturnHosts: String(env('APP_RETURN_HOSTS', 'biaowww.github.io')).split(',').map(s => s.trim()).filter(Boolean),

  /* 大模型：provider=glm（默认）| mock（无 key 本地开发/跑 UI 用） */
  provider: env('PROVIDER', 'glm'),
  glm: {
    apiKey: env('GLM_API_KEY', ''),
    baseUrl: env('GLM_BASE_URL', 'https://open.bigmodel.cn/api/paas/v4'),
    modelChat: env('GLM_MODEL_CHAT', 'glm-5.3'),        // 对话：付费旗舰（2026-09 核实 id）
    modelLite: env('GLM_MODEL_LITE', 'glm-4.7-flash'),  // 状态卡合并：官方免费档（2026-09 核实 id）
    reasoningEffort: env('GLM_REASONING_EFFORT', 'low'),// glm-5.x 专用：low | high | max；对话取 low
  },

  /* 记忆策略 */
  historyMessages: num('HISTORY_MESSAGES', 10),  // prompt 里带最近多少条消息（5 轮）
  profileEveryTurns: num('PROFILE_EVERY_TURNS', 3), // 每几轮助手回复后刷新一次状态卡
  briefMaxChars: num('BRIEF_MAX_CHARS', 3200),
  maxMessageChars: num('MAX_MESSAGE_CHARS', 4000),
  dailyTurns: num('COMPANION_DAILY_TURNS', 60),  // 每设备每日对话轮数上限（0 = 不限）；公网入口的滥用护栏

  /* 存储：file（默认，本地 JSON）| supabase（线上，service_role 经 REST） */
  store: env('COMPANION_STORE', 'file'),
  dataDir: env('COMPANION_DATA_DIR', path.join(HERE, 'data')),
  supabase: {
    url: env('SUPABASE_URL', ''),
    serviceKey: env('SERVICE_ROLE_KEY', ''),
  },

  /* 账号（Supabase Auth 作底座，BFF 是唯一入口）。三项齐全才启用；缺任一项 → 账号端点回 503，
     攻略簿仍可按设备号匿名使用。INVITE_CODES 逗号分隔；留空 = 开放注册（内测期务必填）。 */
  auth: {
    anonKey: env('ANON_KEY', ''),
    jwtSecret: env('JWT_SECRET', ''),
    inviteCodes: String(env('INVITE_CODES', '')).split(',').map(s => s.trim()).filter(Boolean),
    emailDomain: env('AUTH_EMAIL_DOMAIN', 'u.youban.app'),
  },

  steam: {
    apiKey: env('STEAM_API_KEY', ''),
    baseUrl: env('STEAM_API_BASE', 'https://api.steampowered.com'),
    replayBaseUrl: env('STEAM_REPLAY_BASE', 'https://store.steampowered.com'),
    devLinkFile: env('STEAM_DEV_LINK_FILE', ''),
    openIdEndpoint: env('STEAM_OPENID_ENDPOINT', 'https://steamcommunity.com/openid/login'),
    openIdReturnTo: env('STEAM_OPENID_RETURN_TO', ''),
    timeZone: env('STEAM_SNAPSHOT_TIMEZONE', 'Asia/Shanghai'),
    refreshCooldownSeconds: num('STEAM_REFRESH_COOLDOWN_SECONDS', 60),
    collectIntervalMs: num('STEAM_COLLECT_INTERVAL_MS', 250),
  },

  /* 游戏内容：读仓库 JSON（服务器上 /opt/youban/repo 也有一份），与客户端同一真相源 */
  gamesDir: env('GAMES_DIR', path.join(HERE, '..', '..', 'src', 'data', 'games')),
};
