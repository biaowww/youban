function spDate(value) {
  const date = new Date(value.getTime() - value.getTimezoneOffset() * 60000);
  return date.toISOString().slice(0, 10);
}
function spShift(value, days) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return spDate(date);
}
function spResolveRange(kind, customFrom, customTo) {
  const to = spDate(new Date());
  if (kind === '30') return {
    from: spShift(to, -29),
    to
  };
  if (kind === 'lastMonth') {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 12);
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 12);
    return {
      from: spDate(start),
      to: spDate(end)
    };
  }
  if (kind === 'custom') {
    if (!customFrom || !customTo) throw new Error('请选择自定义开始与结束日期');
    return {
      from: customFrom,
      to: customTo
    };
  }
  return {
    from: spShift(to, -6),
    to
  };
}
function spHours(minutes) {
  return (Math.round(Number(minutes || 0) / 60 * 10) / 10).toFixed(1);
}
function spTime(value) {
  if (!value) return '尚无快照';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString('zh-CN', {
    hour12: false
  }) : value;
}
function PlaytimeReportView({
  report
}) {
  if (!report) return null;
  if (report.status === 'empty') return /*#__PURE__*/React.createElement("div", {
    className: "sp-empty"
  }, report.summary);
  const maxGame = Math.max(1, ...(report.games || []).map(game => game.minutes));
  const maxTrend = Math.max(1, ...(report.trend || []).map(point => point.minutes));
  return /*#__PURE__*/React.createElement("div", {
    className: "sp-report"
  }, report.status === 'baseline' && /*#__PURE__*/React.createElement("div", {
    className: "sp-notice"
  }, "\u5F53\u524D\u4E3A Steam \u5B98\u65B9\u8FD1\u4E24\u5468\u57FA\u7EBF\uFF1B\u79EF\u7D2F\u4E0B\u4E00\u4EFD\u5FEB\u7167\u540E\uFF0C\u5F00\u59CB\u751F\u6210\u7CBE\u786E\u533A\u95F4\u5468\u62A5\u3002"), report.status === 'partial' && /*#__PURE__*/React.createElement("div", {
    className: "sp-notice"
  }, "\u6570\u636E\u4ECE ", report.coverage.from, " \u8D77\u5B8C\u6574\uFF0C\u65E9\u4E8E\u8FD9\u4E00\u5929\u7684\u533A\u95F4\u672A\u8BA1\u5165\u3002"), /*#__PURE__*/React.createElement("div", {
    className: "sp-kpis"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, spHours(report.totalMinutes)), /*#__PURE__*/React.createElement("span", null, report.periodLabel, "\u5C0F\u65F6")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, report.activeCount), /*#__PURE__*/React.createElement("span", null, "\u6D3B\u8DC3\u9879\u76EE")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, report.gameCount), /*#__PURE__*/React.createElement("span", null, "Steam \u5E93\u5B58")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, report.backlogCount), /*#__PURE__*/React.createElement("span", null, "\u5C1A\u672A\u5F00\u5C01"))), /*#__PURE__*/React.createElement("p", {
    className: "sp-summary"
  }, report.summary), report.trend?.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "sp-section"
  }, /*#__PURE__*/React.createElement("div", {
    className: "sp-section-title"
  }, "\u65F6\u6BB5\u8D8B\u52BF ", /*#__PURE__*/React.createElement("span", null, "\u6309\u91C7\u96C6\u95F4\u9694")), /*#__PURE__*/React.createElement("div", {
    className: "sp-trend-wrap"
  }, /*#__PURE__*/React.createElement("div", {
    className: "sp-trend"
  }, report.trend.map(point => /*#__PURE__*/React.createElement("div", {
    className: "sp-trend-col",
    key: `${point.from}-${point.to}`,
    title: `${point.from} 至 ${point.to}：${spHours(point.minutes)} 小时${point.days > 1 ? `（${point.days} 天累计）` : ''}`
  }, /*#__PURE__*/React.createElement("span", {
    className: "sp-trend-value"
  }, point.minutes ? spHours(point.minutes) : ''), /*#__PURE__*/React.createElement("div", {
    className: "sp-trend-track"
  }, /*#__PURE__*/React.createElement("i", {
    style: {
      height: `${point.minutes ? Math.max(8, point.minutes / maxTrend * 100) : 2}%`
    }
  })), /*#__PURE__*/React.createElement("span", {
    className: "sp-trend-date"
  }, point.to.slice(5))))))), /*#__PURE__*/React.createElement("div", {
    className: "sp-section"
  }, /*#__PURE__*/React.createElement("div", {
    className: "sp-section-title"
  }, "\u9879\u76EE\u5206\u5E03 ", /*#__PURE__*/React.createElement("span", null, report.periodLabel)), report.games?.length ? report.games.slice(0, 8).map(game => /*#__PURE__*/React.createElement("div", {
    className: "sp-game",
    key: game.appId
  }, /*#__PURE__*/React.createElement("div", {
    className: "sp-game-head"
  }, /*#__PURE__*/React.createElement("span", null, game.name, game.isNew && /*#__PURE__*/React.createElement("em", null, "\u65B0\u5165\u5E93")), /*#__PURE__*/React.createElement("b", null, "+", spHours(game.minutes), "h")), /*#__PURE__*/React.createElement("div", {
    className: "sp-game-bar"
  }, /*#__PURE__*/React.createElement("i", {
    style: {
      width: `${Math.max(3, game.minutes / maxGame * 100)}%`
    }
  })), /*#__PURE__*/React.createElement("div", {
    className: "sp-game-total"
  }, "\u7D2F\u8BA1 ", spHours(game.totalMinutes), " \u5C0F\u65F6"))) : /*#__PURE__*/React.createElement("div", {
    className: "sp-empty"
  }, "\u8FD9\u4E00\u5468\u671F\u6CA1\u6709\u65B0\u589E\u6E38\u73A9\u65F6\u957F\u3002")), report.backlogCount > 0 && /*#__PURE__*/React.createElement("div", {
    className: "sp-backlog"
  }, "\u5F85\u5F00\u5C01\uFF1A", report.backlogSample.slice(0, 3).join('、'), report.backlogCount > 3 ? ` 等 ${report.backlogCount} 款` : ''), /*#__PURE__*/React.createElement("details", {
    className: "sp-markdown"
  }, /*#__PURE__*/React.createElement("summary", null, "\u67E5\u770B\u5B8C\u6574\u6587\u5B57\u5468\u62A5"), /*#__PURE__*/React.createElement("pre", null, report.markdown)), /*#__PURE__*/React.createElement("div", {
    className: "sp-freshness"
  }, "\u6570\u636E\u622A\u81F3 ", spTime(report.capturedAt), " \xB7 \u542B\u6E38\u620F\u4E0E\u8F6F\u4EF6\uFF0C\u5E76\u884C\u8FD0\u884C\u5206\u522B\u7D2F\u8BA1"));
}
async function spOpenExternal(url) {
  if (window.gameAPI?.openExternal) return window.gameAPI.openExternal(url);
  if (window.__TAURI_INTERNALS__?.invoke) return window.__TAURI_INTERNALS__.invoke('open_external', {
    url
  });
  const popup = window.open(url, '_blank');
  if (popup) popup.opener = null;else window.location.assign(url);
  return true;
}
function SteamPlaytimeCard({
  me,
  onRequireLogin
}) {
  const A = window.YBAccount;
  const who = me?.id || '';
  const generation = useRef(0);
  const [linked, setLinked] = useState(false);
  const [link, setLink] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [rangeKind, setRangeKind] = useState('week');
  const [customFrom, setCustomFrom] = useState(() => spShift(spDate(new Date()), -6));
  const [customTo, setCustomTo] = useState(() => spDate(new Date()));
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [annualOpen, setAnnualOpen] = useState(false);
  const annualInfoRef = useRef(null);
  const load = useCallback(async rangeOverride => {
    if (!who || !A?.steam) return;
    const seq = ++generation.current;
    setLoading(true);
    setErr('');
    try {
      const status = await A.steam.status();
      if (seq !== generation.current) return;
      setLinked(status.linked);
      setLink(status.link);
      if (status.linked) setWaiting(false);
      let next = null;
      if (status.linked) {
        const range = rangeOverride || spResolveRange(rangeKind, customFrom, customTo);
        next = await A.steam.report(range);
      }
      if (seq !== generation.current) return;
      setReport(next);
    } catch (ex) {
      if (seq === generation.current) setErr(ex && ex.message || 'Steam 数据加载失败');
    } finally {
      if (seq === generation.current) setLoading(false);
    }
  }, [who, rangeKind, customFrom, customTo]);
  useEffect(() => {
    generation.current++;
    setReport(null);
    setErr('');
    setLinked(false);
    setLink(null);
    setWaiting(false);
    load();
    return () => {
      generation.current++;
    };
  }, [who]);
  const bind = async () => {
    if (busy) return;
    setBusy('bind');
    setErr('');
    try {
      const native = !!window.__TAURI_INTERNALS__;
      const {
        loginUrl
      } = await A.steam.connect(native ? '' : window.location.href);
      await spOpenExternal(loginUrl);
      setWaiting(true);
    } catch (ex) {
      setErr(ex && ex.message || '无法打开 Steam 绑定页');
    } finally {
      setBusy('');
    }
  };
  const refresh = async () => {
    if (busy) return;
    setBusy('refresh');
    setErr('');
    try {
      await A.steam.refresh();
      await load();
    } catch (ex) {
      setErr(ex && ex.message || '采集失败');
    } finally {
      setBusy('');
    }
  };
  const unlink = async () => {
    if (busy) return;
    setBusy('unlink');
    setErr('');
    try {
      await A.steam.unlink();
      generation.current++;
      setLinked(false);
      setLink(null);
      setReport(null);
      setUnlinkOpen(false);
    } catch (ex) {
      setErr(ex && ex.message || '解绑失败');
    } finally {
      setBusy('');
    }
  };
  const changeRange = kind => {
    setRangeKind(kind);
    if (kind !== 'custom') {
      try {
        load(spResolveRange(kind, customFrom, customTo));
      } catch (ex) {
        setErr(ex.message);
      }
    }
  };
  if (!me) return /*#__PURE__*/React.createElement("section", {
    className: "sp-card"
  }, /*#__PURE__*/React.createElement("div", {
    className: "sp-head"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "sp-eyebrow"
  }, "STEAM WEEKLY"), /*#__PURE__*/React.createElement("h3", null, "\u6E38\u620F\u65F6\u957F\u5468\u62A5"))), /*#__PURE__*/React.createElement("p", {
    className: "sp-summary"
  }, "\u767B\u5F55\u540E\u901A\u8FC7 Steam \u5B98\u65B9\u8D26\u53F7\u7ED1\u5B9A\uFF0C\u5373\u53EF\u67E5\u770B\u81EA\u5DF1\u7684\u65F6\u957F\u5206\u5E03\u3001\u8D8B\u52BF\u548C\u5468\u62A5\u3002"), /*#__PURE__*/React.createElement("button", {
    className: "btn btn-primary sp-main-btn",
    onClick: onRequireLogin
  }, "\u767B\u5F55\u540E\u4F7F\u7528"));
  return /*#__PURE__*/React.createElement("section", {
    className: "sp-card"
  }, /*#__PURE__*/React.createElement("div", {
    className: "sp-head"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "sp-eyebrow"
  }, "STEAM WEEKLY"), /*#__PURE__*/React.createElement("h3", null, "\u6E38\u620F\u65F6\u957F\u5468\u62A5")), /*#__PURE__*/React.createElement("div", {
    className: "sp-head-actions"
  }, /*#__PURE__*/React.createElement("details", {
    ref: annualInfoRef,
    className: "sp-annual-info"
  }, /*#__PURE__*/React.createElement("summary", {
    "aria-label": "\u5E74\u5EA6\u6570\u636E\u8BF4\u660E"
  }, "i"), /*#__PURE__*/React.createElement("div", {
    className: "sp-annual-tooltip"
  }, "Steam Replay \u5E74\u5EA6\u56DE\u987E\u8986\u76D6 1\u201412 \u6708\uFF1B2026 \u5E74\u7EDF\u8BA1\u622A\u81F3 12 \u6708 14 \u65E5\uFF08GMT\uFF09\uFF0C\u4E0D\u542B\u79BB\u7EBF\u3001\u79C1\u5BC6\u6E38\u620F\u548C\u975E\u6E38\u620F\u8F6F\u4EF6\u3002\u5206\u4EAB\u9875\u53EA\u5C55\u793A\u5E74\u5EA6\u5185\u5BB9\uFF0C\u7EDF\u8BA1\u8BF4\u660E\u96C6\u4E2D\u5728\u8FD9\u91CC\u3002")), /*#__PURE__*/React.createElement("button", {
    className: "sp-refresh",
    onClick: () => {
      if (annualInfoRef.current) annualInfoRef.current.open = false;
      setAnnualOpen(true);
    }
  }, "\u5E74\u5EA6\u65C5\u7A0B"), linked && /*#__PURE__*/React.createElement("button", {
    className: "sp-refresh",
    onClick: refresh,
    disabled: !!busy || loading
  }, busy === 'refresh' ? '采集中…' : '刷新'))), link && /*#__PURE__*/React.createElement("div", {
    className: "sp-linked"
  }, /*#__PURE__*/React.createElement("span", null, "SteamID64 \xB7\xB7\xB7", link.steamId.slice(-4)), /*#__PURE__*/React.createElement("button", {
    onClick: () => setUnlinkOpen(true)
  }, "\u89E3\u7ED1")), err && /*#__PURE__*/React.createElement("div", {
    className: "sp-error"
  }, err), !linked && !loading && !waiting && /*#__PURE__*/React.createElement("div", {
    className: "sp-bind"
  }, /*#__PURE__*/React.createElement("p", null, "\u8DF3\u8F6C Steam \u5B98\u65B9\u767B\u5F55\u5E76\u9A8C\u8BC1\u8D26\u53F7\u5F52\u5C5E\u3002\u6E38\u4F34\u4E0D\u63A5\u89E6\u4F60\u7684 Steam \u5BC6\u7801\uFF0C\u53EA\u8BFB\u53D6\u516C\u5F00\u6E38\u620F\u5E93\u4E0E\u65F6\u957F\uFF1BAPI Key \u53EA\u4FDD\u5B58\u5728\u670D\u52A1\u7AEF\u3002"), /*#__PURE__*/React.createElement("button", {
    className: "btn btn-primary sp-main-btn",
    onClick: bind,
    disabled: !!busy
  }, busy === 'bind' ? '正在打开 Steam…' : '使用 Steam 账号绑定')), !linked && waiting && /*#__PURE__*/React.createElement("div", {
    className: "sp-waiting"
  }, /*#__PURE__*/React.createElement("p", null, "\u8BF7\u5728 Steam \u5B98\u65B9\u9875\u9762\u5B8C\u6210\u767B\u5F55\u3002\u770B\u5230\u300C\u7ED1\u5B9A\u6210\u529F\u300D\u540E\u56DE\u5230\u6E38\u4F34\uFF0C\u518D\u70B9\u4E0B\u65B9\u6309\u94AE\u3002"), /*#__PURE__*/React.createElement("button", {
    className: "btn btn-primary sp-main-btn",
    onClick: () => load(),
    disabled: loading
  }, "\u6211\u5DF2\u5B8C\u6210\u7ED1\u5B9A"), /*#__PURE__*/React.createElement("div", {
    className: "sp-waiting-actions"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: bind,
    disabled: !!busy
  }, "\u91CD\u65B0\u6253\u5F00 Steam"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setWaiting(false),
    disabled: !!busy
  }, "\u53D6\u6D88"))), unlinkOpen && /*#__PURE__*/React.createElement("div", {
    className: "sp-unlink"
  }, /*#__PURE__*/React.createElement("span", null, "\u89E3\u7ED1\u4F1A\u5220\u9664\u672C\u8D26\u53F7\u7684\u5168\u90E8 Steam \u65F6\u957F\u5FEB\u7167\u3002"), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("button", {
    onClick: () => setUnlinkOpen(false),
    disabled: !!busy
  }, "\u53D6\u6D88"), /*#__PURE__*/React.createElement("button", {
    onClick: unlink,
    disabled: !!busy
  }, busy === 'unlink' ? '解绑中…' : '确认解绑'))), linked && /*#__PURE__*/React.createElement("div", {
    className: "sp-range"
  }, /*#__PURE__*/React.createElement("select", {
    value: rangeKind,
    onChange: e => changeRange(e.target.value),
    "aria-label": "\u5468\u62A5\u65F6\u6BB5"
  }, /*#__PURE__*/React.createElement("option", {
    value: "week"
  }, "\u6700\u8FD1 7 \u5929"), /*#__PURE__*/React.createElement("option", {
    value: "30"
  }, "\u6700\u8FD1 30 \u5929"), /*#__PURE__*/React.createElement("option", {
    value: "lastMonth"
  }, "\u4E0A\u4E2A\u6708"), /*#__PURE__*/React.createElement("option", {
    value: "custom"
  }, "\u81EA\u5B9A\u4E49")), rangeKind === 'custom' && /*#__PURE__*/React.createElement("div", {
    className: "sp-custom"
  }, /*#__PURE__*/React.createElement("input", {
    type: "date",
    value: customFrom,
    onChange: e => setCustomFrom(e.target.value)
  }), /*#__PURE__*/React.createElement("span", null, "\u81F3"), /*#__PURE__*/React.createElement("input", {
    type: "date",
    value: customTo,
    onChange: e => setCustomTo(e.target.value)
  }), /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      try {
        load(spResolveRange('custom', customFrom, customTo));
      } catch (ex) {
        setErr(ex.message);
      }
    }
  }, "\u5E94\u7528"))), loading && /*#__PURE__*/React.createElement("div", {
    className: "sp-loading"
  }, "\u6B63\u5728\u8BFB\u53D6 Steam \u6570\u636E\u2026"), linked && !loading && /*#__PURE__*/React.createElement(PlaytimeReportView, {
    report: report
  }), annualOpen && /*#__PURE__*/React.createElement(AnnualReportModal, {
    me: me,
    onClose: () => setAnnualOpen(false)
  }));
}
Object.assign(window, {
  SteamPlaytimeCard,
  PlaytimeReportView
});