const ANNUAL_DEMO = {
  year: 2026,
  status: 'partial',
  precision: 'estimated',
  demo: true,
  totalMinutes: 327 * 60,
  activeCount: 24,
  newProjectCount: 7,
  gameCount: 289,
  games: [{
    appId: '2358720',
    name: '黑神话：悟空',
    minutes: 4860,
    totalMinutes: 6000
  }, {
    appId: '1245620',
    name: 'Elden Ring',
    minutes: 3480,
    totalMinutes: 7200
  }, {
    appId: '1172380',
    name: 'STAR WARS Jedi: Fallen Order',
    minutes: 2340,
    totalMinutes: 3600
  }],
  monthly: [null, null, null, null, null, {
    month: 6,
    minutes: 840
  }, {
    month: 7,
    minutes: 1920
  }, {
    month: 8,
    minutes: 2580
  }, {
    month: 9,
    minutes: 3120
  }, {
    month: 10,
    minutes: 4080
  }, {
    month: 11,
    minutes: 3600
  }, {
    month: 12,
    minutes: 4620
  }].map((m, i) => m || {
    month: i + 1,
    minutes: null
  }),
  topMonth: {
    month: 12,
    minutes: 4620
  },
  coverage: {
    from: '2026-06-21',
    to: '2026-12-26',
    snapshotCount: 18
  },
  summary: '已记录的区间里，你走过了 327 小时、24 个活跃项目，最常相伴的是《黑神话：悟空》。月度节奏按采集区间均摊估算。'
};
ANNUAL_DEMO.monthly = [1, 2, 3, 4, 5].map(month => ({
  month,
  minutes: null
})).concat(ANNUAL_DEMO.monthly.slice(5));
function annualDemo() {
  return new URLSearchParams(window.location.search).get('annualDemo') === '1';
}
function annualHours(minutes) {
  return (Math.round(Number(minutes || 0) / 6) / 10).toFixed(1);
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
function annualDownload(blob, year) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `游伴-${year}-年度旅程.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function annualExport(report) {
  const covers = {};
  await Promise.all(report.games.slice(0, 3).map(async game => {
    try {
      covers[game.appId] = await annualCover(game.appId);
    } catch {/* 无封面时使用排版卡 */}
  }));
  const svg = window.YBAnnualPoster.render(report, covers);
  const image = await annualImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1440;
  canvas.getContext('2d').drawImage(image, 0, 0, 1080, 1440);
  const png = await annualPng(canvas);
  const file = new File([png], `游伴-${report.year}-年度旅程.png`, {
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
  annualDownload(png, report.year);
  return '海报 PNG 已保存';
}
function AnnualReportContent({
  report
}) {
  const maxMonth = Math.max(1, ...(report.monthly || []).map(month => month.minutes || 0));
  return /*#__PURE__*/React.createElement("article", {
    className: "annual-content"
  }, /*#__PURE__*/React.createElement("section", {
    className: "annual-hero"
  }, /*#__PURE__*/React.createElement("div", {
    className: "annual-kicker"
  }, "YEAR IN PLAY \xB7 \u5E74\u5EA6\u65C5\u7A0B\u6863\u6848"), /*#__PURE__*/React.createElement("div", {
    className: "annual-year-row"
  }, /*#__PURE__*/React.createElement("b", null, report.year), /*#__PURE__*/React.createElement("span", null, "\u5E74\u5EA6\u65C5\u7A0B")), /*#__PURE__*/React.createElement("div", {
    className: "annual-hero-stats"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, annualHours(report.totalMinutes)), /*#__PURE__*/React.createElement("span", null, "\u5C0F\u65F6")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, report.activeCount), /*#__PURE__*/React.createElement("span", null, "\u6D3B\u8DC3\u9879\u76EE")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, report.newProjectCount), /*#__PURE__*/React.createElement("span", null, "\u65B0\u65C5\u7A0B")))), report.demo && /*#__PURE__*/React.createElement("div", {
    className: "annual-demo-note"
  }, "\u8BBE\u8BA1\u6F14\u793A\u6570\u636E \xB7 \u4E0D\u662F\u4F60\u7684\u771F\u5B9E\u5E74\u5EA6\u62A5\u544A"), report.status === 'partial' && !report.demo && /*#__PURE__*/React.createElement("div", {
    className: "annual-coverage-note"
  }, "\u5F53\u524D\u4E3A\u5DF2\u6709\u5FEB\u7167\u8BB0\u5F55\uFF0C\u672A\u8986\u76D6\u7684\u65F6\u6BB5\u4E0D\u6309\u96F6\u5C0F\u65F6\u586B\u5145\u3002"), /*#__PURE__*/React.createElement("section", {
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
      onError: e => {
        e.target.style.display = 'none';
      }
    }) : /*#__PURE__*/React.createElement("span", null, "0", index + 1), /*#__PURE__*/React.createElement("b", null, "0", index + 1)), /*#__PURE__*/React.createElement("h3", null, game.name), /*#__PURE__*/React.createElement("p", null, annualHours(game.minutes), " \u5C0F\u65F6"));
  }) : /*#__PURE__*/React.createElement("div", {
    className: "annual-empty"
  }, "\u8BB0\u5F55\u521A\u521A\u542F\u7A0B\u3002\u4E0B\u4E00\u4EFD\u5FEB\u7167\u5230\u6765\u540E\uFF0C\u8FD9\u91CC\u4F1A\u51FA\u73B0\u4F60\u7684\u5E74\u5EA6\u53D8\u5316\u3002")), /*#__PURE__*/React.createElement("p", {
    className: "annual-summary"
  }, report.summary), /*#__PURE__*/React.createElement("section", {
    className: "annual-monthly"
  }, /*#__PURE__*/React.createElement("div", {
    className: "annual-section-head"
  }, /*#__PURE__*/React.createElement("h3", null, "\u6708\u5EA6\u8282\u594F"), /*#__PURE__*/React.createElement("span", null, report.precision === 'estimated' ? '区间均摊估算' : '快照差值')), /*#__PURE__*/React.createElement("div", {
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
    className: "annual-coverage"
  }, report.coverage.from, " \u2014 ", report.coverage.to, " \xB7 ", report.coverage.snapshotCount, " \u4EFD\u5FEB\u7167", /*#__PURE__*/React.createElement("br", null), "\u5E74\u5EA6\u65F6\u957F\u53D6\u5FEB\u7167\u5DEE\u503C\uFF1B\u65E0\u8BB0\u5F55\u6708\u4EFD\u4E0D\u6309\u96F6\u5C0F\u65F6\u586B\u5145\u3002"));
}
function AnnualReportModal({
  me,
  onClose
}) {
  const demo = annualDemo();
  const [report, setReport] = useState(demo ? ANNUAL_DEMO : null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (demo) return;
    const A = window.YBAccount;
    if (!me || !A?.steam) {
      setErr('登录后即可生成年度旅程');
      return;
    }
    setBusy(true);
    A.steam.annual(new Date().getFullYear()).then(setReport).catch(ex => setErr(ex.message || '年度报告读取失败')).finally(() => setBusy(false));
  }, [demo, me && me.id]);
  useEffect(() => {
    const key = event => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const share = async () => {
    if (!report || busy) return;
    setBusy(true);
    setErr('');
    setNotice('');
    try {
      setNotice(await annualExport(report));
    } catch (ex) {
      setErr(ex.message || '海报生成失败，请重试');
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "annual-scrim"
  }, /*#__PURE__*/React.createElement("section", {
    className: "annual-shell",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "\u6E38\u4F34\u5E74\u5EA6\u65C5\u7A0B"
  }, /*#__PURE__*/React.createElement("header", {
    className: "annual-topbar"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onClose,
    "aria-label": "\u8FD4\u56DE"
  }, "\u2039"), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, "\u6E38\u4F34\u5E74\u5EA6\u65C5\u7A0B"), /*#__PURE__*/React.createElement("span", null, demo ? 'DESIGN PREVIEW' : 'YOUR YEAR IN PLAY')), /*#__PURE__*/React.createElement("i", null)), /*#__PURE__*/React.createElement("div", {
    className: "annual-scroll"
  }, err && /*#__PURE__*/React.createElement("div", {
    className: "annual-error"
  }, err), busy && !report && /*#__PURE__*/React.createElement("div", {
    className: "annual-loading"
  }, "\u6B63\u5728\u6574\u7406\u4F60\u7684\u5E74\u5EA6\u65C5\u7A0B\u2026"), report && /*#__PURE__*/React.createElement(AnnualReportContent, {
    report: report
  })), /*#__PURE__*/React.createElement("footer", {
    className: "annual-actions"
  }, /*#__PURE__*/React.createElement("div", null, notice || '1080 × 1440 PNG · 适合保存与分享'), /*#__PURE__*/React.createElement("button", {
    onClick: share,
    disabled: !report || busy
  }, busy ? '生成中…' : '分享 / 保存海报'))));
}
Object.assign(window, {
  AnnualReportModal,
  AnnualReportContent,
  ANNUAL_DEMO
});