# youban-companion · 上线清单（offcircle-cloud）

> **现场事实（2026-09-16 预检）**：服务器上已有一个在跑的 `youban-bff`（Fastify，`/opt/youban/bff`，端口 8302，systemd `youban-bff.service`，用户 `youban`，功能 = Steam 绑定 + 玩家公开数据，代码**不在 git 里**）。攻略簿**不动它**，作为独立服务并存：目录 `/opt/youban/companion`、单元 `youban-companion`、端口 8787（客户端默认）。将来合并再议。
> Node 20.20 可跑（systemd 用 EnvironmentFile 注入 env，不依赖 `--env-file`）。全程端口只绑 `127.0.0.1`。

## 2026-12-26 安全更新（已执行）

本次 Steam Replay 年度接口与 `0003_steam_playtime.sql` 已部署。候选服务验证通过后才切换；生产 `.env` 与 `data` 保留，未使用下方旧流程中的删除命令。数据库备份为 `/opt/youban/backups/pre-steam-20261226.sql`，代码备份为 `/opt/youban/backups/companion-20261226.tgz`。线上健康检查与年度接口鉴权均通过；新 Key 已通过真实 289 项目读取验证，独立安全配置权限 600、属主 youban，生产 health 为 `steam=true`。`youban-steam-collector.timer` 已 `enabled / active`，手动运行成功（当前生产无绑定账号，`total=0`），每日 03:17 带随机延迟执行。`youban-backup.timer` 每日 03:17 执行压缩备份，文件保存在 `/opt/youban/backups/daily/`，权限 600，保留 14 天；`youban-healthcheck.timer` 每分钟检查 `/health`，失败记录进 systemd journal。

后续更新沿用此原则：先备份、候选验证、保留配置再切换，不直接删除生产目录或密钥文件。

## 备份恢复验收

```bash
ssh offcircle-cloud /opt/youban/companion/deploy/verify-backup.sh
```

`verify-backup.sh` 默认选择最新每日备份，检查权限与 gzip 完整性，再用 `supabase_admin` 恢复到随机命名的隔离数据库，核对 11 张关键表与游戏内容，并在退出时删除隔离库。Supabase 默认 `postgres` 角色不是超级用户，不能用它执行完整恢复。

2026-12-30 已实际通过最新备份恢复验收：11 张关键表齐全、17 款游戏可读、临时数据库无残留。每日备份仍在同一台服务器，不等于异地灾备；健康检查当前写入 systemd journal，不等于外部告警。正式扩大内测前需补独立备份副本与通知接收人。

## 1. 同步文件（本机 → 服务器）

```bash
# 在仓库根执行
scp -r backend/bff offcircle-cloud:/opt/youban/companion-new
scp -r src/data/games offcircle-cloud:/opt/youban/repo/src/data/games-new       # 17 款
scp backend/supabase/migrations/0002_companion.sql backend/supabase/migrations/0003_steam_playtime.sql offcircle-cloud:/opt/youban/repo/backend/supabase/migrations/
ssh offcircle-cloud '
  rm -rf /opt/youban/companion && mv /opt/youban/companion-new /opt/youban/companion
  rm -rf /opt/youban/repo/src/data/games && mv /opt/youban/repo/src/data/games-new /opt/youban/repo/src/data/games
  rm -rf /opt/youban/companion/data /opt/youban/companion/.env
  chown -R youban:youban /opt/youban/companion /opt/youban/repo/src/data/games'
```

## 2. 建表（一次）

```bash
ssh offcircle-cloud '
  docker exec -i supabase-db psql -U postgres -d postgres < /opt/youban/repo/backend/supabase/migrations/0002_companion.sql
  docker exec -i supabase-db psql -U postgres -d postgres < /opt/youban/repo/backend/supabase/migrations/0003_steam_playtime.sql
  docker exec supabase-db psql -U postgres -c "NOTIFY pgrst, '"'"'reload schema'"'"';"'
```

## 3. `.env`（600，属主 youban）

除 `GLM_API_KEY` / `STEAM_API_KEY` 外全部可在服务器上机器生成；**这两个 key 由王彪本人确认并填**：

```bash
ssh offcircle-cloud '
  SRK=$(grep "^SERVICE_ROLE_KEY=" /opt/youban/supabase/.env | cut -d= -f2-)
  install -o youban -g youban -m 600 /dev/null /opt/youban/companion/.env
  cat > /opt/youban/companion/.env <<EOF
PORT=8787
PROVIDER=glm
GLM_API_KEY=
GLM_MODEL_CHAT=glm-5.3
GLM_MODEL_LITE=glm-4.7-flash
GLM_REASONING_EFFORT=low
STEAM_API_KEY=
STEAM_SNAPSHOT_TIMEZONE=Asia/Shanghai
STEAM_REFRESH_COOLDOWN_SECONDS=60
STEAM_COLLECT_INTERVAL_MS=250
COMPANION_STORE=supabase
SUPABASE_URL=http://127.0.0.1:8000
SERVICE_ROLE_KEY=$SRK
PUBLIC_BASE_URL=https://comfyui-internal.offcircle-studios.com/youban-api
APP_RETURN_HOSTS=biaowww.github.io
GAMES_DIR=/opt/youban/repo/src/data/games
EOF'
# 王彪：填 key（在 Mac 的 session 或任意能 ssh 的地方）
ssh offcircle-cloud "sed -i 's|^GLM_API_KEY=.*|GLM_API_KEY=<你的key>|' /opt/youban/companion/.env && systemctl restart youban-companion"
```

key 为空时服务照样起，`provider` 自动回退 mock（日志会提示），填上 key 重启即切真 GLM。

## 4. systemd

```bash
ssh offcircle-cloud '
  cp /opt/youban/companion/deploy/youban-companion.service /etc/systemd/system/
  systemctl daemon-reload && systemctl enable --now youban-companion
  systemctl --no-pager status youban-companion | head -5
  curl -s http://127.0.0.1:8787/health'
```

## Steam 时长每日采集

```bash
ssh offcircle-cloud '
  cp /opt/youban/companion/deploy/youban-steam-collector.service /etc/systemd/system/
  cp /opt/youban/companion/deploy/youban-steam-collector.timer /etc/systemd/system/
  systemctl daemon-reload
  systemctl enable --now youban-steam-collector.timer
  systemctl start youban-steam-collector.service
  systemctl --no-pager status youban-steam-collector.service
  systemctl list-timers youban-steam-collector.timer'
```

`STEAM_API_KEY` 未确认并填写前不要启用 timer。手动跑一次等价命令：`cd /opt/youban/companion && npm run collect:steam`。

## 5. 本机接上（个人内测）

```bash
ssh -N -L 8787:127.0.0.1:8787 offcircle-cloud      # 开着不关
```

客户端默认找 `http://127.0.0.1:8787`，隧道一开，Electron / 本地 preview 的「攻略簿」自动连上线上服务，簿存进线上 Supabase。

## 6. 验收

```bash
ssh offcircle-cloud '
  curl -s -H "x-yb-device: smoke" http://127.0.0.1:8787/api/companion/black_myth_wukong | head -c 300; echo
  docker exec supabase-db psql -U postgres -c "select id, device_id, game_id, turns from companion_sessions;"
  journalctl -u youban-companion -n 20 --no-pager'
```

## 回滚

`systemctl disable --now youban-companion`；表可保留；`youban-bff`（8302）全程未动。
