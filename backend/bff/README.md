# youban-bff · 对外 API（账号 / 进度 / 攻略簿 / 内容）

> 设计背景与取舍见 `docs/攻略簿-CompanionAI-设计.md`。本页是**怎么跑 + 接口速查**。

零依赖 Node（≥ 20）。密钥只在这里；客户端永远只见 BFF。账号与同步的设计见 `docs/账号与数据永久化-设计.md`，AI 部分见 `docs/AI-infra-gbot-设计.md`。

## 本地跑

```bash
cd backend/bff
cp .env.example .env          # 填 GLM_API_KEY；没 key 就 PROVIDER=mock
npm run dev                   # http://127.0.0.1:8787（--watch 热重启）
```

`PROVIDER=mock` 时不出网、回复是本地假话，但整条管线（简报 / 状态卡 / 流式 / 存储）都是真的，够跑 UI。

## 接口

身份：已登录带 `Authorization: Bearer <accessToken>`（→ user_id）；游客带 `x-yb-device: <客户端 uuid>`。带了 token 但无效 → 401（不会悄悄降级成设备身份）。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | provider / store / 游戏数 |
| GET | `/api/games` | 可用游戏清单（id / short / platforms） |
| POST | `/api/auth/signup` | `{account, password, invite, nickname?}` → 会话 |
| POST | `/api/auth/login` | `{account, password}` → 会话 |
| POST | `/api/auth/refresh` | `{refreshToken}` → 会话 |
| GET | `/api/me` | 当前账号（须登录） |
| DELETE | `/api/me` | `{password}` 再次验证后删除账号及全部关联数据，撤销会话 |
| GET | `/api/me/steam` | Steam 绑定状态与最近采集时间 |
| POST | `/api/me/steam/connect` | 生成 10 分钟有效的一次性 Steam OpenID 绑定地址 |
| GET | `/api/auth/steam/callback` | Steam 回验断言并绑定当前游伴账号；state 一次性且只存哈希 |
| DELETE | `/api/me/steam` | 解绑并删除本人全部时长快照 |
| POST | `/api/me/steam/refresh` | 立即采集一次公开游戏库与时长（默认 60 秒冷却） |
| GET | `/api/me/steam/report?from=&to=` | 区间时长、分布、趋势、环比与 Markdown 周报；默认最近 7 天，单次最多 366 天 |
| GET | `/api/me/steam/annual?year=` | 2023 起读取 Steam 官方 Replay 的年度总览、逐月秒数、游戏占比、偏好与成就；官方统计截至当年 12 月 14 日（GMT），不含离线、私密游戏与非游戏软件；更早年度才回退快照片段并明确标注 |
| GET | `/api/me/progress` | 我的全部进度 |
| PUT | `/api/me/progress/:gameId` | `{pct, source?}` 写进度（后写为准，同时追加历史） |
| POST | `/api/me/claim-device` | 认领本设备游客期间写的攻略簿 |
| GET | `/api/content/manifest` | 游戏清单 + 内容哈希 |
| GET | `/api/content/games/:id` | 单款游戏 JSON 全文 |
| GET | `/api/companion/:gameId` | 这本簿：`{card, turns, messages(近 50)}` |
| POST | `/api/companion/:gameId/chat` | `{message, pct, guard}` → **SSE** |
| PATCH | `/api/companion/:gameId/profile` | 玩家手动记：`{build?, keyItems?, goals?, stuck?, decisions?, notes?}` |
| GET | `/api/companion/:gameId/export.md?pct=61` | Markdown 战报（下载） |
| DELETE | `/api/companion/:gameId` | 清空这本簿 |

SSE 每行 `data: <JSON>`：`{"delta":"…"}` 增量 → `{"done":true,"turns":n,"cardRefreshing":bool}` 收尾；出错 `{"error":"…"}`。

## 记忆是怎么做的（一句话版）

不做全量历史追加。prompt = **人设** + **游戏简报**（按玩家 `pct` 从游戏 JSON 切出当前章节 / 已过 Boss / 下一个 Boss，`guard` 开时越界内容根本不进 prompt）+ **状态卡**（build / 道具 / 目标 / 卡点 / 决定 / 备注，每 `PROFILE_EVERY_TURNS` 轮由轻量模型增量合并）+ **最近 N 条**。玩家进度永远以客户端为准，模型不改它。

## 模块

```
server.mjs            路由 + SSE；身份解析在 identityOf()
config.mjs            全部 env
lib/gameBrief.mjs     纯函数：游戏 JSON + pct + guard → 简报（防剧透边界在此执行）
lib/promptBuilder.mjs 纯函数：拼 messages
lib/profile.mjs       状态卡 schema / merge / 解析 / 轻模型刷新
lib/report.mjs        纯函数：战报 Markdown
lib/auth.mjs          账号：注册 / 登录 / 续期 / 本地验签（底座 Supabase Auth）
lib/jwt.mjs           HS256 验签（零依赖）
lib/progress.mjs      玩家进度存取（supabase | memory）
lib/playtime.mjs      Steam 快照归一化、区间差值、环比、趋势与周报纯函数
lib/steamApi.mjs      Steam Web API（Key 仅服务端、超时与错误映射）
lib/steamReplay.mjs   Steam 官方年度 Replay 解析与统计（公开数据，不需要 API Key）
lib/steamStore.mjs    Steam 绑定与每日快照（supabase | memory）
collect-steam.mjs     全部绑定用户的每日采集命令
lib/quota.mjs         每身份每日对话轮数上限
lib/providers/        glm（OpenAI 兼容流式）| mock；加厂商 = 加一个同形文件
lib/store/            file（本地 JSON）| supabase（service_role 经 REST）
```

纯函数都有单测：`cd src && npx vitest run test/companion.test.js test/account.test.js`。

## 账号上线验收

```bash
cd backend/bff
npm run smoke:account
```

在待验收服务的同一台机器上执行，读取 `.env` 的 `INVITE_CODES`，不会输出邀请码、密码或 token。也可通过 `YB_BFF_URL` 指定服务地址、`YB_TEST_INVITE` 指定邀请码；非本机地址必须显式设置 `YB_SMOKE_CONFIRM=yes`。

脚本只允许自动生成的 `smoke_` 隔离账号，依次验证注册、登录、进度读写、游客攻略簿认领、真实 AI SSE 与历史持久化、会话续期、密码复核和账号删除。结束后自动删除测试账号并确认旧密码无法登录；如中途失败也会尝试清理，不接触任何个人账号。真实 AI 验收会产生少量模型调用。

## Steam 时长每日采集

先执行 `backend/supabase/migrations/0003_steam_playtime.sql` 并刷新 PostgREST schema。`.env` 配置 `STEAM_API_KEY` 后：

```bash
npm run collect:steam
```

采集器逐个读取已绑定用户的公开游戏库，按 `STEAM_SNAPSHOT_TIMEZONE`（默认 `Asia/Shanghai`）每天 upsert 一份快照；单账号失败不阻断其它账号。生产用 `deploy/youban-steam-collector.timer` 每日运行一次，不要在客户端放 Key。首份快照只提供 Steam 官方近两周基线，第二份起才计算精确区间差值。OpenID state 在绑定成功后才消耗；临时回验网络失败时，有效期内可直接刷新同一回调重试。

年度旅程另走 `lib/steamReplay.mjs`：只读取当前绑定账号的公开 Steam Replay，不需要也不回传 Web API Key。年度统计未生成或隐私未公开时如实报错，不把片段数据改名为年度报告。`STEAM_REPLAY_BASE` 只用于测试替身；`STEAM_DEV_LINK_FILE` 只供本机验收恢复既有测试绑定（JSON 含 `userId`、`steamId`），不得用于生产或替代用户的官方 OpenID 绑定。

## 上线（offcircle-cloud）

按 `deploy/DEPLOY.md` 走。要点：服务器上已有一个 **`youban-bff`（Fastify，8302，Steam 绑定，7 月产物，不在 git）**，攻略簿**不动它**、作为独立服务 `youban-companion` 部署到 `/opt/youban/companion`、端口 8787、用户 `youban`、只绑 `127.0.0.1`；个人内测经 `ssh -L 8787:127.0.0.1:8787 offcircle-cloud`，备案后再 nginx 反代 + TLS。Node 20 可跑（systemd 用 `EnvironmentFile`，不依赖 `--env-file`）。

## 已知边界

- **GLM-5.x 只收文本**（官方文档：输入模态=文本）。截图提问要另接视觉模型（GLM-5V 系），走同一 provider 接口加一个实现即可。
- **GLM-5.x 的 thinking 不可关闭**，`reasoning_effort` 默认 `max`——对话场景必须显式 `low`（已默认），否则每句又慢又贵；4.x 模型不认这两个参数，provider 按模型名前缀决定是否附带。
- 模型 id（2026-09-16 核实）：对话 `glm-5.3`，便宜档 `glm-4.7-flash`（官方免费）。
