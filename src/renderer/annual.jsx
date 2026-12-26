const ANNUAL_DEMO = {
  year: 2026, status: 'ready', precision: 'official', source: 'steam_replay', demo: true,
  totalSeconds: 327 * 3600, totalMinutes: 327 * 60, totalSessions: 156,
  activeCount: 24, newProjectCount: 7, achievements: 86, achievementGames: 17, rareAchievements: 7,
  badges: 4, reviews: 2, screenshots: 12,
  games: [
    { appId: '2358720', name: '黑神话：悟空', sharePercent: 24.7, sessions: 32 },
    { appId: '1245620', name: 'Elden Ring', sharePercent: 17.3, sessions: 26 },
    { appId: '1172380', name: 'STAR WARS Jedi: Fallen Order', sharePercent: 11.8, sessions: 19 },
  ],
  monthly: [null, null, null, null, null, 14, 32, 43, 52, 68, 60, 77].map((value, index) => ({ month: index + 1, minutes: value == null ? null : value * 60 })),
  topMonth: { month: 12, minutes: 77 * 60 },
  platforms: { windows: 72.4, mac: 14.6, deck: 8.2, controller: 18.3 },
  tags: [{ name: 'Souls-like', weight: 24 }, { name: 'Turn-Based Combat', weight: 19.9 }, { name: 'Stealth', weight: 16.7 }, { name: 'Story Rich', weight: 14.2 }],
  coverage: { from: '2026-01-01', to: '2026-12-14', scope: 'steam_replay_year', note: 'Steam Replay 不含离线、私密游戏与非游戏软件时长' },
  summary: '这一年，你在 Steam 留下了 327.0 小时、24 款游玩项目。最常相伴的是《黑神话：悟空》，占年度 24.70% 的时光。',
};

const ANNUAL_THEMES = [
  { id: 'gold', name: '暖金档案', color: '#C4A35A' },
  { id: 'clay', name: '陶橙随行', color: '#D9683C' },
  { id: 'jade', name: '青绿旅途', color: '#6E9B7B' },
];
function annualDemo() { return new URLSearchParams(window.location.search).get('annualDemo') === '1'; }
function annualTheme() {
  const value = new URLSearchParams(window.location.search).get('annualTheme');
  return ANNUAL_THEMES.some(theme => theme.id === value) ? value : 'gold';
}
function annualHours(minutes) { return (Math.round(Number(minutes || 0) / 6) / 10).toFixed(1); }
function annualGameMetric(game) { return game.sharePercent != null ? `${Number(game.sharePercent).toFixed(2)}% 年度占比` : `${annualHours(game.minutes)} 小时`; }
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
  const response = await fetch(url, { mode: 'cors' });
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
    try { covers[game.appId] = await annualCover(game.appId); } catch { /* 无封面时使用排版卡 */ }
  }));
  const svg = window.YBAnnualPoster.render(report, covers, { page, palette: theme });
  const image = await annualImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1440;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('当前环境无法生成 PNG');
  context.drawImage(image, 0, 0, 1080, 1440);
  const png = await annualPng(canvas);
  const file = new File([png], `游伴-${report.year}-年度旅程-0${page + 1}.png`, { type: 'image/png' });
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `我的 ${report.year} 游伴年度旅程` });
      return '已打开系统分享';
    } catch (error) {
      if (error.name === 'AbortError') return '已取消分享';
    }
  }
  annualDownload(png, report.year, page);
  return `第 ${page + 1} 页 PNG 已保存`;
}

function AnnualReportContent({ report, page = 0, theme = 'gold', presentation = false }) {
  const maxMonth = Math.max(1, ...(report.monthly || []).map(month => month.minutes || 0));
  return (
    <article className={`annual-content annual-page-${page}`} data-theme={theme}>
      {page === 0 && <>
        <section className="annual-hero">
          <div className="annual-kicker">YEAR IN PLAY · 年度旅程档案</div>
          <div className="annual-year-row"><b>{report.year}</b><span>把每一局<br />留成坐标</span></div>
          <div className="annual-hero-stats">
            <div><b>{annualHours(report.totalMinutes)}</b><span>小时</span></div>
            <div><b>{report.activeCount}</b><span>活跃项目</span></div>
            <div><b>{report.newProjectCount}</b><span>新旅程</span></div>
          </div>
          <div className="annual-ticket">NO. {report.year} · 01</div>
        </section>
        {report.demo && <div className="annual-demo-note">设计演示数据 · 不是你的真实年度报告</div>}
        {report.status === 'partial' && !report.demo && <div className="annual-coverage-note">当前为快照片段，不是官方完整年度回顾。</div>}
        <section className="annual-games">
          {report.games.length ? report.games.slice(0, 3).map((game, index) => {
            const cover = window.YBAnnualPoster.coverUrl(game.appId);
            return <div className="annual-game" key={game.appId}>
              <div className="annual-game-cover">{cover
                ? <img src={cover} crossOrigin="anonymous" alt="" onError={event => { event.target.style.display = 'none'; }} />
                : <span>0{index + 1}</span>}<b>0{index + 1}</b></div>
              <h3>{game.name}</h3><p>{annualGameMetric(game)}</p>
            </div>;
          }) : <div className="annual-empty">记录刚刚启程。下一份记录到来后，这里会出现你的年度变化。</div>}
        </section>
        <p className="annual-summary">{report.summary}</p>
        {report.achievements != null && <div className="annual-highlight"><b>{report.achievements}<small>个年度成就</small></b><span>{report.totalSessions || 0} 次出发<br />{report.rareAchievements || 0} 个稀有成就</span></div>}
      </>}

      {page === 1 && <section className="annual-rhythm">
        <div className="annual-page-heading"><span>02 · MONTHLY RHYTHM</span><h2>每一局，<br />都有自己的时节</h2><p>{report.year} 的十二个月，不是一条直线。</p></div>
        {report.topMonth && <div className="annual-month-winner"><div><span>年度高峰 · {report.topMonth.month} 月</span><b>{annualHours(report.topMonth.minutes)}<small>小时</small></b></div><div><b>{report.totalSessions || 0}</b><span>次游玩出发</span></div></div>}
        <div className="annual-monthly">
          <div className="annual-section-head"><h3>月度节奏</h3><span>{report.precision === 'official' ? '官方月度秒数' : report.precision === 'estimated' ? '区间均摊估算' : '快照差值'}</span></div>
          <div className="annual-chart">
            {(report.monthly || []).map(month => <div className="annual-month" key={month.month}>
              <span className="annual-month-value">{month.minutes == null ? '' : annualHours(month.minutes)}</span>
              <div className="annual-month-track">{month.minutes == null ? <i className="missing" /> : <i style={{ height: `${Math.max(3, month.minutes / maxMonth * 100)}%` }} className={report.topMonth?.month === month.month ? 'top' : ''} />}</div>
              <span>{month.month}月</span>
            </div>)}
          </div>
        </div>
        <div className="annual-ranking"><h3>最常相伴 <span>{report.source === 'steam_replay' ? '按年度占比' : '按记录时长'}</span></h3>
          {report.games.slice(0, presentation ? 3 : 5).map((game, index) => <div className="annual-rank-row" key={game.appId}><span>0{index + 1}</span><b>{game.name}</b><em>{annualGameMetric(game)}</em></div>)}
        </div>
        {report.demo && <div className="annual-demo-note">设计演示数据 · 不是你的真实年度报告</div>}
      </section>}

      {page === 2 && <section className="annual-preferences">
        <div className="annual-page-heading"><span>03 · YOUR PLAY STYLE</span><h2>你的偏好，<br />正在成形</h2><p>来自真实游玩，不是 AI 性格判断。</p></div>
        <div className="annual-tags">{(report.tags || []).slice(0, presentation ? 4 : 6).map(tag => <span key={tag.id || tag.name}>{tag.name}<small>{tag.weight}</small></span>)}</div>
        {report.achievements != null && <div className="annual-achievements"><b>{report.achievements}</b><span>个年度成就</span></div>}
        <div className="annual-metric-grid">
          <div><b>{report.rareAchievements || 0}</b><span>稀有成就</span></div>
          <div><b>{report.achievementGames || 0}</b><span>有成就的游戏</span></div>
          <div><b>{report.badges || 0}</b><span>年度徽章</span></div>
        </div>
        <div className="annual-platforms"><h3>设备与输入 <span>手柄占比可与其他设备重叠</span></h3><div>
          {[['Windows', report.platforms?.windows], ['macOS', report.platforms?.mac], ['Steam Deck', report.platforms?.deck], ['手柄', report.platforms?.controller]].map(([label, value]) => <section key={label}><b>{Number(value || 0).toFixed(1)}%</b><span>{label}</span></section>)}
        </div></div>
        <p className="annual-community">{report.reviews || 0} 篇评测 · {report.screenshots || 0} 张截图 · {report.totalSessions || 0} 次出发</p>
        {report.demo && <div className="annual-demo-note">设计演示数据 · 不是你的真实年度报告</div>}
      </section>}
    </article>
  );
}

function AnnualReportModal({ me, onClose }) {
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
    setReport(null); setErr('');
    const A = window.YBAccount;
    if (!me || !A?.steam) { setErr('登录后即可生成年度旅程'); return; }
    setBusy(true);
    A.steam.annual(new Date().getFullYear())
      .then(setReport).catch(error => setErr(annualError(error))).finally(() => setBusy(false));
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
    setBusy(true); setErr(''); setNotice('');
    try { setNotice(await annualExport(report, page, theme)); }
    catch (error) { setErr(error.message || '海报生成失败，请重试'); }
    finally { setBusy(false); }
  };
  return (
    <div className={`annual-scrim${presentation ? ' annual-presentation' : ''}`}>
      <section className="annual-shell" role="dialog" aria-modal="true" aria-label="游伴年度旅程" data-theme={theme}>
        {presentation ? <header className="annual-presentation-top"><button onClick={() => setPresentation(false)} aria-label="返回编辑">‹</button><b>游伴 YouBan</b><span>0{page + 1} / 03</span></header> : <header className="annual-topbar"><button onClick={onClose} aria-label="返回">‹</button><div><b>游伴年度旅程</b><span>{demo ? 'DESIGN PREVIEW' : 'STEAM REPLAY · YOUR YEAR'}</span></div>
          <div className="annual-theme-switch" aria-label="选择海报配色">{ANNUAL_THEMES.map(item => <button key={item.id} className={theme === item.id ? 'on' : ''} style={{ '--swatch': item.color }} onClick={() => { setTheme(item.id); setNotice(''); }} title={item.name} aria-label={item.name} aria-pressed={theme === item.id} />)}</div>
        </header>}
        <div className="annual-scroll" ref={scrollRef} onTouchStart={event => { touchRef.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }} onTouchEnd={event => {
          if (!touchRef.current) return;
          const dx = event.changedTouches[0].clientX - touchRef.current.x;
          const dy = event.changedTouches[0].clientY - touchRef.current.y;
          if (presentation && dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.4) { setPresentation(false); touchRef.current = null; return; }
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) goPage(page + (dx < 0 ? 1 : -1));
          touchRef.current = null;
        }}>
          {err && <div className="annual-error">{err}</div>}
          {busy && !report && <div className="annual-loading">正在读取 Steam 官方年度回顾…</div>}
          {report && <AnnualReportContent report={report} page={page} theme={theme} presentation={presentation} />}
        </div>
        {!presentation && <footer className="annual-actions">
          <div className="annual-page-dots">{['总览', '节奏', '偏好'].map((label, index) => <button key={label} className={page === index ? 'on' : ''} onClick={() => goPage(index)} aria-label={`第${index + 1}页：${label}`} aria-pressed={page === index}>0{index + 1} {label}</button>)}</div>
          <div className="annual-share-note"><span>{notice || `1080 × 1440 PNG · 第 ${page + 1} / 3 页`}</span><button className="annual-export-link" onClick={share} disabled={!report || busy}>{busy ? '生成中…' : '保存本页 PNG'}</button></div>
          <div className="annual-share-row"><button onClick={() => goPage(page - 1)} disabled={page === 0} aria-label="上一页">‹</button><button className="annual-share-button" onClick={() => setPresentation(true)} disabled={!report || busy}>进入截图分享模式</button><button onClick={() => goPage(page + 1)} disabled={page === 2} aria-label="下一页">›</button></div>
        </footer>}
      </section>
    </div>
  );
}

Object.assign(window, { AnnualReportModal, AnnualReportContent, ANNUAL_DEMO });
