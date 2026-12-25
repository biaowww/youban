const ANNUAL_DEMO = {
  year: 2026, status: 'partial', precision: 'estimated', demo: true,
  totalMinutes: 327 * 60, activeCount: 24, newProjectCount: 7, gameCount: 289,
  games: [
    { appId: '2358720', name: '黑神话：悟空', minutes: 4860, totalMinutes: 6000 },
    { appId: '1245620', name: 'Elden Ring', minutes: 3480, totalMinutes: 7200 },
    { appId: '1172380', name: 'STAR WARS Jedi: Fallen Order', minutes: 2340, totalMinutes: 3600 },
  ],
  monthly: [null, null, null, null, null, { month: 6, minutes: 840 }, { month: 7, minutes: 1920 }, { month: 8, minutes: 2580 }, { month: 9, minutes: 3120 }, { month: 10, minutes: 4080 }, { month: 11, minutes: 3600 }, { month: 12, minutes: 4620 }].map((m, i) => m || { month: i + 1, minutes: null }),
  topMonth: { month: 12, minutes: 4620 },
  coverage: { from: '2026-06-21', to: '2026-12-26', snapshotCount: 18 },
  summary: '已记录的区间里，你走过了 327 小时、24 个活跃项目，最常相伴的是《黑神话：悟空》。月度节奏按采集区间均摊估算。',
};
ANNUAL_DEMO.monthly = [1, 2, 3, 4, 5].map(month => ({ month, minutes: null })).concat(ANNUAL_DEMO.monthly.slice(5));

function annualDemo() { return new URLSearchParams(window.location.search).get('annualDemo') === '1'; }
function annualHours(minutes) { return (Math.round(Number(minutes || 0) / 6) / 10).toFixed(1); }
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
    try { covers[game.appId] = await annualCover(game.appId); } catch { /* 无封面时使用排版卡 */ }
  }));
  const svg = window.YBAnnualPoster.render(report, covers);
  const image = await annualImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1440;
  canvas.getContext('2d').drawImage(image, 0, 0, 1080, 1440);
  const png = await annualPng(canvas);
  const file = new File([png], `游伴-${report.year}-年度旅程.png`, { type: 'image/png' });
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `我的 ${report.year} 游伴年度旅程` });
      return '已打开系统分享';
    } catch (error) {
      if (error.name === 'AbortError') return '已取消分享';
    }
  }
  annualDownload(png, report.year);
  return '海报 PNG 已保存';
}

function AnnualReportContent({ report }) {
  const maxMonth = Math.max(1, ...(report.monthly || []).map(month => month.minutes || 0));
  return (
    <article className="annual-content">
      <section className="annual-hero">
        <div className="annual-kicker">YEAR IN PLAY · 年度旅程档案</div>
        <div className="annual-year-row"><b>{report.year}</b><span>年度旅程</span></div>
        <div className="annual-hero-stats">
          <div><b>{annualHours(report.totalMinutes)}</b><span>小时</span></div>
          <div><b>{report.activeCount}</b><span>活跃项目</span></div>
          <div><b>{report.newProjectCount}</b><span>新旅程</span></div>
        </div>
      </section>

      {report.demo && <div className="annual-demo-note">设计演示数据 · 不是你的真实年度报告</div>}
      {report.status === 'partial' && !report.demo && <div className="annual-coverage-note">当前为已有快照记录，未覆盖的时段不按零小时填充。</div>}

      <section className="annual-games">
        {report.games.length ? report.games.slice(0, 3).map((game, index) => {
          const cover = window.YBAnnualPoster.coverUrl(game.appId);
          return <div className="annual-game" key={game.appId}>
            <div className="annual-game-cover">{cover
              ? <img src={cover} crossOrigin="anonymous" alt="" onError={e => { e.target.style.display = 'none'; }} />
              : <span>0{index + 1}</span>}<b>0{index + 1}</b></div>
            <h3>{game.name}</h3><p>{annualHours(game.minutes)} 小时</p>
          </div>;
        }) : <div className="annual-empty">记录刚刚启程。下一份快照到来后，这里会出现你的年度变化。</div>}
      </section>

      <p className="annual-summary">{report.summary}</p>

      <section className="annual-monthly">
        <div className="annual-section-head"><h3>月度节奏</h3><span>{report.precision === 'estimated' ? '区间均摊估算' : '快照差值'}</span></div>
        <div className="annual-chart">
          {(report.monthly || []).map(month => <div className="annual-month" key={month.month}>
            <span className="annual-month-value">{month.minutes == null ? '' : annualHours(month.minutes)}</span>
            <div className="annual-month-track">{month.minutes == null ? <i className="missing" /> : <i style={{ height: `${Math.max(3, month.minutes / maxMonth * 100)}%` }} className={report.topMonth?.month === month.month ? 'top' : ''} />}</div>
            <span>{month.month}月</span>
          </div>)}
        </div>
      </section>
      <div className="annual-coverage">{report.coverage.from} — {report.coverage.to} · {report.coverage.snapshotCount} 份快照<br />年度时长取快照差值；无记录月份不按零小时填充。</div>
    </article>
  );
}

function AnnualReportModal({ me, onClose }) {
  const demo = annualDemo();
  const [report, setReport] = useState(demo ? ANNUAL_DEMO : null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (demo) return;
    const A = window.YBAccount;
    if (!me || !A?.steam) { setErr('登录后即可生成年度旅程'); return; }
    setBusy(true);
    A.steam.annual(new Date().getFullYear())
      .then(setReport).catch(ex => setErr(ex.message || '年度报告读取失败')).finally(() => setBusy(false));
  }, [demo, me && me.id]);
  useEffect(() => {
    const key = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const share = async () => {
    if (!report || busy) return;
    setBusy(true); setErr(''); setNotice('');
    try { setNotice(await annualExport(report)); }
    catch (ex) { setErr(ex.message || '海报生成失败，请重试'); }
    finally { setBusy(false); }
  };
  return (
    <div className="annual-scrim">
      <section className="annual-shell" role="dialog" aria-modal="true" aria-label="游伴年度旅程">
        <header className="annual-topbar"><button onClick={onClose} aria-label="返回">‹</button><div><b>游伴年度旅程</b><span>{demo ? 'DESIGN PREVIEW' : 'YOUR YEAR IN PLAY'}</span></div><i /></header>
        <div className="annual-scroll">
          {err && <div className="annual-error">{err}</div>}
          {busy && !report && <div className="annual-loading">正在整理你的年度旅程…</div>}
          {report && <AnnualReportContent report={report} />}
        </div>
        <footer className="annual-actions"><div>{notice || '1080 × 1440 PNG · 适合保存与分享'}</div><button onClick={share} disabled={!report || busy}>{busy ? '生成中…' : '分享 / 保存海报'}</button></footer>
      </section>
    </div>
  );
}

Object.assign(window, { AnnualReportModal, AnnualReportContent, ANNUAL_DEMO });
