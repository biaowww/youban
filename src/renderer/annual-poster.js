(function (root) {
  const PALETTES = {
    gold: { paper: '#FAF7F3', ink: '#343231', accent: '#C4A35A', soft: '#F0E4D3', signal: '#F0643C', muted: '#6A6050', line: '#DCC6B2', onDark: '#FAF7F3' },
    clay: { paper: '#FFF7ED', ink: '#3C2922', accent: '#D9683C', soft: '#F9DCC5', signal: '#2D6A4F', muted: '#80665A', line: '#E8C4AE', onDark: '#FFF9F2' },
    jade: { paper: '#F1F5ED', ink: '#25382F', accent: '#6E9B7B', soft: '#DCE8D5', signal: '#E5753D', muted: '#627266', line: '#C7D3BE', onDark: '#F8FAF2' },
  };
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
  const metric = game => game.sharePercent != null ? `${Number(game.sharePercent).toFixed(2)}% 年度占比` : `${hours(game.minutes)} 小时`;
  const source = report => report.source === 'steam_replay'
    ? `STEAM REPLAY · ${report.coverage?.from || '—'} — ${report.coverage?.to || '—'} (GMT)`
    : `快照记录 · ${report.coverage?.from || '—'} — ${report.coverage?.to || '—'} · ${report.coverage?.snapshotCount || 0} 份`;

  function begin(report, p, page, dark = false) {
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 1080 1440">',
      `<rect width="1080" height="1440" fill="${dark ? p.ink : p.paper}"/>`,
      `<path d="M820 -80L1160 80L1020 300L760 140Z" fill="${p.accent}" opacity=".18"/>`,
      `<circle cx="1020" cy="470" r="8" fill="${p.signal}"/><circle cx="970" cy="470" r="4" fill="${p.accent}"/>`,
      text(64, 72, '游伴 YouBan', 30, dark ? p.onDark : p.ink, 800),
      text(64, 116, `${report.demo ? '设计演示数据 · ' : ''}YEAR IN PLAY · 0${page + 1} / 03`, 17, p.accent, 700, 'letter-spacing="2"'),
      `<rect x="984" y="54" width="36" height="36" rx="5" fill="${p.accent}" transform="rotate(12 1002 72)"/>`,
    ];
  }

  function footer(parts, report, p, page, dark = false) {
    const color = dark ? p.onDark : p.ink;
    parts.push(`<line x1="64" y1="1310" x2="1016" y2="1310" stroke="${color}" stroke-width="2"/>`);
    parts.push(text(64, 1344, source(report), 15, dark ? p.accent : p.muted, 500));
    parts.push(text(64, 1368, report.source === 'steam_replay' ? '不含离线、私密游戏与非游戏软件 · 官方年度统计口径' : '年度时长取快照差值 · 未记录月份不填零', 14, dark ? p.accent : p.muted, 400));
    parts.push(text(64, 1392, '游伴 YouBan', 27, color, 800));
    parts.push(text(1016, 1390, `0${page + 1} · OFF-CIRCLE STUDIO`, 18, color, 700, 'text-anchor="end" letter-spacing="1"'));
    parts.push('</svg>');
    return parts.join('');
  }

  function overview(report, covers, p) {
    const parts = begin(report, p, 0, true);
    parts.push(`<path d="M-80 500L390 350L730 490L1110 360V660H-80Z" fill="${p.accent}" opacity=".08"/>`);
    parts.push(text(60, 306, String(report.year), 176, p.onDark, 900, 'letter-spacing="-10"'));
    parts.push(text(68, 374, '年度旅程 / 把每一局，留成坐标', 29, p.onDark, 600));
    const stats = [[hours(report.totalMinutes), '小时'], [report.activeCount || 0, '活跃项目'], [report.newProjectCount || 0, '新旅程']];
    stats.forEach(([value, label], index) => {
      const x = 68 + index * 328;
      parts.push(text(x, 492, String(value), index ? 64 : 80, p.onDark, 850));
      parts.push(text(x, 532, label, 21, p.accent, 600));
    });
    const games = (report.games || []).slice(0, 3);
    games.forEach((game, index) => {
      const x = 68 + index * 318;
      const y = 610;
      const angle = [-3, 2, -1][index];
      const data = covers[game.appId];
      parts.push(`<g transform="rotate(${angle} ${x + 148} ${y + 100})">`);
      parts.push(`<rect x="${x + 9}" y="${y + 12}" width="296" height="204" rx="12" fill="${p.accent}" opacity=".7"/>`);
      parts.push(`<clipPath id="cover${index}"><rect x="${x}" y="${y}" width="296" height="204" rx="12"/></clipPath>`);
      parts.push(`<rect x="${x}" y="${y}" width="296" height="204" rx="12" fill="${p.soft}"/>`);
      if (data) {
        parts.push(`<image x="${x}" y="${y}" width="296" height="204" preserveAspectRatio="xMidYMid slice" clip-path="url(#cover${index})" href="${esc(data)}"/>`);
        parts.push(`<rect x="${x}" y="${y + 126}" width="296" height="78" fill="${p.ink}" opacity=".74" clip-path="url(#cover${index})"/>`);
      }
      parts.push(text(x + 18, y + 178, `0${index + 1}`, 46, data ? p.onDark : p.accent, 900));
      parts.push('</g>');
      parts.push(text(x, 872, clip(game.name, 22), 23, p.onDark, 700));
      parts.push(text(x, 910, metric(game), 19, p.accent, 600));
    });
    if (!games.length) parts.push(text(68, 720, '记录刚刚启程，下一段旅程等你开启。', 30, p.onDark, 600));
    wrap(report.summary || '下一段旅程，等你开启。', 29).forEach((line, index) => parts.push(text(68, 1002 + index * 44, line, 28, p.onDark, index === 0 ? 700 : 400)));
    if (report.achievements != null) {
      parts.push(`<rect x="68" y="1166" width="360" height="76" rx="9" fill="${p.accent}" transform="rotate(-2 248 1204)"/>`);
      parts.push(text(90, 1216, `${report.achievements} 个年度成就`, 29, p.ink, 800));
      parts.push(text(472, 1214, `${report.totalSessions || 0} 次出发 · ${report.rareAchievements || 0} 个稀有成就`, 21, p.onDark, 500));
    }
    return footer(parts, report, p, 0, true);
  }

  function rhythm(report, covers, p) {
    const parts = begin(report, p, 1);
    parts.push(text(710, 316, '12', 250, p.accent, 900, 'opacity=".16"'));
    parts.push(text(64, 208, '每一局，都有自己的时节', 43, p.ink, 800));
    parts.push(text(66, 258, `${report.year} · 月度节奏`, 24, p.muted, 500));
    const months = Array.isArray(report.monthly) ? report.monthly : Array.from({ length: 12 }, (_, i) => ({ month: i + 1, minutes: null }));
    const maxMonth = Math.max(1, ...months.map(month => month.minutes || 0));
    if (report.topMonth) {
      parts.push(text(68, 378, `${report.topMonth.month} 月`, 28, p.ink, 700));
      parts.push(text(68, 492, hours(report.topMonth.minutes), 100, p.accent, 900));
      parts.push(text(356, 482, '小时 · 年度高峰', 25, p.muted, 500));
      parts.push(text(740, 428, `${report.totalSessions || 0}`, 64, p.ink, 800));
      parts.push(text(740, 470, '次游玩出发', 20, p.muted, 500));
    }
    parts.push(`<rect x="48" y="552" width="984" height="342" rx="18" fill="${p.soft}"/>`);
    parts.push(`<line x1="70" y1="804" x2="1010" y2="804" stroke="${p.line}" stroke-width="2"/>`);
    months.forEach((month, index) => {
      const x = 76 + index * 77;
      const value = month.minutes;
      if (value == null) {
        parts.push(`<line x1="${x}" y1="800" x2="${x + 38}" y2="800" stroke="${p.line}" stroke-width="3"/>`);
      } else {
        const height = Math.max(3, Math.round(value / maxMonth * 190));
        parts.push(`<rect x="${x}" y="${800 - height}" width="38" height="${height}" rx="5" fill="${month.month === report.topMonth?.month ? p.accent : p.ink}"/>`);
        parts.push(text(x + 19, 780 - height, hours(value), 14, p.muted, 500, 'text-anchor="middle"'));
      }
      parts.push(text(x + 19, 842, `${month.month}月`, 16, p.muted, 500, 'text-anchor="middle"'));
    });
    parts.push(text(66, 962, '最常相伴', 28, p.ink, 800));
    parts.push(text(1012, 960, report.precision === 'estimated' ? '区间均摊估算' : report.source === 'steam_replay' ? '按官方年度占比' : '按快照差值', 16, p.muted, 400, 'text-anchor="end"'));
    (report.games || []).slice(0, 3).forEach((game, index) => {
      const y = 1000 + index * 84;
      const data = covers[game.appId];
      parts.push(`<rect x="66" y="${y}" width="58" height="58" rx="7" fill="${p.soft}"/>`);
      if (data) parts.push(`<image x="66" y="${y}" width="58" height="58" preserveAspectRatio="xMidYMid slice" href="${esc(data)}"/>`);
      parts.push(text(148, y + 37, `${index + 1}. ${clip(game.name, 33)}`, 24, p.ink, 700));
      parts.push(text(1012, y + 37, metric(game), 20, p.accent, 700, 'text-anchor="end"'));
    });
    return footer(parts, report, p, 1);
  }

  function preferences(report, covers, p) {
    const parts = begin(report, p, 2, true);
    parts.push(text(64, 216, '你的偏好，正在成形', 46, p.onDark, 800));
    parts.push(text(66, 262, '来自真实游玩，不是 AI 性格判断', 21, p.accent, 500));
    (report.tags || []).slice(0, 5).forEach((tag, index) => {
      const width = Math.min(550, 70 + Array.from(tag.name).length * 21);
      const x = index % 2 ? 118 : 66;
      const y = 320 + index * 78;
      parts.push(`<g transform="rotate(${index % 2 ? 2 : -2} ${x + width / 2} ${y + 28})">`);
      parts.push(`<rect x="${x}" y="${y}" width="${width}" height="58" rx="29" fill="${p.accent}" opacity="${index === 0 ? '.95' : '.24'}" stroke="${p.accent}" stroke-width="2"/>`);
      parts.push(text(x + 26, y + 38, `${tag.name} · ${tag.weight}`, 23, index === 0 ? p.ink : p.onDark, 600));
      parts.push('</g>');
    });
    if (!(report.tags || []).length) parts.push(text(66, 380, '偏好标签等待更多记录', 26, p.accent, 500));
    if (report.achievements != null) {
      parts.push(text(62, 832, String(report.achievements), 176, p.onDark, 900, 'letter-spacing="-6"'));
      parts.push(text(68, 890, '个年度成就', 30, p.accent, 700));
      const stats = [[report.rareAchievements || 0, '稀有成就'], [report.achievementGames || 0, '有成就的游戏'], [report.badges || 0, '徽章']];
      stats.forEach(([value, label], index) => {
        const x = 68 + index * 318;
        parts.push(text(x, 1000, String(value), 55, p.onDark, 800));
        parts.push(text(x, 1038, label, 20, p.accent, 500));
      });
    }
    const platforms = [['Windows', report.platforms?.windows], ['macOS', report.platforms?.mac], ['Steam Deck', report.platforms?.deck], ['手柄', report.platforms?.controller]];
    platforms.forEach(([label, value], index) => {
      const x = 68 + index * 238;
      parts.push(text(x, 1152, `${Number(value || 0).toFixed(1)}%`, 31, p.onDark, 700));
      parts.push(text(x, 1186, label, 17, p.accent, 500));
    });
    parts.push(text(68, 1252, `${report.reviews || 0} 篇评测 · ${report.screenshots || 0} 张截图 · ${report.totalSessions || 0} 次出发`, 20, p.onDark, 500));
    return footer(parts, report, p, 2, true);
  }

  function render(report, covers = {}, options = {}) {
    const p = PALETTES[options.palette] || PALETTES.gold;
    const page = Math.max(0, Math.min(2, Number(options.page) || 0));
    if (page === 1) return rhythm(report, covers, p);
    if (page === 2) return preferences(report, covers, p);
    return overview(report, covers, p);
  }

  const api = { render, coverUrl, palettes: PALETTES, escape: esc };
  root.YBAnnualPoster = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
