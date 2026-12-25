(function (root) {
  const esc = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const hours = minutes => (Math.round(Number(minutes || 0) / 6) / 10).toFixed(1);
  const clip = (value, length) => {
    const chars = Array.from(String(value || ''));
    return chars.length > length ? `${chars.slice(0, length - 1).join('')}…` : chars.join('');
  };
  const wrap = (value, length) => {
    const chars = Array.from(String(value || ''));
    const lines = [];
    for (let i = 0; i < chars.length && lines.length < 3; i += length) lines.push(chars.slice(i, i + length).join(''));
    return lines;
  };
  const text = (x, y, value, size, color, weight = 400, extra = '') => `<text x="${x}" y="${y}" font-family="'Noto Sans SC','PingFang SC',sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}" ${extra}>${esc(value)}</text>`;
  const coverUrl = appId => /^\d+$/.test(String(appId)) ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg` : '';

  function render(report, covers = {}) {
    const games = (report.games || []).slice(0, 3);
    const months = Array.isArray(report.monthly) ? report.monthly : Array.from({ length: 12 }, (_, i) => ({ month: i + 1, minutes: null }));
    const maxMonth = Math.max(1, ...months.map(month => month.minutes || 0));
    const summary = wrap(report.summary || '下一段旅程，等你开启。', 26);
    const parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="1440" viewBox="0 0 1080 1440">',
      '<defs><linearGradient id="coverShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0D0B09" stop-opacity="0"/><stop offset="1" stop-color="#0D0B09" stop-opacity=".72"/></linearGradient></defs>',
      '<rect width="1080" height="1440" fill="#FAF7F3"/>',
      '<rect width="1080" height="420" fill="#343231"/>',
      '<path d="M760 0H1080V220L920 150L820 250L700 120Z" fill="#C4A35A" opacity=".12"/>',
      text(72, 76, '游伴 YouBan', 31, '#FAF7F3', 700),
      text(72, 122, report.demo ? 'YEAR IN PLAY · 设计演示数据' : 'YEAR IN PLAY · 年度旅程档案', 17, '#C4A35A', 700, 'letter-spacing="3"'),
      '<rect x="1000" y="62" width="12" height="12" fill="#FF4400"/>',
      text(72, 254, String(report.year), 112, '#FAF7F3', 900),
      text(420, 246, '年度旅程', 42, '#FAF7F3', 700),
      text(72, 374, hours(report.totalMinutes), 88, '#FAF7F3', 900),
      text(360, 370, '小时', 26, '#E8E0D0', 500),
      text(650, 340, String(report.activeCount || 0), 56, '#FAF7F3', 800),
      text(650, 378, '个活跃项目', 20, '#B0A090', 500),
      text(875, 340, String(report.newProjectCount || 0), 56, '#FAF7F3', 800),
      text(875, 378, '个新旅程', 20, '#B0A090', 500),
    ];
    if (!games.length) parts.push(text(72, 560, '记录刚刚启程，下一段旅程等你开启。', 30, '#343231', 600));
    games.forEach((game, index) => {
      const x = 72 + index * 316;
      const data = covers[game.appId];
      parts.push(`<clipPath id="cover${index}"><rect x="${x}" y="472" width="296" height="190" rx="10"/></clipPath>`);
      parts.push(`<rect x="${x}" y="472" width="296" height="190" rx="10" fill="#E8E0D0"/>`);
      if (data) {
        parts.push(`<image x="${x}" y="472" width="296" height="190" preserveAspectRatio="xMidYMid slice" clip-path="url(#cover${index})" href="${esc(data)}"/>`);
        parts.push(`<rect x="${x}" y="472" width="296" height="190" fill="url(#coverShade)" clip-path="url(#cover${index})"/>`);
      }
      parts.push(text(x + 18, 632, `0${index + 1}`, 44, data ? '#FAF7F3' : '#C4A35A', 900));
      parts.push(text(x, 708, clip(game.name, 22), 23, '#343231', 700));
      parts.push(text(x, 744, `${hours(game.minutes)} 小时`, 20, '#6A6050', 600));
    });
    summary.forEach((line, index) => parts.push(text(72, 820 + index * 42, line, 28, '#343231', index === 0 ? 700 : 400)));
    parts.push(text(72, 958, '月度节奏', 24, '#343231', 700));
    parts.push(text(1008, 958, report.precision === 'estimated' ? '区间均摊估算' : '快照差值', 16, '#6A6050', 400, 'text-anchor="end"'));
    parts.push('<line x1="72" y1="1142" x2="1008" y2="1142" stroke="#DCC6B2"/>');
    months.forEach(month => {
      const x = 72 + month.month * 72 - 60;
      const value = month.minutes;
      if (value == null) {
        parts.push(`<line x1="${x}" y1="1134" x2="${x + 34}" y2="1134" stroke="#DCC6B2" stroke-width="3"/>`);
      } else {
        const height = Math.max(3, Math.round(value / maxMonth * 142));
        parts.push(`<rect x="${x}" y="${1138 - height}" width="34" height="${height}" rx="3" fill="${month.month === report.topMonth?.month ? '#C4A35A' : '#343231'}"/>`);
        parts.push(text(x + 17, 1118 - height, hours(value), 13, '#6A6050', 500, 'text-anchor="middle"'));
      }
      parts.push(text(x + 17, 1180, `${month.month}月`, 15, '#6A6050', 400, 'text-anchor="middle"'));
    });
    const coverage = report.coverage || {};
    parts.push(text(72, 1230, `${coverage.from || '—'} — ${coverage.to || '—'} · ${coverage.snapshotCount || 0} 份快照`, 17, '#6A6050', 400));
    parts.push(text(72, 1264, '年度时长取快照差值；无记录月份不按零小时填充。', 16, '#6A6050', 400));
    parts.push('<line x1="72" y1="1320" x2="1008" y2="1320" stroke="#343231" stroke-width="2"/>');
    parts.push(text(72, 1380, '游伴 YouBan', 28, '#343231', 800));
    parts.push(text(1008, 1378, 'OFF-CIRCLE STUDIO', 20, '#343231', 700, 'text-anchor="end" letter-spacing="2"'));
    parts.push('</svg>');
    return parts.join('');
  }

  const api = { render, coverUrl, escape: esc };
  root.YBAnnualPoster = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
