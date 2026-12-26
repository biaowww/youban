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
  if (kind === '30') return { from: spShift(to, -29), to };
  if (kind === 'lastMonth') {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 12);
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 12);
    return { from: spDate(start), to: spDate(end) };
  }
  if (kind === 'custom') {
    if (!customFrom || !customTo) throw new Error('请选择自定义开始与结束日期');
    return { from: customFrom, to: customTo };
  }
  return { from: spShift(to, -6), to };
}

function spHours(minutes) {
  return (Math.round((Number(minutes || 0) / 60) * 10) / 10).toFixed(1);
}

function spTime(value) {
  if (!value) return '尚无快照';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString('zh-CN', { hour12: false }) : value;
}

function PlaytimeReportView({ report }) {
  if (!report) return null;
  if (report.status === 'empty') return <div className="sp-empty">{report.summary}</div>;
  const maxGame = Math.max(1, ...(report.games || []).map(game => game.minutes));
  const maxTrend = Math.max(1, ...(report.trend || []).map(point => point.minutes));
  return (
    <div className="sp-report">
      {report.status === 'baseline' && <div className="sp-notice">当前为 Steam 官方近两周基线；积累下一份快照后，开始生成精确区间周报。</div>}
      {report.status === 'partial' && <div className="sp-notice">数据从 {report.coverage.from} 起完整，早于这一天的区间未计入。</div>}
      <div className="sp-kpis">
        <div><b>{spHours(report.totalMinutes)}</b><span>{report.periodLabel}小时</span></div>
        <div><b>{report.activeCount}</b><span>活跃项目</span></div>
        <div><b>{report.gameCount}</b><span>Steam 库存</span></div>
        <div><b>{report.backlogCount}</b><span>尚未开封</span></div>
      </div>
      <p className="sp-summary">{report.summary}</p>

      {report.trend?.length > 0 && <div className="sp-section">
        <div className="sp-section-title">时段趋势 <span>按采集间隔</span></div>
        <div className="sp-trend-wrap">
          <div className="sp-trend">
            {report.trend.map(point => <div className="sp-trend-col" key={`${point.from}-${point.to}`} title={`${point.from} 至 ${point.to}：${spHours(point.minutes)} 小时${point.days > 1 ? `（${point.days} 天累计）` : ''}`}>
              <span className="sp-trend-value">{point.minutes ? spHours(point.minutes) : ''}</span>
              <div className="sp-trend-track"><i style={{ height: `${point.minutes ? Math.max(8, point.minutes / maxTrend * 100) : 2}%` }} /></div>
              <span className="sp-trend-date">{point.to.slice(5)}</span>
            </div>)}
          </div>
        </div>
      </div>}

      <div className="sp-section">
        <div className="sp-section-title">项目分布 <span>{report.periodLabel}</span></div>
        {report.games?.length ? report.games.slice(0, 8).map(game => <div className="sp-game" key={game.appId}>
          <div className="sp-game-head"><span>{game.name}{game.isNew && <em>新入库</em>}</span><b>+{spHours(game.minutes)}h</b></div>
          <div className="sp-game-bar"><i style={{ width: `${Math.max(3, game.minutes / maxGame * 100)}%` }} /></div>
          <div className="sp-game-total">累计 {spHours(game.totalMinutes)} 小时</div>
        </div>) : <div className="sp-empty">这一周期没有新增游玩时长。</div>}
      </div>

      {report.backlogCount > 0 && <div className="sp-backlog">待开封：{report.backlogSample.slice(0, 3).join('、')}{report.backlogCount > 3 ? ` 等 ${report.backlogCount} 款` : ''}</div>}
      <details className="sp-markdown"><summary>查看完整文字周报</summary><pre>{report.markdown}</pre></details>
      <div className="sp-freshness">数据截至 {spTime(report.capturedAt)} · 含游戏与软件，并行运行分别累计</div>
    </div>
  );
}

async function spOpenExternal(url) {
  if (window.gameAPI?.openExternal) return window.gameAPI.openExternal(url);
  if (window.__TAURI_INTERNALS__?.invoke) return window.__TAURI_INTERNALS__.invoke('open_external', { url });
  const popup = window.open(url, '_blank');
  if (popup) popup.opener = null;
  else window.location.assign(url);
  return true;
}

function SteamPlaytimeCard({ me, onRequireLogin }) {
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
    setLoading(true); setErr('');
    try {
      const status = await A.steam.status();
      if (seq !== generation.current) return;
      setLinked(status.linked); setLink(status.link);
      if (status.linked) setWaiting(false);
      let next = null;
      if (status.linked) {
        const range = rangeOverride || spResolveRange(rangeKind, customFrom, customTo);
        next = await A.steam.report(range);
      }
      if (seq !== generation.current) return;
      setReport(next);
    } catch (ex) {
      if (seq === generation.current) setErr((ex && ex.message) || 'Steam 数据加载失败');
    } finally {
      if (seq === generation.current) setLoading(false);
    }
  }, [who, rangeKind, customFrom, customTo]);

  useEffect(() => {
    generation.current++;
    setReport(null); setErr(''); setLinked(false); setLink(null); setWaiting(false);
    load();
    return () => { generation.current++; };
  }, [who]);

  const bind = async () => {
    if (busy) return;
    setBusy('bind'); setErr('');
    try {
      const native = !!window.__TAURI_INTERNALS__;
      const { loginUrl } = await A.steam.connect(native ? '' : window.location.href);
      await spOpenExternal(loginUrl);
      setWaiting(true);
    } catch (ex) { setErr((ex && ex.message) || '无法打开 Steam 绑定页'); }
    finally { setBusy(''); }
  };
  const refresh = async () => {
    if (busy) return;
    setBusy('refresh'); setErr('');
    try { await A.steam.refresh(); await load(); }
    catch (ex) { setErr((ex && ex.message) || '采集失败'); }
    finally { setBusy(''); }
  };
  const unlink = async () => {
    if (busy) return;
    setBusy('unlink'); setErr('');
    try {
      await A.steam.unlink();
      generation.current++;
      setLinked(false); setLink(null); setReport(null); setUnlinkOpen(false);
    } catch (ex) { setErr((ex && ex.message) || '解绑失败'); }
    finally { setBusy(''); }
  };
  const changeRange = kind => {
    setRangeKind(kind);
    if (kind !== 'custom') {
      try { load(spResolveRange(kind, customFrom, customTo)); } catch (ex) { setErr(ex.message); }
    }
  };

  if (!me) return (
    <section className="sp-card">
      <div className="sp-head"><div><div className="sp-eyebrow">STEAM WEEKLY</div><h3>游戏时长周报</h3></div></div>
      <p className="sp-summary">登录后通过 Steam 官方账号绑定，即可查看自己的时长分布、趋势和周报。</p>
      <button className="btn btn-primary sp-main-btn" onClick={onRequireLogin}>登录后使用</button>
    </section>
  );

  return (
    <section className="sp-card">
      <div className="sp-head">
        <div><div className="sp-eyebrow">STEAM WEEKLY</div><h3>游戏时长周报</h3></div>
        <div className="sp-head-actions"><details ref={annualInfoRef} className="sp-annual-info"><summary aria-label="年度数据说明">i</summary><div className="sp-annual-tooltip">Steam Replay 年度回顾覆盖 1—12 月；2026 年统计截至 12 月 14 日（GMT），不含离线、私密游戏和非游戏软件。分享页只展示年度内容，统计说明集中在这里。</div></details><button className="sp-refresh" onClick={() => { if (annualInfoRef.current) annualInfoRef.current.open = false; setAnnualOpen(true); }}>年度旅程</button>
        {linked && <button className="sp-refresh" onClick={refresh} disabled={!!busy || loading}>{busy === 'refresh' ? '采集中…' : '刷新'}</button>}</div>
      </div>
      {link && <div className="sp-linked"><span>SteamID64 ···{link.steamId.slice(-4)}</span><button onClick={() => setUnlinkOpen(true)}>解绑</button></div>}
      {err && <div className="sp-error">{err}</div>}
      {!linked && !loading && !waiting && <div className="sp-bind">
        <p>跳转 Steam 官方登录并验证账号归属。游伴不接触你的 Steam 密码，只读取公开游戏库与时长；API Key 只保存在服务端。</p>
        <button className="btn btn-primary sp-main-btn" onClick={bind} disabled={!!busy}>{busy === 'bind' ? '正在打开 Steam…' : '使用 Steam 账号绑定'}</button>
      </div>}
      {!linked && waiting && <div className="sp-waiting">
        <p>请在 Steam 官方页面完成登录。看到「绑定成功」后回到游伴，再点下方按钮。</p>
        <button className="btn btn-primary sp-main-btn" onClick={() => load()} disabled={loading}>我已完成绑定</button>
        <div className="sp-waiting-actions"><button onClick={bind} disabled={!!busy}>重新打开 Steam</button><button onClick={() => setWaiting(false)} disabled={!!busy}>取消</button></div>
      </div>}
      {unlinkOpen && <div className="sp-unlink"><span>解绑会删除本账号的全部 Steam 时长快照。</span><div><button onClick={() => setUnlinkOpen(false)} disabled={!!busy}>取消</button><button onClick={unlink} disabled={!!busy}>{busy === 'unlink' ? '解绑中…' : '确认解绑'}</button></div></div>}
      {linked && <div className="sp-range">
        <select value={rangeKind} onChange={e => changeRange(e.target.value)} aria-label="周报时段">
          <option value="week">最近 7 天</option><option value="30">最近 30 天</option><option value="lastMonth">上个月</option><option value="custom">自定义</option>
        </select>
        {rangeKind === 'custom' && <div className="sp-custom"><input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} /><span>至</span><input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} /><button onClick={() => { try { load(spResolveRange('custom', customFrom, customTo)); } catch (ex) { setErr(ex.message); } }}>应用</button></div>}
      </div>}
      {loading && <div className="sp-loading">正在读取 Steam 数据…</div>}
      {linked && !loading && <PlaytimeReportView report={report} />}
      {annualOpen && <AnnualReportModal me={me} onClose={() => setAnnualOpen(false)} />}
    </section>
  );
}

Object.assign(window, { SteamPlaytimeCard, PlaytimeReportView });
