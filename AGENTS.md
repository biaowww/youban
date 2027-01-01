# AGENTS.md — 游伴 YouBan

给 Codex 的项目工作手册。开 Codex 时在**项目根目录**启动，它会自动读到本文件。

## 这是什么

游伴 YouBan — 帮玩家快速体验超长 3A 游戏的**进度陪伴**应用，面向中国市场本地化。当前 17 款游戏（买手店式多平台精选）。**技术总览与开发路径见 Drive 文档库 `元艺极客和超元/游伴YouBan/03-技术/游伴YouBan-技术总览与开发路径.md`**（先读这份）。

## 文档在哪里（2026-10-09 起）

产品文档与设计物料**不在本仓库**，canonical 在 Google Drive 业务文档库 `元艺极客和超元/游伴YouBan/`（飞书 `超元master/游伴YouBan/` 为团队镜像）。开发时通过 gdrive MCP 挂载 biaoOS 总线读取。目录：01-产品（PRD）、02-设计（UI 设计文档 + 高保真原型 + 截图 + 品牌资产）、03-技术（总览/攻略簿 AI/账号/进度识别/跨端 + 调研笔记）、04-运营合规、05-发布（安装包）、09-历史留档。入口导读：`00-导读/游伴YouBan-文档地图.md`。

## 关联位置速查

| 位置 | 路径 | 作用 |
|---|---|---|
| **工程代码（本仓库）** | Mac 主开发 `/Volumes/macSSD/offcircle_dev(macSSD)/youban/youban`；PC 备用 `E:\claude_project\youban`；GitHub `biaowww/youban`（`electron` 主线 / `tauri` 发布线） | 全部源码 + AI 协作手册，git 管版本 |
| **产品文档 canonical** | Google Drive `元艺极客和超元/游伴YouBan/` | PRD / 设计 / 技术 / 运营 / 发布 / 留档；改动先改这里 |
| **团队镜像** | 飞书云盘 `超元master/游伴YouBan/` | 给团队的镜像，可与 Drive 分化 |
| **中台总线** | Drive `biaoOS/domains/youban/`（AGENTS.md / memory.md / tasks.md） | 登记 / 记忆 / 任务清单，不存文档本体 |
| **Web 内测 demo** | https://biaowww.github.io/youban/ | v10 内测入口 |

## 分支模型（重要）

- **`electron`** — 本地开发 / QA 基准。`npm start` 跑得起来。日常改 UI、调数据在这条线。
- **`tauri`** — 正式 release（跨端：PC / iOS / Android）。从 electron 切出，**只多了 `src/src-tauri/`** 后端，前端共用。
- 规则：**`tauri` 不要合并回 `electron`**。UI/数据的改动在 electron 做完、验证 OK，再 cherry-pick / 同步到 tauri。
- **双机协议**：Mac 是主开发环境，PC 是备用环境，两边都是同一 GitHub 仓库的平等 clone。每次动手前先 `git pull`；完工后 commit + push 到对应分支。换机前由王彪确认改动已 push。

## 跑起来

```bash
cd src
npm install              # 首次 / 依赖变化
npm start                # electron 分支：开发运行
npm run build:ui         # 改了 renderer/*.jsx 后，重新预编译 dist/
# tauri 分支：
npm run tauri dev        # 需 Rust 工具链；等价 cargo tauri dev
npm run tauri build      # 桌面打包；首次先 cargo tauri icon ../logo.png
# iOS（须先安装并启动完整 Xcode，Command Line Tools 不够）：
npm run dev:ios-sim # 免实体 iPhone：自动选择 ARM Node、工作区 Rust、iOS 模拟器和生产 BFF
npm run dev:ios-sim -- --check # 只检查环境配置，不启动构建；YB_DEV_BFF / YB_IOS_SIMULATOR 可覆盖默认值
# 本机 Rust 装在工作区、未改系统 PATH；新 shell 先设：
export RUSTUP_HOME=/Volumes/macSSD/offcircle_dev(macSSD)/youban/.toolchain/rustup
export CARGO_HOME=/Volumes/macSSD/offcircle_dev(macSSD)/youban/.toolchain/cargo
# 使用原生 ARM Homebrew 与工作区 XcodeGen，避免 Intel /usr/local 权限问题：
export PATH="/opt/homebrew/bin:/Volumes/macSSD/offcircle_dev(macSSD)/youban/.toolchain/xcodegen/xcodegen/bin:$CARGO_HOME/bin:$PATH"
# Apple Silicon 使用上面的 ARM Node（可用 node -p 'process.arch' 复核）；
# src/rust-toolchain.toml 供 npm 与 Xcode 子进程共同选择 Rust，不依赖 shell 的默认 toolchain。
npm run tauri ios init   # 首次生成 Xcode 工程
npm run tauri ios dev    # 模拟器 / 真机开发验收
npm run tauri ios build  # iOS 发布构建
npm run tauri ios build -- --no-sign --archive-only  # 仅验证 Release Archive，不能上传 TestFlight
APPLE_DEVELOPMENT_TEAM=PQL262F734 npm run tauri ios build -- --export-method debugging  # 个人开发签名 IPA，非 TestFlight
# 付费个人团队 F668375R7W：iOS 专用配置 tauri.ios.conf.json 使用 com.offcircle.youban.beta，避免与旧免费团队冲突
APPLE_DEVELOPMENT_TEAM=F668375R7W npm run tauri ios build -- --no-sign --archive-only
xcodebuild -exportArchive -archivePath src-tauri/gen/apple/build/youban_iOS.xcarchive -exportPath src-tauri/gen/apple/build/testflight -exportOptionsPlist src-tauri/ExportOptions-TestFlight.plist -allowProvisioningUpdates
# 导出的是 App Store 分发签名 IPA（beta-reports-active=true），无需登记开发设备，可继续上传 TestFlight
# 当前实体机推荐 USB 链路（本机 BFF 端口示例 19000）：
# USB_IP=$(ipconfig getifaddr en12)
# APPLE_DEVELOPMENT_TEAM=PQL262F734 YB_DEV_BFF="http://$USB_IP:19000" npm run tauri ios dev -- --host "$USB_IP" '设备名'
# Wi-Fi 可用时也可用 en1 的 LAN_IP；仅联调时设置 YB_DEV_BFF，正常构建自动移除本地 HTTP 权限。
```

## TestFlight 内测（2027-01-01）

- 付费个人团队 `F668375R7W` 的 App Store Connect App 为「游伴 YouBan」（App ID `6855014291`），iOS Bundle ID 为 `com.offcircle.youban.beta`，与旧免费团队的开发包区分。
- `0.2.0 (0.2.0)` 已通过官方 Transporter 上传，并完成出口合规申报、关联内部群组「游伴内测」。测试组不自动分发后续 Xcode 构建。
- 发布包使用 Xcode 自动调用的 Cloud Managed Apple Distribution 证书；本机没有该证书私钥，不要改用手动签名重签。已验证的复用路径：`open -g -a Transporter 'src/src-tauri/gen/apple/build/testflight/游伴 YouBan.ipa'`，确认 App ID 后点 Deliver。无需创建或使用 App Store Connect API Key。
- 实体机已验收 TestFlight 安装与启动：`0.2.0 (0.2.0)` 可打开欢迎页、登录／注册入口及游客游戏库，无需连接 Mac 开发服务器。账号与 AI 的生产环境回归沿用此前隔离账号验收结论；本轮不代表全部 UI 验收完成，也未提交 App Store 上架审核。

## 真机开发状态（2026-12-27）

- 功能基线为 electron `dee2d1d`、tauri `40c3f49`，467 项 Vitest 与 2 项 Rust 安全测试通过；年度三页分享和新图标已完成。
- 当前个人 Apple Development 证书有效，Team ID 为 `PQL262F734`；设备为 iPhone 17 / iOS 27.3.1，开发者模式已开启，组织 TestFlight 仍等 D-U-N-S。
- **个人签名 App 已安装到实体 iPhone，并已实际打开登录页**。此前 `CoreDevice 12040 / 12051`、`CryptexKitHost.TatsuError 4` 在双端代理 / VPN 全部关闭后解除；若复发先查代理，不要先重装 Xcode 或改 Steam Key。
- Wi-Fi 地址 `192.168.1.183:1431` 无入站连接时，已验证 USB 链路 `169.254.44.177` 可用。健康检查、开发页面和真实登录页均已通过该链路验收，数据线需要保持连接。
- **独立生产后端 IPA 已无线安装并启动**：不要设置 `YB_DEV_BFF`，使用 `APPLE_DEVELOPMENT_TEAM=PQL262F734 npm run tauri ios build -- --export-method debugging`，前端与内嵌内容在包内，只连生产 HTTPS BFF，不依赖 Mac 开发服务器。`xcrun devicectl device install app --device <设备UDID> <IPA路径>` 可无线安装；`xcrun devicectl device process launch --device <设备UDID> com.offcircle.youban` 可启动。实体机已实际打开游戏库并保留 61% 本机进度。当前描述文件到期日为 2027-01-02，过期需重新签名安装；它不是 TestFlight。
- 系统代理可保持关闭；Steam Replay 的本机 BFF 通过 `127.0.0.1:7897` 独立通道访问，已验证年度接口 200。新 Key 只能存服务端或 macOS 钥匙串，不进仓库、文档或日志；不再要求注销或重申请。
- 实体机年度旅程分享和后续 UI 修整仍待做，不能把启动成功写成全部产品验收完成。

## 目录地图 — 什么事在哪做

| 要做的事 | 去这里 |
|---|---|
| 改界面 / 交互 / 样式 | `src/renderer/*.jsx`（改完跑 `npm run build:ui`）、`src/renderer/*.css`、`src/renderer/tokens/` |
| 加 / 改游戏内容数据 | `src/data/games/*.json`（新增游戏=丢一个 JSON，自动发现，无需注册） |
| Electron 外壳 / IPC | `src/main.js`、`src/preload.js`（仅 electron 分支） |
| Tauri 后端 / 命令 / 配置 | `src/src-tauri/`（仅 tauri 分支：`src/lib.rs` 命令、`tauri.conf.json`） |
| 对外 API（账号 / 进度 / AI 攻略簿 / Steam 时长） | `backend/bff/`（零依赖 Node；部署见 `backend/README.md`） |
| 策划 / 架构 / 方案文档 | Drive `游伴YouBan/03-技术/`（入口：技术总览与开发路径） |
| 设计稿参考（只读） | Drive `游伴YouBan/02-设计/高保真原型/`（整夹下载后双击 HTML 可开） |
| **v10 新版 UI 落地** | **动手前必读 Drive `游伴YouBan/02-设计/v10-新版UI-实施说明.md`**（定稿原型 `高保真原型/游伴 v10 新版UI完整稿.html`）。铁律：新分支开发、v9 界面只加不改、数据 schema 不动 |

## 架构要点（改之前先懂这几条）

- **数据源唯一**：`src/data/games/*.json`。UI 不直接读它，先经 `src/renderer/app.jsx` 的 **`adaptGame()`** 适配成视图模型（src 字段 → 短字段）。改了 JSON 的字段名要同步改 adaptGame。
- **数据加载环境自适应**：`loadRawGames()` 检测到 `window.__TAURI__` 用 Tauri `invoke`，否则用 Electron `window.gameAPI`。**所以同一套 renderer 两个分支通用**。`content.js` 启动先取内嵌 / 缓存数据，后台按 BFF `/api/content/manifest` 哈希增量更新，断网保留最后可用缓存，不覆盖玩家进度。
- **前端无运行时 Babel**：`*.jsx` 由 `src/build-ui.js`（`npm run build:ui`）预编译成 `src/renderer/dist/*.js`，配合本地 `vendor/react*.min.js`，离线、启动快。**`dist/` 是产物，改的是 `*.jsx`，记得重编译。**
- 屏幕状态机在 `app.jsx` 的 `YBApp`：开屏 → 登录 → 游戏库 → 进度/历程/舆情三 Tab + 各抽屉。
- **登录是真的**（2026-09-30 起）：内测账号经对外 API（`backend/bff`）→ Supabase Auth，进度与攻略簿跨端同步；客户端侧逻辑在 `src/renderer/account.js`。微信 / 手机号 / PS / Nintendo 尚未接通，界面如实标注。Steam OpenID 绑定与时长周报在 `electron` 开发线，部署需执行 `0003_steam_playtime.sql`、配置服务端 `STEAM_API_KEY` 并启用采集 timer；Key 绝不进客户端。年度旅程优先读取 Steam 官方 Replay（2023 起），含 12 个月真实秒数、游戏占比与成就，统计截止时间和隐私口径必须明示；快照片段只用于周报或更早年度，绝不冒充完整年度。三页海报支持暖金 / 陶橙 / 青绿配色与 1080×1440 PNG，`annualDemo=1` 仅用于显式标注的设计预览。截图分享模式隐藏配色与工具；统计说明只放在年度入口 `i` 信息窗，不进入分享正文。品牌图标当前为「同行坐标」，源文件 `assets/youban-mark.svg`，`logo.png` 由它生成，其他候选在 Drive `02-设计/品牌资产/`。见 Drive `游伴YouBan/03-技术/游伴YouBan-账号与数据永久化设计.md`。
- **宽屏（≥1024px）走 `DesktopShell` 三栏**（`desktop.jsx`），窄屏走手机壳；同一套代码。

## 约定 / 注意

- 不要把 `index.html` 直接用浏览器 file:// 打开看——它需要数据后端（Electron/Tauri），裸开会显示"无可用数据源"。要预览设计用 Drive 文档库 `02-设计/高保真原型/` 里的 HTML 原型。
- `src/renderer/vendor/babel.min.js` 已弃用（改预编译），`.gitignore` 已排除。
- 本仓库**只放工程代码与 AI 协作必需文件**。产品文档、设计稿、调研、安装包统一在 Drive 文档库 `元艺极客和超元/游伴YouBan/`（2026-10-09 迁出，git 历史可找回）。效率插件的 `dashboard.html`、`TASKS.md` 等不属于这里，已在 `.gitignore` 排除。
- 文档/标题用纯黑、加粗强调（项目主理人偏好）。
