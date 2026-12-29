/* ============================================================
   游伴 YouBan · 应用入口（Electron）
   - 数据源不变：src/data/games/*.json，经 window.gameAPI(IPC) 加载
   - adaptGame：把 src JSON 映射为设计稿组件所需的视图模型
   - 复用 design 的 React 组件（components.jsx / screens.jsx）
   ============================================================ */
/* hooks（useState/useEffect）由 components.js 全局声明，预编译为普通脚本时直接复用 */
/* 数据层 adaptGame / loadRawGames 已抽到 renderer/adapt.js（普通脚本，先于 dist/app.js 引入），
   这里直接复用全局 adaptGame / loadRawGames。改游戏 JSON 字段名时去 adapt.js 同步。 */

/* ───────── 进度持久化（localStorage）─────────
   语义（王彪 2026-09 拍板）：拖到哪存到哪 —— 波形/滑块拖动即视为「我的进度」。
   载入时把存档值回填进 adaptGame 产出的 currentPct，让游戏库卡片、Hero 数据、
   防剧透基准与实际进度同一口径（否则库里 61% 进去 88% 会割裂）。
   存储不可用（隐私模式 / 被禁用）时静默降级为不记忆，不影响功能。 */
const PROGRESS_KEY = 'yb_progress';
function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {};
  } catch (e) {
    return {};
  }
}
function saveProgress(id, pct) {
  if (!id) return;
  try {
    const all = loadProgress();
    all[id] = pct;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
  } catch (e) {/* noop */}
}

/* ───────── v10 保险丝：v10 运行时崩溃 → 自动回落 v9，绝不白屏 ───────── */
class V10Boundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      err: false
    };
  }
  static getDerivedStateFromError() {
    return {
      err: true
    };
  }
  componentDidCatch(e, info) {
    console.error('[v10] 渲染崩溃，已自动回落 v9：', e, info && info.componentStack);
    if (this.props.onCrash) this.props.onCrash();
  }
  render() {
    return this.state.err ? null : this.props.children;
  }
}

/* ───────── 宽屏判定：≥1024px 用桌面三栏壳（DesktopShell），否则手机壳 ─────────
   跟随窗口实时切换；localStorage.yb_layout = 'phone' | 'desk' 可强制（演示 / 调试）。
   测试环境（jsdom）无 matchMedia → 恒为窄屏，既有用例不受影响。 */
const WIDE_QUERY = '(min-width: 1024px)';
function useWideLayout() {
  const forced = () => {
    try {
      return localStorage.getItem('yb_layout');
    } catch (e) {
      return null;
    }
  };
  const calc = () => {
    const f = forced();
    if (f === 'phone') return false;
    if (f === 'desk') return true;
    return !!(window.matchMedia && window.matchMedia(WIDE_QUERY).matches);
  };
  const [wide, setWide] = useState(calc);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(WIDE_QUERY);
    const on = () => setWide(calc());
    if (mq.addEventListener) mq.addEventListener('change', on);else mq.addListener(on);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', on);else mq.removeListener(on);
    };
  }, []);
  return wide;
}

/* ───────── 游戏内顶栏 ───────── */
function GameTopBar({
  game,
  onBack,
  onSwitch,
  theme,
  setTheme,
  onV10
}) {
  /* 与 v10 顶栏统一语言：无框返回键 + 游戏名（点开切换）+ 右侧一组小圆钮。
     原先是 4 个大小不一的厚胶囊，挤且杂（王彪 2026-09 反馈）。 */
  const dark = theme === 'game';
  return /*#__PURE__*/React.createElement("div", {
    className: "gtopbar"
  }, /*#__PURE__*/React.createElement("button", {
    className: "gt-back",
    onClick: onBack
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "back",
    size: 15
  }), "\u6E38\u620F\u5E93"), /*#__PURE__*/React.createElement("button", {
    className: "gt-title",
    onClick: onSwitch,
    title: "\u5207\u6362\u6E38\u620F"
  }, game.short, /*#__PURE__*/React.createElement(Icon, {
    name: "chevd",
    size: 13
  })), /*#__PURE__*/React.createElement("div", {
    className: "gt-ctls"
  }, onV10 && /*#__PURE__*/React.createElement("button", {
    className: "gt-ctl",
    onClick: onV10,
    title: "\u5207\u5230 v10 \u65B0\u7248\u754C\u9762"
  }, "v10"), /*#__PURE__*/React.createElement("button", {
    className: "gt-ctl",
    onClick: () => setTheme(dark ? 'light' : 'game'),
    title: dark ? '当前：游戏主题色' : '当前：浅色'
  }, /*#__PURE__*/React.createElement(Icon, {
    name: dark ? 'swatch' : 'sun',
    size: 13
  }))));
}

/* ───────── 切换游戏底部面板 ───────── */
function GameSwitchSheet({
  games,
  gi,
  onPick,
  onClose
}) {
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "scrim show",
    onClick: onClose
  }), /*#__PURE__*/React.createElement("div", {
    className: "drawer themed show",
    style: {
      maxHeight: '72%'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "drawer-grip"
  }), /*#__PURE__*/React.createElement("div", {
    className: "drawer-head"
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      fontSize: 18
    }
  }, "\u5207\u6362\u6E38\u620F")), /*#__PURE__*/React.createElement("div", {
    className: "gsheet-list"
  }, games.map((g, i) => /*#__PURE__*/React.createElement("div", {
    key: g.id,
    className: 'gsheet-row' + (i === gi ? ' on' : ''),
    onClick: () => onPick(i)
  }, /*#__PURE__*/React.createElement("img", {
    src: g.poster,
    alt: "",
    onError: e => e.target.style.opacity = .2
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "nm"
  }, g.short), /*#__PURE__*/React.createElement("div", {
    className: "mt"
  }, g.currentPct, "% \xB7 ", g.hoursMain, "h \xB7 ", g.titleSub)), i === gi && /*#__PURE__*/React.createElement(Icon, {
    name: "check",
    size: 18,
    style: {
      color: 'var(--accent)'
    }
  }))))));
}

/* ───────── 应用主体（手机外壳 + 屏幕状态机） ───────── */
function YBApp({
  games,
  gi,
  view,
  setView,
  tab,
  setTab,
  value,
  setValue,
  theme,
  setTheme,
  enter,
  stage,
  setStage,
  mp,
  onLogin,
  onLogout
}) {
  const game = games[gi];
  const [boss, setBoss] = useState(null);
  const [entry, setEntry] = useState(null);
  const [switcher, setSwitcher] = useState(false);
  const [profile, setProfile] = useState(false);
  const [connect, setConnect] = useState(null);
  /* v10 新版 UI 开关（feature/v10-ui）：默认开，可切回 v9；v9 渲染路径原样保留 */
  const [v10on, setV10on] = useState(() => {
    try {
      return localStorage.getItem('yb_v10') !== '0';
    } catch (e) {
      return true;
    }
  });
  const switchV10 = on => {
    setV10on(on);
    try {
      localStorage.setItem('yb_v10', on ? '1' : '0');
    } catch (e) {/* noop */}
  };
  const th = game.theme;
  const vars = {
    '--g-bg': th.bg,
    '--g-card': th.card,
    '--g-accent': th.accent,
    '--g-accent2': th.accent2,
    '--g-text': th.text
  };
  const brand = stage !== 'app';
  const cls = 'yb-app' + (theme === 'light' && !brand ? ' light' : '') + (mp ? ' mp' : '');
  if (brand) {
    return /*#__PURE__*/React.createElement("div", {
      className: cls,
      style: vars
    }, /*#__PURE__*/React.createElement("div", {
      className: "yb-island"
    }), /*#__PURE__*/React.createElement(StatusBar, null), stage === 'splash' ? /*#__PURE__*/React.createElement(SplashScreen, {
      onEnter: () => setStage('login')
    }) : /*#__PURE__*/React.createElement(LoginScreen, {
      onLogin: onLogin || (() => setStage('app'))
    }), /*#__PURE__*/React.createElement("div", {
      className: "yb-home"
    }));
  }
  let screen;
  if (tab === 'journey') screen = /*#__PURE__*/React.createElement(JourneyScreen, {
    game: game,
    value: value,
    setValue: setValue
  });else if (tab === 'senti') screen = /*#__PURE__*/React.createElement(SentimentScreen, {
    game: game
  });else screen = /*#__PURE__*/React.createElement(ProgressScreen, {
    game: game,
    value: value,
    setValue: setValue,
    openBoss: setBoss,
    openEntry: setEntry
  });
  return /*#__PURE__*/React.createElement("div", {
    className: cls,
    style: vars
  }, /*#__PURE__*/React.createElement("div", {
    className: "yb-island"
  }), /*#__PURE__*/React.createElement(StatusBar, null), view === 'library' ? /*#__PURE__*/React.createElement("div", {
    className: "yb-viewport"
  }, /*#__PURE__*/React.createElement(LibraryScreen, {
    games: games,
    gi: gi,
    enter: enter,
    onProfile: () => setProfile(true)
  })) : v10on && window.V10App ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(V10Boundary, {
    onCrash: () => switchV10(false)
  }, /*#__PURE__*/React.createElement(V10App, {
    game: game,
    games: games,
    value: value,
    setValue: setValue,
    onBack: () => setView('library'),
    onSwitchToV9: () => switchV10(false),
    openBoss: setBoss,
    openEntry: setEntry,
    theme: theme,
    setTheme: setTheme
  })), /*#__PURE__*/React.createElement(BossDrawer, {
    game: game,
    boss: boss,
    onClose: () => setBoss(null)
  }), /*#__PURE__*/React.createElement(EntryDetail, {
    game: game,
    entry: entry,
    onClose: () => setEntry(null),
    onStart: setValue
  })) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(GameTopBar, {
    game: game,
    onBack: () => setView('library'),
    onSwitch: () => setSwitcher(true),
    theme: theme,
    setTheme: setTheme,
    onV10: () => switchV10(true)
  }), /*#__PURE__*/React.createElement("div", {
    className: "yb-viewport"
  }, screen, /*#__PURE__*/React.createElement(TabBar, {
    tab: tab,
    setTab: setTab
  })), /*#__PURE__*/React.createElement(BossDrawer, {
    game: game,
    boss: boss,
    onClose: () => setBoss(null)
  }), /*#__PURE__*/React.createElement(EntryDetail, {
    game: game,
    entry: entry,
    onClose: () => setEntry(null),
    onStart: setValue
  }), switcher && /*#__PURE__*/React.createElement(GameSwitchSheet, {
    games: games,
    gi: gi,
    onPick: i => {
      enter(i, true);
      setSwitcher(false);
    },
    onClose: () => setSwitcher(false)
  })), profile && /*#__PURE__*/React.createElement("div", {
    className: "profile-overlay"
  }, /*#__PURE__*/React.createElement(MeScreen, {
    games: games,
    onClose: () => setProfile(false),
    theme: theme,
    setTheme: setTheme,
    game: game,
    onConnect: p => setConnect(p),
    onLogout: () => {
      setProfile(false);
      if (onLogout) onLogout();
    }
  })), connect && /*#__PURE__*/React.createElement(PlatformConnect, {
    platform: connect,
    onClose: () => setConnect(null),
    onDone: () => setConnect(null)
  }), /*#__PURE__*/React.createElement("div", {
    className: "yb-home"
  }));
}

/* ───────── 根：加载数据 → 渲染 ───────── */
function Root() {
  const [games, setGames] = useState(null);
  const [err, setErr] = useState(null);
  const [gi, setGi] = useState(0);
  const giRef = useRef(gi);
  useEffect(() => {
    giRef.current = gi;
  }, [gi]);
  const [view, setView] = useState('library');
  const [tab, setTab] = useState('progress');
  const [value, setValue] = useState(0);
  const [theme, setTheme] = useState('light');
  /* 已登录（本机存有会话）→ 跳过开屏与登录，直接进应用 */
  const A = window.YBAccount;
  const [stage, setStage] = useState(() => A && A.current && A.current() ? 'app' : 'splash');
  const [user, setUser] = useState(() => A && A.current ? A.current() : null);
  useEffect(() => A && A.onChange ? A.onChange(setUser) : undefined, []);
  const wide = useWideLayout();
  useEffect(() => {
    let dead = false;
    const present = (raws, previous) => {
      const stored = loadProgress();
      const oldPct = new Map((previous || []).map(g => [g.id, g.currentPct]));
      return raws.map(adaptGame).map(g => ({
        ...g,
        currentPct: typeof stored[g.id] === 'number' ? stored[g.id] : oldPct.has(g.id) ? oldPct.get(g.id) : g.currentPct
      }));
    };
    (async () => {
      try {
        const raws = await loadRawGames();
        if (!raws || !raws.length) throw new Error('未发现任何游戏数据 (src/data/games/*.json)');
        const initial = window.YBContent ? window.YBContent.cached(raws) : raws;
        const adapted = present(initial);
        if (window.YBSteamClient && window.YBSteamFixtures) {
          window.__YB_STEAM_MOCK__ = new window.YBSteamClient.MockSteamClient(window.YBSteamFixtures.buildFixtures(initial));
        }
        if (dead) return;
        setGames(adapted);
        setValue(adapted[0].currentPct);
        if (window.YBContent) {
          window.YBContent.refresh(raws).then(result => {
            if (dead || !result.updated) return;
            setGames(prev => {
              const selected = prev[giRef.current] && prev[giRef.current].id;
              const next = present(result.games, prev);
              const index = next.findIndex(g => g.id === selected);
              if (index < 0) {
                setGi(0);
                setValue(next[0].currentPct);
              } else if (index !== giRef.current) setGi(index);
              return next;
            });
          }).catch(() => {});
        }
      } catch (e) {
        if (!dead) setErr(e && e.message ? e.message : String(e));
      }
    })();
    return () => {
      dead = true;
    };
  }, []);

  /* 进度落盘：停手 300ms 后写 localStorage 并同步回游戏对象。
     防抖是为了拖动过程不狂写存储、不逐帧重渲染整棵树。 */
  useEffect(() => {
    if (!games) return;
    const g = games[gi];
    if (!g || g.currentPct === value) return;
    const t = setTimeout(() => {
      saveProgress(g.id, value);
      /* 已登录 → 同步到云端（断网会进待发队列，下次联网补发）；游客只存本机 */
      if (A && A.current && A.current()) A.pushProgress(g.id, value).catch(() => {});
      setGames(prev => prev.map((x, i) => i === gi ? Object.assign({}, x, {
        currentPct: value
      }) : x));
    }, 300);
    return () => clearTimeout(t);
  }, [value, gi, games]);

  /* 登录后对账：云端进度为准，本机独有的推上去；顺带把这台设备上未登录时写的攻略簿认领到账号名下。
     已登录账号没有记录的游戏一律从 0 起（游戏 JSON 里的 currentPct 只是演示默认值，不是这个人的进度）。 */
  const gamesReady = !!games;
  const uid = user ? user.id : '';
  useEffect(() => {
    if (!gamesReady || !uid || !A) return undefined;
    let dead = false;
    (async () => {
      try {
        const merged = await A.syncProgress(loadProgress());
        if (dead || !merged) return;
        try {
          localStorage.setItem(PROGRESS_KEY, JSON.stringify(merged));
        } catch (e) {/* noop */}
        const pctOf = id => typeof merged[id] === 'number' ? merged[id] : 0;
        setGames(prev => prev.map(g => Object.assign({}, g, {
          currentPct: pctOf(g.id)
        })));
        setGi(i => {
          setValue(pctOf(games[i].id));
          return i;
        });
        A.claimDevice().catch(() => {});
      } catch (e) {/* 离线或服务不可达：继续用本机数据，下次再对账 */}
    })();
    return () => {
      dead = true;
    };
  }, [gamesReady, uid]);
  const onLogin = () => setStage('app');
  const onLogout = () => {
    setView('library');
    setStage('login');
  };

  /* 调试用全局快照，跟随最新进度 */
  useEffect(() => {
    if (games) window.YB = {
      games
    };
  }, [games]);
  if (err) return /*#__PURE__*/React.createElement("div", {
    className: "boot"
  }, /*#__PURE__*/React.createElement("div", {
    className: "boot-card"
  }, /*#__PURE__*/React.createElement("b", null, "\u6570\u636E\u52A0\u8F7D\u5931\u8D25"), /*#__PURE__*/React.createElement("span", null, err)));
  if (!games) return /*#__PURE__*/React.createElement("div", {
    className: "boot"
  }, /*#__PURE__*/React.createElement("div", {
    className: "boot-card"
  }, /*#__PURE__*/React.createElement("span", {
    className: "boot-spin"
  }), "\u52A0\u8F7D\u4E2D\u2026"));
  const enter = (i, keepTab) => {
    setGi(i);
    setValue(games[i].currentPct);
    setView('game');
    if (!keepTab) setTab('progress');
  };

  /* 宽屏（≥1024px，网页 / 桌面窗口）走 DesktopShell 三栏；手机与 Electron 窄窗走手机壳。
     调试可强制：localStorage.yb_layout = 'phone' | 'desk' */
  if (wide && window.DesktopShell) {
    return /*#__PURE__*/React.createElement(DesktopShell, {
      games: games,
      gi: gi,
      enter: enter,
      value: value,
      setValue: setValue,
      theme: theme,
      setTheme: setTheme,
      stage: stage,
      setStage: setStage,
      user: user,
      onLogin: onLogin,
      onLogout: onLogout
    });
  }
  return /*#__PURE__*/React.createElement(YBApp, {
    games: games,
    gi: gi,
    view: view,
    setView: setView,
    tab: tab,
    setTab: setTab,
    value: value,
    setValue: setValue,
    theme: theme,
    setTheme: setTheme,
    enter: enter,
    stage: stage,
    setStage: setStage,
    onLogin: onLogin,
    onLogout: onLogout
  });
}
Object.assign(window, {
  YBApp,
  GameTopBar,
  GameSwitchSheet,
  Root
});
if (!window.__YB_NO_AUTOMOUNT__) {
  ReactDOM.createRoot(document.getElementById('root')).render(/*#__PURE__*/React.createElement(Root, null));
}