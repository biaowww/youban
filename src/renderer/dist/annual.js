const ANNUAL_DEMO = {
  year: 2026,
  status: 'ready',
  precision: 'official',
  source: 'steam_replay',
  demo: true,
  totalSeconds: 327 * 3600,
  totalMinutes: 327 * 60,
  totalSessions: 156,
  activeCount: 24,
  newProjectCount: 7,
  achievements: 86,
  achievementGames: 17,
  rareAchievements: 7,
  badges: 4,
  reviews: 2,
  screenshots: 12,
  games: [{
    appId: '2358720',
    name: '黑神话：悟空',
    sharePercent: 24.7,
    sessions: 32
  }, {
    appId: '1245620',
    name: 'Elden Ring',
    sharePercent: 17.3,
    sessions: 26
  }, {
    appId: '1172380',
    name: 'STAR WARS Jedi: Fallen Order',
    sharePercent: 11.8,
    sessions: 19
  }],
  monthly: [null, null, null, null, null, 14, 32, 43, 52, 68, 60, 77].map((value, index) => ({
    month: index + 1,
    minutes: value == null ? null : value * 60
  })),
  topMonth: {
    month: 12,
    minutes: 77 * 60
  },
  platforms: {
    windows: 72.4,
    mac: 14.6,
    deck: 8.2,
    controller: 18.3
  },
  tags: [{
    name: 'Souls-like',
    weight: 24
  }, {
    name: 'Turn-Based Combat',
    weight: 19.9
  }, {
    name: 'Stealth',
    weight: 16.7
  }, {
    name: 'Story Rich',
    weight: 14.2
  }],
  coverage: {
    from: '2026-01-01',
    to: '2026-12-14',
    scope: 'steam_replay_year',
    note: 'Steam Replay 不含离线、私密游戏与非游戏软件时长'
  },
  summary: '这一年，你在 Steam 留下了 327.0 小时、24 款游玩项目。最常相伴的是《黑神话：悟空》，占年度 24.70% 的时光。'
};
const ANNUAL_THEMES = [{
  id: 'gold',
  name: '暖金档案',
  color: '#C4A35A'
}, {
  id: 'clay',
  name: '陶橙随行',
  color: '#D9683C'
}, {
  id: 'jade',
  name: '青绿旅途',
  color: '#6E9B7B'
}];
function annualDemo() {
  return new URLSearchParams(window.location.search).get('annualDemo') === '1';
}
function annualTheme() {
  const value = new URLSearchParams(window.location.search).get('annualTheme');
  return ANNUAL_THEMES.some(theme => theme.id === value) ? value : 'gold';
}
function annualHours(minutes) {
  return (Math.round(Number(minutes || 0) / 6) / 10).toFixed(1);
}
function annualGameMetric(game) {
  return game.sharePercent != null ? `${Number(game.sharePercent).toFixed(2)}% 年度占比` : `${annualHours(game.minutes)} 小时`;
}
function annualError(error) {
  const message = error?.message || '';
  if (message === 'not found') return '年度服务尚未更新，请先更新本机后端再试。';
  return message || '年度报告读取失败，请稍后重试。';
}
function annualBlobData(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
async function annualCover(appId) {
  const url = window.YBAnnualPoster.coverUrl(appId);
  if (!url) return null;
  const response = await fetch(url, {
    mode: 'cors'
  });
  if (!response.ok) throw new Error('cover');
  return annualBlobData(await response.blob());
}
function annualImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}
function annualPng(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG 生成失败')), 'image/png'));
}
function annualDownload(blob, year, page) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `游伴-${year}-年度旅程-0${page + 1}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function annualExport(report, page, theme) {
  const covers = {};
  await Promise.all(report.games.slice(0, 3).map(async game => {
    try {
      covers[game.appId] = await annualCover(game.appId);
    } catch {/* 无封面时使用排版卡 */}
  }));
  const svg = window.YBAnnualPoster.render(report, covers, {
    page,
    palette: theme
  });
  const image = await annualImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1440;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('当前环境无法生成 PNG');
  context.drawImage(image, 0, 0, 1080, 1440);
  const png = await annualPng(canvas);
  const file = new File([png], `游伴-${report.year}-年度旅程-0${page + 1}.png`, {
    type: 'image/png'
  });
  if (navigator.share && navigator.canShare && navigator.canShare({
    files: [file]
  })) {
    try {
      await navigator.share({
        files: [file],
        title: `我的 ${report.year} 游伴年度旅程`
      });
      return '已打开系统分享';
    } catch (error) {
      if (error.name === 'AbortError') return '已取消分享';
    }
  }
  annualDownload(png, report.year, page);
  return `第 ${page + 1} 页 PNG 已保存`;
}
function AnnualReportContent({
  report,
  page = 0,
  theme = 'gold',
  presentation = false
}) {
  const maxMonth = Math.max(1, ...(report.monthly || []).map(month => month.minutes || 0));
  return /*#__PURE__*/React.createElement("article", {
    className: `annual-content annual-page-${page}`,
    "data-theme": theme
  }, page === 0 && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("section", {
    className: "annual-hero"
  }, /*#__PURE__*/React.createElement("div", {
    className: "annual-kicker"
  }, "YEAR IN PLAY \xB7 \u5E74\u5EA6\u65C5\u7A0B\u6863\u6848"), /*#__PURE__*/React.createElement("div", {
    className: "annual-year-row"
  }, /*#__PURE__*/React.createElement("b", null, report.year), /*#__PURE__*/React.createElement("span", null, "\u628A\u6BCF\u4E00\u5C40", /*#__PURE__*/React.createElement("br", null), "\u7559\u6210\u5750\u6807")), /*#__PURE__*/React.createElement("div", {
    className: "annual-hero-stats"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, annualHours(report.totalMinutes)), /*#__PURE__*/React.createElement("span", null, "\u5C0F\u65F6")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, report.activeCount), /*#__PURE__*/React.createElement("span", null, "\u6D3B\u8DC3\u9879\u76EE")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, report.newProjectCount), /*#__PURE__*/React.createElement("span", null, "\u65B0\u65C5\u7A0B"))), /*#__PURE__*/React.createElement("div", {
    className: "annual-ticket"
  }, "NO. ", report.year, " \xB7 01")), report.demo && /*#__PURE__*/React.createElement("div", {
    className: "annual-demo-note"
  }, "\u8BBE\u8BA1\u6F14\u793A\u6570\u636E \xB7 \u4E0D\u662F\u4F60\u7684\u771F\u5B9E\u5E74\u5EA6\u62A5\u544A"), report.status === 'partial' && !report.demo && /*#__PURE__*/React.createElement("div", {
    className: "annual-coverage-note"
  }, "\u5F53\u524D\u4E3A\u5FEB\u7167\u7247\u6BB5\uFF0C\u4E0D\u662F\u5B98\u65B9\u5B8C\u6574\u5E74\u5EA6\u56DE\u987E\u3002"), /*#__PURE__*/React.createElement("section", {
    className: "annual-games"
  }, report.games.length ? report.games.slice(0, 3).map((game, index) => {
    const cover = window.YBAnnualPoster.coverUrl(game.appId);
    return /*#__PURE__*/React.createElement("div", {
      className: "annual-game",
      key: game.appId
    }, /*#__PURE__*/React.createElement("div", {
      className: "annual-game-cover"
    }, cover ? /*#__PURE__*/React.createElement("img", {
      src: cover,
      crossOrigin: "anonymous",
      alt: "",
      onError: event => {
        event.target.style.display = 'none';
      }
    }) : /*#__PURE__*/React.createElement("span", null, "0", index + 1), /*#__PURE__*/React.createElement("b", null, "0", index + 1)), /*#__PURE__*/React.createElement("h3", null, game.name), /*#__PURE__*/React.createElement("p", null, annualGameMetric(game)));
  }) : /*#__PURE__*/React.createElement("div", {
    className: "annual-empty"
  }, "\u8BB0\u5F55\u521A\u521A\u542F\u7A0B\u3002\u4E0B\u4E00\u4EFD\u8BB0\u5F55\u5230\u6765\u540E\uFF0C\u8FD9\u91CC\u4F1A\u51FA\u73B0\u4F60\u7684\u5E74\u5EA6\u53D8\u5316\u3002")), /*#__PURE__*/React.createElement("p", {
    className: "annual-summary"
  }, report.summary), report.achievements != null && /*#__PURE__*/React.createElement("div", {
    className: "annual-highlight"
  }, /*#__PURE__*/React.createElement("b", null, report.achievements, /*#__PURE__*/React.createElement("small", null, "\u4E2A\u5E74\u5EA6\u6210\u5C31")), /*#__PURE__*/React.createElement("span", null, report.totalSessions || 0, " \u6B21\u51FA\u53D1", /*#__PURE__*/React.createElement("br", null), report.rareAchievements || 0, " \u4E2A\u7A00\u6709\u6210\u5C31"))), page === 1 && /*#__PURE__*/React.createElement("section", {
    className: "annual-rhythm"
  }, /*#__PURE__*/React.createElement("div", {
    className: "annual-page-heading"
  }, /*#__PURE__*/React.createElement("span", null, "02 \xB7 MONTHLY RHYTHM"), /*#__PURE__*/React.createElement("h2", null, "\u6BCF\u4E00\u5C40\uFF0C", /*#__PURE__*/React.createElement("br", null), "\u90FD\u6709\u81EA\u5DF1\u7684\u65F6\u8282"), /*#__PURE__*/React.createElement("p", null, report.year, " \u7684\u5341\u4E8C\u4E2A\u6708\uFF0C\u4E0D\u662F\u4E00\u6761\u76F4\u7EBF\u3002")), report.topMonth && /*#__PURE__*/React.createElement("div", {
    className: "annual-month-winner"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", null, "\u5E74\u5EA6\u9AD8\u5CF0 \xB7 ", report.topMonth.month, " \u6708"), /*#__PURE__*/React.createElement("b", null, annualHours(report.topMonth.minutes), /*#__PURE__*/React.createElement("small", null, "\u5C0F\u65F6"))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, report.totalSessions || 0), /*#__PURE__*/React.createElement("span", null, "\u6B21\u6E38\u73A9\u51FA\u53D1"))), /*#__PURE__*/React.createElement("div", {
    className: "annual-monthly"
  }, /*#__PURE__*/React.createElement("div", {
    className: "annual-section-head"
  }, /*#__PURE__*/React.createElement("h3", null, "\u6708\u5EA6\u8282\u594F"), /*#__PURE__*/React.createElement("span", null, report.precision === 'official' ? '官方月度秒数' : report.precision === 'estimated' ? '区间均摊估算' : '快照差值')), /*#__PURE__*/React.createElement("div", {
    className: "annual-chart"
  }, (report.monthly || []).map(month => /*#__PURE__*/React.createElement("div", {
    className: "annual-month",
    key: month.month
  }, /*#__PURE__*/React.createElement("span", {
    className: "annual-month-value"
  }, month.minutes == null ? '' : annualHours(month.minutes)), /*#__PURE__*/React.createElement("div", {
    className: "annual-month-track"
  }, month.minutes == null ? /*#__PURE__*/React.createElement("i", {
    className: "missing"
  }) : /*#__PURE__*/React.createElement("i", {
    style: {
      height: `${Math.max(3, month.minutes / maxMonth * 100)}%`
    },
    className: report.topMonth?.month === month.month ? 'top' : ''
  })), /*#__PURE__*/React.createElement("span", null, month.month, "\u6708"))))), /*#__PURE__*/React.createElement("div", {
    className: "annual-ranking"
  }, /*#__PURE__*/React.createElement("h3", null, "\u6700\u5E38\u76F8\u4F34 ", /*#__PURE__*/React.createElement("span", null, report.source === 'steam_replay' ? '按年度占比' : '按记录时长')), report.games.slice(0, presentation ? 3 : 5).map((game, index) => /*#__PURE__*/React.createElement("div", {
    className: "annual-rank-row",
    key: game.appId
  }, /*#__PURE__*/React.createElement("span", null, "0", index + 1), /*#__PURE__*/React.createElement("b", null, game.name), /*#__PURE__*/React.createElement("em", null, annualGameMetric(game))))), report.demo && /*#__PURE__*/React.createElement("div", {
    className: "annual-demo-note"
  }, "\u8BBE\u8BA1\u6F14\u793A\u6570\u636E \xB7 \u4E0D\u662F\u4F60\u7684\u771F\u5B9E\u5E74\u5EA6\u62A5\u544A")), page === 2 && /*#__PURE__*/React.createElement("section", {
    className: "annual-preferences"
  }, /*#__PURE__*/React.createElement("div", {
    className: "annual-page-heading"
  }, /*#__PURE__*/React.createElement("span", null, "03 \xB7 YOUR PLAY STYLE"), /*#__PURE__*/React.createElement("h2", null, "\u4F60\u7684\u504F\u597D\uFF0C", /*#__PURE__*/React.createElement("br", null), "\u6B63\u5728\u6210\u5F62"), /*#__PURE__*/React.createElement("p", null, "\u6765\u81EA\u771F\u5B9E\u6E38\u73A9\uFF0C\u4E0D\u662F AI \u6027\u683C\u5224\u65AD\u3002")), /*#__PURE__*/React.createElement("div", {
    className: "annual-tags"
  }, (report.tags || []).slice(0, presentation ? 4 : 6).map(tag => /*#__PURE__*/React.createElement("span", {
    key: tag.id || tag.name
  }, tag.name, /*#__PURE__*/React.createElement("small", null, tag.weight)))), report.achievements != null && /*#__PURE__*/React.createElement("div", {
    className: "annual-achievements"
  }, /*#__PURE__*/React.createElement("b", null, report.achievements), /*#__PURE__*/React.createElement("span", null, "\u4E2A\u5E74\u5EA6\u6210\u5C31")), /*#__PURE__*/React.createElement("div", {
    className: "annual-metric-grid"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, report.rareAchievements || 0), /*#__PURE__*/React.createElement("span", null, "\u7A00\u6709\u6210\u5C31")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, report.achievementGames || 0), /*#__PURE__*/React.createElement("span", null, "\u6709\u6210\u5C31\u7684\u6E38\u620F")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, report.badges || 0), /*#__PURE__*/React.createElement("span", null, "\u5E74\u5EA6\u5FBD\u7AE0"))), /*#__PURE__*/React.createElement("div", {
    className: "annual-platforms"
  }, /*#__PURE__*/React.createElement("h3", null, "\u8BBE\u5907\u4E0E\u8F93\u5165 ", /*#__PURE__*/React.createElement("span", null, "\u624B\u67C4\u5360\u6BD4\u53EF\u4E0E\u5176\u4ED6\u8BBE\u5907\u91CD\u53E0")), /*#__PURE__*/React.createElement("div", null, [['Windows', report.platforms?.windows], ['macOS', report.platforms?.mac], ['Steam Deck', report.platforms?.deck], ['手柄', report.platforms?.controller]].map(([label, value]) => /*#__PURE__*/React.createElement("section", {
    key: label
  }, /*#__PURE__*/React.createElement("b", null, Number(value || 0).toFixed(1), "%"), /*#__PURE__*/React.createElement("span", null, label))))), /*#__PURE__*/React.createElement("p", {
    className: "annual-community"
  }, report.reviews || 0, " \u7BC7\u8BC4\u6D4B \xB7 ", report.screenshots || 0, " \u5F20\u622A\u56FE \xB7 ", report.totalSessions || 0, " \u6B21\u51FA\u53D1"), report.demo && /*#__PURE__*/React.createElement("div", {
    className: "annual-demo-note"
  }, "\u8BBE\u8BA1\u6F14\u793A\u6570\u636E \xB7 \u4E0D\u662F\u4F60\u7684\u771F\u5B9E\u5E74\u5EA6\u62A5\u544A")));
}
function AnnualReportModal({
  me,
  onClose
}) {
  const demo = annualDemo();
  const [report, setReport] = useState(demo ? ANNUAL_DEMO : null);
  const [page, setPage] = useState(0);
  const [theme, setTheme] = useState(annualTheme);
  const [presentation, setPresentation] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const scrollRef = useRef(null);
  const touchRef = useRef(null);
  useEffect(() => {
    if (demo) return;
    setReport(null);
    setErr('');
    const A = window.YBAccount;
    if (!me || !A?.steam) {
      setErr('登录后即可生成年度旅程');
      return;
    }
    setBusy(true);
    A.steam.annual(new Date().getFullYear()).then(setReport).catch(error => setErr(annualError(error))).finally(() => setBusy(false));
  }, [demo, me && me.id]);
  const goPage = next => {
    setPage(Math.max(0, Math.min(2, next)));
    setNotice('');
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };
  useEffect(() => {
    const key = event => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') goPage(page + 1);
      if (event.key === 'ArrowLeft') goPage(page - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose, page]);
  const share = async () => {
    if (!report || busy) return;
    setBusy(true);
    setErr('');
    setNotice('');
    try {
      setNotice(await annualExport(report, page, theme));
    } catch (error) {
      setErr(error.message || '海报生成失败，请重试');
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    className: `annual-scrim${presentation ? ' annual-presentation' : ''}`
  }, /*#__PURE__*/React.createElement("section", {
    className: "annual-shell",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "\u6E38\u4F34\u5E74\u5EA6\u65C5\u7A0B",
    "data-theme": theme
  }, presentation ? /*#__PURE__*/React.createElement("header", {
    className: "annual-presentation-top"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setPresentation(false),
    "aria-label": "\u8FD4\u56DE\u7F16\u8F91"
  }, "\u2039"), /*#__PURE__*/React.createElement("b", null, "\u6E38\u4F34 YouBan"), /*#__PURE__*/React.createElement("span", null, "0", page + 1, " / 03")) : /*#__PURE__*/React.createElement("header", {
    className: "annual-topbar"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onClose,
    "aria-label": "\u8FD4\u56DE"
  }, "\u2039"), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, "\u6E38\u4F34\u5E74\u5EA6\u65C5\u7A0B"), /*#__PURE__*/React.createElement("span", null, demo ? 'DESIGN PREVIEW' : 'STEAM REPLAY · YOUR YEAR')), /*#__PURE__*/React.createElement("div", {
    className: "annual-theme-switch",
    "aria-label": "\u9009\u62E9\u6D77\u62A5\u914D\u8272"
  }, ANNUAL_THEMES.map(item => /*#__PURE__*/React.createElement("button", {
    key: item.id,
    className: theme === item.id ? 'on' : '',
    style: {
      '--swatch': item.color
    },
    onClick: () => {
      setTheme(item.id);
      setNotice('');
    },
    title: item.name,
    "aria-label": item.name,
    "aria-pressed": theme === item.id
  })))), /*#__PURE__*/React.createElement("div", {
    className: "annual-scroll",
    ref: scrollRef,
    onTouchStart: event => {
      touchRef.current = {
        x: event.touches[0].clientX,
        y: event.touches[0].clientY
      };
    },
    onTouchEnd: event => {
      if (!touchRef.current) return;
      const dx = event.changedTouches[0].clientX - touchRef.current.x;
      const dy = event.changedTouches[0].clientY - touchRef.current.y;
      if (presentation && dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.4) {
        setPresentation(false);
        touchRef.current = null;
        return;
      }
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) goPage(page + (dx < 0 ? 1 : -1));
      touchRef.current = null;
    }
  }, err && /*#__PURE__*/React.createElement("div", {
    className: "annual-error"
  }, err), busy && !report && /*#__PURE__*/React.createElement("div", {
    className: "annual-loading"
  }, "\u6B63\u5728\u8BFB\u53D6 Steam \u5B98\u65B9\u5E74\u5EA6\u56DE\u987E\u2026"), report && /*#__PURE__*/React.createElement(AnnualReportContent, {
    report: report,
    page: page,
    theme: theme,
    presentation: presentation
  })), !presentation && /*#__PURE__*/React.createElement("footer", {
    className: "annual-actions"
  }, /*#__PURE__*/React.createElement("div", {
    className: "annual-page-dots"
  }, ['总览', '节奏', '偏好'].map((label, index) => /*#__PURE__*/React.createElement("button", {
    key: label,
    className: page === index ? 'on' : '',
    onClick: () => goPage(index),
    "aria-label": `第${index + 1}页：${label}`,
    "aria-pressed": page === index
  }, "0", index + 1, " ", label))), /*#__PURE__*/React.createElement("div", {
    className: "annual-share-note"
  }, /*#__PURE__*/React.createElement("span", null, notice || `1080 × 1440 PNG · 第 ${page + 1} / 3 页`), /*#__PURE__*/React.createElement("button", {
    className: "annual-export-link",
    onClick: share,
    disabled: !report || busy
  }, busy ? '生成中…' : '保存本页 PNG')), /*#__PURE__*/React.createElement("div", {
    className: "annual-share-row"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => goPage(page - 1),
    disabled: page === 0,
    "aria-label": "\u4E0A\u4E00\u9875"
  }, "\u2039"), /*#__PURE__*/React.createElement("button", {
    className: "annual-share-button",
    onClick: () => setPresentation(true),
    disabled: !report || busy
  }, "\u8FDB\u5165\u622A\u56FE\u5206\u4EAB\u6A21\u5F0F"), /*#__PURE__*/React.createElement("button", {
    onClick: () => goPage(page + 1),
    disabled: page === 2,
    "aria-label": "\u4E0B\u4E00\u9875"
  }, "\u203A")))));
}
Object.assign(window, {
  AnnualReportModal,
  AnnualReportContent,
  ANNUAL_DEMO
});