import {
  buildDropWavesCss,
  buildFlipWavesCss,
  buildPopWavesCss,
  embedFontsCss,
  escXml,
  renderSampleBadge,
  seededRandom,
  shortHash,
  wrapSvg
} from './theme.mjs';
import { renderIconSvg } from './icons.mjs';
import { buildNameGrid } from './pixel-font.mjs';
import { getPortraitShade } from './portrait.mjs';

function wrapText(text, maxChars = 66, maxLines = 2) {
  const words = String(text ?? '').trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = current ? `${current} ${w}` : w;
    if (next.length <= maxChars) {
      current = next;
    } else {
      if (current) lines.push(current);
      if (lines.length === maxLines) {
        const prev = lines[maxLines - 1];
        lines[maxLines - 1] = prev.slice(0, Math.max(0, maxChars - 1)).trimEnd() + '…';
        return lines;
      }
      current = w;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function formatNum(n) {
  return Number(n ?? 0).toLocaleString('en-US');
}

function formatDateShort(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export async function renderHeaderCard({ config, portraitGrid, palette, mode }) {
  const W = 1280;
  const H = 420;

  const roleLines = wrapText(config.role, 58, 2);
  const locationText = `${config.location}  ·  @${config.username}`;
  const badgeText = `github.com/${config.username}`;
  const allText = [roleLines.join(' '), locationText, badgeText, config.shortName].join(' ');

  const fontCss = await embedFontsCss({
    regularText: allText,
    boldText: allText
  });

  const waveCss = buildPopWavesCss({ waves: 24, duration: 12, buildEndPct: 22, holdEndPct: 88, clearEndPct: 94 });

  // Portrait 40x40 grid on the left (360x360 inside 1280x420)
  const pX0 = 36;
  const pY0 = 30;
  const pStep = 9;
  const pSize = 7.2;
  const portraitRects = [];

  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const shade = portraitGrid[y][x];
      const fill = getPortraitShade(shade, mode, palette.squares[0]);
      // Ripple outward from center-top of face
      const dist = Math.hypot(x - 20, y - 16) / 28;
      const wave = Math.min(23, Math.floor(dist * 24));
      portraitRects.push(
        `<rect class="pw${wave}" x="${(pX0 + x * pStep).toFixed(1)}" y="${(pY0 + y * pStep).toFixed(1)}" width="${pSize}" height="${pSize}" rx="1.8" fill="${fill}"/>`
      );
    }
  }

  // Name 53x11 grid on the right
  const cols = 53;
  const rows = 11;
  const nameGrid = buildNameGrid(config.shortName, cols, rows);
  const rand = seededRandom(42021);
  const nX0 = 442;
  const nY0 = 44;
  const nStep = 15;
  const nSize = 12;

  const colBuckets = 18;
  const nameFinalColor = mode === 'dark' ? '#FF5A5E' : '#E1141A';
  const nameSweepColor = mode === 'dark' ? '#FFF1F0' : '#FF8588';
  const bgFinalColor = palette.squares[0];

  const nameKeyframes = [];
  const nameRules = [];

  for (let b = 0; b < colBuckets; b++) {
    const tLightStart = +(6 + (b / (colBuckets - 1)) * 14).toFixed(2);
    const tLightPeak = +(tLightStart + 2.5).toFixed(2);
    const tLightSettle = +(tLightStart + 4.8).toFixed(2);
    const tSweepStart = +(36 + (b / (colBuckets - 1)) * 18).toFixed(2);
    const tSweepPeak = +(tSweepStart + 3).toFixed(2);
    const tSweepEnd = +(tSweepStart + 7).toFixed(2);

    for (let lvl = 0; lvl < 4; lvl++) {
      const startColor = palette.squares[lvl];
      // Name squares: start random contribution -> light up L->R -> sweep soft light -> hold -> clear
      nameKeyframes.push(
        `@keyframes nms_${b}_${lvl}{` +
          `0%,${tLightStart}%{opacity:1;fill:${startColor};transform:scale(1)}` +
          `${tLightPeak}%{opacity:1;fill:${nameFinalColor};transform:scale(1.16)}` +
          `${tLightSettle}%,${tSweepStart}%{opacity:1;fill:${nameFinalColor};transform:scale(1)}` +
          `${tSweepPeak}%{opacity:1;fill:${nameSweepColor};transform:scale(1.12)}` +
          `${tSweepEnd}%,88%{opacity:1;fill:${nameFinalColor};transform:scale(1)}` +
          `93%,100%{opacity:0;fill:${startColor};transform:scale(0.35)}` +
        `}`
      );
      nameRules.push(
        `.nms_${b}_${lvl}{transform-box:fill-box;transform-origin:center;animation:nms_${b}_${lvl} 12s cubic-bezier(.22,1,.36,1) infinite}`
      );

      // Background squares: start random contribution -> settle to quiet grid -> hold -> clear
      nameKeyframes.push(
        `@keyframes nbg_${b}_${lvl}{` +
          `0%,${tLightStart}%{opacity:0.95;fill:${startColor};transform:scale(1)}` +
          `${tLightSettle}%,88%{opacity:0.75;fill:${bgFinalColor};transform:scale(1)}` +
          `93%,100%{opacity:0;fill:${startColor};transform:scale(0.35)}` +
        `}`
      );
      nameRules.push(
        `.nbg_${b}_${lvl}{transform-box:fill-box;transform-origin:center;animation:nbg_${b}_${lvl} 12s ease-out infinite}`
      );
    }
  }

  const nameRects = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const isLit = nameGrid[y][x];
      const r = rand();
      const lvl = r > 0.84 ? 3 : r > 0.62 ? 2 : r > 0.35 ? 1 : 0;
      const bucket = Math.min(colBuckets - 1, Math.floor((x / cols) * colBuckets));
      const cls = isLit ? `nms_${bucket}_${lvl}` : `nbg_${bucket}_${lvl}`;
      const restFill = isLit ? nameFinalColor : bgFinalColor;
      const restOp = isLit ? '1' : '0.75';
      nameRects.push(
        `<rect class="${cls}" x="${nX0 + x * nStep}" y="${nY0 + y * nStep}" width="${nSize}" height="${nSize}" rx="2.6" fill="${restFill}" opacity="${restOp}"/>`
      );
    }
  }

  // Divider squares & role/location
  const roleSvg = roleLines
    .map((line, i) => `<text x="442" y="${252 + i * 28}" class="t-mono t-pri pw10" font-size="20" font-weight="700">${escXml(line)}</text>`)
    .join('\n');

  const metaY = roleLines.length > 1 ? 316 : 292;
  const statusSquares = Array.from({ length: 18 }, (_, i) => {
    const shade = i < 12 ? palette.squares[Math.min(4, 1 + Math.floor(i / 3))] : palette.squares[0];
    return `<rect class="pw${12 + Math.floor(i / 2)}" x="${442 + i * 14}" y="${metaY + 34}" width="10" height="10" rx="2" fill="${shade}"/>`;
  }).join('');

  const extraCss = `
    ${waveCss}
    ${nameKeyframes.join('')}
    ${nameRules.join('')}
  `;

  const body = `
    <rect x="24" y="20" width="384" height="380" rx="10" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
    ${portraitRects.join('\n    ')}
    ${nameRects.join('\n    ')}
    <line x1="442" y1="220" x2="1236" y2="220" stroke="${palette.border}" stroke-width="1"/>
    ${roleSvg}
    <g class="pw14">
      <rect x="442" y="${metaY - 12}" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
      <rect x="446" y="${metaY - 8}" width="4" height="4" rx="1" fill="${palette.card}"/>
      <text x="462" y="${metaY - 1}" class="t-mono t-sec" font-size="14.5">${escXml(locationText)}</text>
    </g>
    ${statusSquares}
    <text x="1236" y="${metaY + 43}" text-anchor="end" class="t-mono t-sec pw18" font-size="12.5">${escXml(badgeText)}</text>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.shortName} - ${config.role}`,
    palette,
    fontCss,
    extraCss,
    body
  });
}

export async function renderAboutCard({ config, palette, mode }) {
  const W = 1280;
  const H = 296;
  const commits = config.about.slice(0, 4);
  const rowsData = commits.map((c, idx) => ({
    hash: shortHash(c.message),
    message: c.message,
    date: c.date,
    isHead: idx === 0
  }));

  const textPool = [
    'ABOUT',
    'git log --graph --oneline',
    '(HEAD -> main)',
    ...rowsData.flatMap((r) => [r.hash, r.message, r.date])
  ].join(' ');

  const fontCss = await embedFontsCss({ regularText: textPool, boldText: textPool });
  const waveCss = buildPopWavesCss({ waves: 12, duration: 12, buildEndPct: 24, holdEndPct: 88, clearEndPct: 94 });

  const lineDrawCss = `
    @keyframes gitLine {
      0%, 3% { stroke-dashoffset: 170; opacity: 0.2; }
      22%, 88% { stroke-dashoffset: 0; opacity: 1; }
      94%, 100% { stroke-dashoffset: 170; opacity: 0.2; }
    }
    .git-line {
      stroke-dasharray: 170;
      stroke-dashoffset: 0;
      animation: gitLine 12s cubic-bezier(.22,1,.36,1) infinite;
    }
  `;

  const rowStartY = 96;
  const rowGap = 48;
  const lineX = 56;
  const lineTop = rowStartY;
  const lineBottom = rowStartY + (rowsData.length - 1) * rowGap;

  const commitRows = rowsData
    .map((r, i) => {
      const y = rowStartY + i * rowGap;
      const wNode = Math.min(11, 2 + i * 2);
      const wText = Math.min(11, 3 + i * 2);
      const nodeFill = i === 0 ? palette.squares[3] : palette.squares[2];
      const headOffset = r.isHead ? 132 : 0;

      const headPill = r.isHead
        ? `<g class="pw${wText}">
             <rect x="160" y="${y - 14}" width="120" height="22" rx="4" fill="${palette.squares[0]}" stroke="${palette.squares[3]}" stroke-width="1"/>
             <text x="220" y="${y + 1}" text-anchor="middle" class="t-mono" fill="${palette.squares[mode === 'dark' ? 4 : 3]}" font-size="11.5" font-weight="700">(HEAD -&gt; main)</text>
           </g>`
        : '';

      return `
      <g>
        <rect class="pw${wNode}" x="${lineX - 7}" y="${y - 7}" width="14" height="14" rx="3" fill="${nodeFill}" stroke="${palette.card}" stroke-width="2"/>
        <text x="82" y="${y + 4.5}" class="t-mono pw${wText}" fill="${palette.squares[mode === 'dark' ? 4 : 3]}" font-size="14" font-weight="700">${escXml(r.hash)}</text>
        ${headPill}
        <text x="${160 + headOffset}" y="${y + 4.5}" class="t-mono t-pri pw${wText}" font-size="14.5">${escXml(r.message)}</text>
        <text x="1238" y="${y + 4.5}" text-anchor="end" class="t-mono t-sec pw${wText}" font-size="13">${escXml(r.date)}</text>
      </g>`;
    })
    .join('\n');

  const body = `
    <g>
      <rect x="36" y="26" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
      <text x="58" y="37" class="t-mono t-pri" font-size="14" font-weight="700">ABOUT</text>
      <text x="1238" y="37" text-anchor="end" class="t-mono t-sec" font-size="13">git log --graph --oneline</text>
      <line x1="36" y1="54" x2="1244" y2="54" stroke="${palette.border}" stroke-width="1"/>
    </g>
    <line class="git-line" x1="${lineX}" y1="${lineTop}" x2="${lineX}" y2="${lineBottom}" stroke="${palette.squares[2]}" stroke-width="3" stroke-linecap="round"/>
    ${commitRows}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'About - Git Commit Log',
    palette,
    fontCss,
    extraCss: waveCss + '\n' + lineDrawCss,
    body
  });
}

export async function renderStackCard({ config, palette, mode }) {
  const W = 1280;
  const items = config.stack.slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const tileSize = 126;
  const gap = 18;
  const startX = Math.round((W - (cols * tileSize + (cols - 1) * gap)) / 2);
  const startY = 74;
  const H = startY + rows * tileSize + (rows - 1) * gap + 30;

  const textPool = ['STACK', `${items.length} tools`, ...items.map((t) => t.name)].join(' ');
  const fontCss = await embedFontsCss({ regularText: textPool, boldText: textPool });
  const flipCss = buildFlipWavesCss({ waves: Math.max(8, items.length), duration: 12 });

  const iconColor = mode === 'dark' ? palette.text : palette.text;
  const tileBg = mode === 'dark' ? '#1B0D0F' : '#F6EAE2';

  const tiles = items
    .map((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = startX + col * (tileSize + gap);
      const y = startY + row * (tileSize + gap);
      const fontSize = item.name.length > 11 ? 11.2 : 12.5;
      const iconHtml = renderIconSvg({
        slug: item.icon || item.name,
        x: x + (tileSize - 34) / 2,
        y: y + 28,
        size: 34,
        color: iconColor
      });

      return `
      <g class="fw${idx}">
        <rect x="${x}" y="${y}" width="${tileSize}" height="${tileSize}" rx="10" fill="${tileBg}" stroke="${palette.border}" stroke-width="1.2"/>
        <rect x="${x + tileSize - 16}" y="${y + 10}" width="6" height="6" rx="1.5" fill="${palette.squares[3]}"/>
        ${iconHtml}
        <text x="${x + tileSize / 2}" y="${y + 98}" text-anchor="middle" class="t-mono t-pri" font-size="${fontSize}" font-weight="700">${escXml(item.name)}</text>
      </g>`;
    })
    .join('\n');

  const body = `
    <g>
      <rect x="36" y="26" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
      <text x="58" y="37" class="t-mono t-pri" font-size="14" font-weight="700">STACK</text>
      <text x="1244" y="37" text-anchor="end" class="t-mono t-sec" font-size="13">${items.length} tools</text>
      <line x1="36" y1="54" x2="1244" y2="54" stroke="${palette.border}" stroke-width="1"/>
    </g>
    ${tiles}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'Tech Stack',
    palette,
    fontCss,
    extraCss: flipCss,
    body
  });
}

export async function renderStatsCard({ data, palette, mode }) {
  const W = 630;
  const H = 340;
  const stats = data.stats;
  const isSample = Boolean(data.isSample);

  const metrics = [
    { label: 'Commits', value: stats.commits },
    { label: 'PRs', value: stats.prs },
    { label: 'Issues', value: stats.issues },
    { label: 'Stars', value: stats.stars },
    { label: 'Repos', value: stats.repos }
  ];

  const subtitle = isSample
    ? 'Sample data'
    : `${formatNum(stats.followers)} followers`;

  const textPool = [
    'STATS',
    subtitle,
    ...metrics.flatMap((m) => [m.label, formatNum(m.value)])
  ].join(' ');

  const fontCss = await embedFontsCss({ regularText: textPool, boldText: textPool });
  const dropCss = buildDropWavesCss({ waves: 18, duration: 12, dropY: -28 });

  const maxBlocks = 12;
  const blockW = 54;
  const blockH = 12;
  const blockGap = 3.5;
  const baseY = 282;
  const colSpacing = 112;
  const startCenterX = 91;

  const towers = metrics
    .map((m, colIdx) => {
      const cx = startCenterX + colIdx * colSpacing;
      const x = cx - blockW / 2;
      const blocks =
        m.value <= 0
          ? 1
          : Math.max(1, Math.min(maxBlocks, Math.round(Math.log10(m.value + 1) * 3.6) + 1));

      const blockRects = [];
      for (let b = 0; b < blocks; b++) {
        const by = baseY - (b + 1) * (blockH + blockGap);
        const shadeIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 4));
        const wave = Math.min(17, colIdx * 2 + b);
        blockRects.push(
          `<rect class="dw${wave}" x="${x}" y="${by.toFixed(1)}" width="${blockW}" height="${blockH}" rx="2.5" fill="${palette.squares[shadeIdx]}"/>`
        );
      }

      const topY = baseY - blocks * (blockH + blockGap) - 10;
      const labelWave = Math.min(17, colIdx * 2 + blocks);

      return `
      <g>
        <text x="${cx}" y="${topY.toFixed(1)}" text-anchor="middle" class="t-mono t-pri dw${labelWave}" font-size="14" font-weight="700">${escXml(formatNum(m.value))}</text>
        ${blockRects.join('\n        ')}
        <text x="${cx}" y="${baseY + 24}" text-anchor="middle" class="t-mono t-sec" font-size="12.5">${escXml(m.label)}</text>
      </g>`;
    })
    .join('\n');

  const headerRight = isSample
    ? renderSampleBadge({ x: W - 128, y: 20, palette })
    : `<text x="596" y="37" text-anchor="end" class="t-mono t-sec" font-size="12.5">${escXml(subtitle)}</text>`;

  const body = `
    <g>
      <rect x="30" y="25" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
      <text x="52" y="36" class="t-mono t-pri" font-size="14" font-weight="700">STATS</text>
      ${headerRight}
      <line x1="30" y1="54" x2="600" y2="54" stroke="${palette.border}" stroke-width="1"/>
    </g>
    ${towers}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'GitHub Stats',
    palette,
    fontCss,
    extraCss: dropCss,
    body
  });
}

export async function renderLanguagesCard({ data, palette, mode }) {
  const W = 630;
  const H = 340;
  const isSample = Boolean(data.isSample);
  const rawLangs = data.languages?.length ? data.languages : [{ name: 'Unknown', color: palette.squares[3], size: 1 }];

  const totalSize = rawLangs.reduce((s, l) => s + l.size, 0) || 1;
  const top = rawLangs.slice(0, 5).map((l) => ({ ...l }));
  const restSize = rawLangs.slice(5).reduce((s, l) => s + l.size, 0);
  if (restSize > 0) {
    top.push({ name: 'Other', color: palette.secondaryText, size: restSize });
  }

  // Largest Remainder allocation across exactly 100 squares (1% each)
  const exact = top.map((l) => (l.size / totalSize) * 100);
  const counts = exact.map((v) => Math.floor(v));
  let remainder = 100 - counts.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, idx) => ({ idx, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < order.length && remainder > 0; i++) {
    counts[order[i].idx]++;
    remainder--;
  }

  const langPalette = mode === 'dark'
    ? ['#FF5A5E', '#E1141A', '#F59E0B', '#38BDF8', '#A78BFA', '#A98F8B']
    : ['#9A0B10', '#E1141A', '#D97706', '#2563EB', '#7C3AED', '#7A5E5A'];

  const langs = top
    .map((l, idx) => ({
      name: l.name,
      pct: ((l.size / totalSize) * 100).toFixed(1),
      squares: counts[idx],
      color: l.name === 'Other' ? palette.secondaryText : langPalette[idx % langPalette.length]
    }))
    .filter((l) => l.squares > 0);

  const textPool = [
    'LANGUAGES',
    isSample ? 'Sample data' : 'by byte share',
    ...langs.flatMap((l) => [l.name, `${l.pct}%`])
  ].join(' ');

  const fontCss = await embedFontsCss({ regularText: textPool, boldText: textPool });
  const popCss = buildPopWavesCss({ waves: 24, duration: 12, buildEndPct: 24, holdEndPct: 88, clearEndPct: 94 });

  // Build flat 100-square sequence
  const cells = [];
  for (const l of langs) {
    for (let k = 0; k < l.squares; k++) {
      cells.push(l.color);
    }
  }
  while (cells.length < 100) cells.push(palette.squares[0]);

  const gX0 = 32;
  const gY0 = 78;
  const step = 22.5;
  const sq = 18.5;
  const gridRects = [];

  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const wave = Math.min(23, Math.floor((i / 100) * 24));
    gridRects.push(
      `<rect class="pw${wave}" x="${(gX0 + c * step).toFixed(1)}" y="${(gY0 + r * step).toFixed(1)}" width="${sq}" height="${sq}" rx="3.2" fill="${cells[i]}"/>`
    );
  }

  const legendRows = langs
    .map((l, idx) => {
      const y = 92 + idx * 36;
      const filledBars = Math.max(1, Math.round((l.squares / 100) * 5));
      const miniBars = Array.from({ length: 5 }, (_, b) => {
        const fill = b < filledBars ? l.color : palette.squares[0];
        return `<rect x="${532 + b * 13}" y="${y - 9}" width="10" height="10" rx="2" fill="${fill}"/>`;
      }).join('');

      return `
      <g class="pw${Math.min(23, 6 + idx * 3)}">
        <rect x="284" y="${y - 12}" width="14" height="14" rx="3" fill="${l.color}"/>
        <text x="308" y="${y}" class="t-mono t-pri" font-size="13.5" font-weight="700">${escXml(l.name)}</text>
        <text x="518" y="${y}" text-anchor="end" class="t-mono t-sec" font-size="13">${escXml(l.pct)}%</text>
        ${miniBars}
      </g>`;
    })
    .join('\n');

  const headerRight = isSample
    ? renderSampleBadge({ x: W - 128, y: 20, palette })
    : `<text x="598" y="37" text-anchor="end" class="t-mono t-sec" font-size="12.5">by byte share</text>`;

  const body = `
    <g>
      <rect x="30" y="25" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
      <text x="52" y="36" class="t-mono t-pri" font-size="14" font-weight="700">LANGUAGES</text>
      ${headerRight}
      <line x1="30" y1="54" x2="600" y2="54" stroke="${palette.border}" stroke-width="1"/>
    </g>
    ${gridRects.join('\n    ')}
    ${legendRows}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'Languages Breakdown',
    palette,
    fontCss,
    extraCss: popCss,
    body
  });
}

function computeStreaks(weeks) {
  const days = [];
  for (let w = 0; w < weeks.length; w++) {
    const col = weeks[w]?.contributionDays ?? [];
    for (let d = 0; d < col.length; d++) {
      days.push({ ...col[d], w, d });
    }
  }

  let longest = { count: 0, start: null, end: null, indices: [] };
  let curRun = { count: 0, start: null, end: null, indices: [] };

  for (let i = 0; i < days.length; i++) {
    if ((days[i].contributionCount ?? 0) > 0) {
      if (curRun.count === 0) curRun.start = days[i].date;
      curRun.end = days[i].date;
      curRun.count++;
      curRun.indices.push(i);
      if (curRun.count > longest.count) {
        longest = {
          count: curRun.count,
          start: curRun.start,
          end: curRun.end,
          indices: [...curRun.indices]
        };
      }
    } else {
      curRun = { count: 0, start: null, end: null, indices: [] };
    }
  }

  // Current streak: check from latest day backwards (allow today to be 0 if yesterday was active)
  let current = { count: 0, start: null, end: null };
  let idx = days.length - 1;
  if (idx >= 0 && (days[idx].contributionCount ?? 0) === 0) {
    idx--;
  }
  if (idx >= 0 && (days[idx].contributionCount ?? 0) > 0) {
    current.end = days[idx].date;
    while (idx >= 0 && (days[idx].contributionCount ?? 0) > 0) {
      current.start = days[idx].date;
      current.count++;
      idx--;
    }
  }

  return { days, longest, current };
}

const LEVEL_MAP = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4
};

export async function renderStreakCard({ data, palette, mode }) {
  const W = 1280;
  const H = 312;
  const isSample = Boolean(data.isSample);
  const weeks = data.calendar?.weeks ?? [];
  const totalContribs = data.calendar?.totalContributions ?? 0;
  const { days, longest, current } = computeStreaks(weeks);

  const longestMap = new Map();
  longest.indices.forEach((dayIdx, seqPos) => {
    longestMap.set(dayIdx, seqPos);
  });

  const firstDate = days[0]?.date;
  const lastDate = days[days.length - 1]?.date;
  const totalSpan = firstDate && lastDate ? `${formatDateShort(firstDate)} – ${formatDateShort(lastDate)}` : 'Past 52 weeks';
  const curSpan = current.count > 0 ? `${formatDateShort(current.start)} – ${formatDateShort(current.end)}` : 'No active streak';
  const longSpan = longest.count > 0 ? `${formatDateShort(longest.start)} – ${formatDateShort(longest.end)}` : 'No streak yet';

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabels = [];
  let prevMonth = -1;
  for (let w = 0; w < weeks.length; w++) {
    const firstDay = weeks[w]?.contributionDays?.[0]?.date;
    if (!firstDay) continue;
    const m = new Date(firstDay + 'T00:00:00Z').getUTCMonth();
    if (m !== prevMonth) {
      monthLabels.push({ w, label: months[m] });
      prevMonth = m;
    }
  }

  const textPool = [
    'CONTRIBUTION STREAK',
    isSample ? 'Sample data' : '52-week graph',
    'Total Contributions',
    'Current Streak',
    'Longest Streak',
    formatNum(totalContribs),
    `${current.count} days`,
    `${longest.count} days`,
    totalSpan,
    curSpan,
    longSpan,
    'Less',
    'More',
    ...months
  ].join(' ');

  const fontCss = await embedFontsCss({ regularText: textPool, boldText: textPool });
  const popCss = buildPopWavesCss({ waves: 24, duration: 12, buildEndPct: 16, holdEndPct: 88, clearEndPct: 94 });

  // Streak highlight keyframes (18..42% one day at a time)
  const streakBuckets = Math.min(24, Math.max(1, longest.count));
  const streakColor = mode === 'dark' ? '#FF5A5E' : '#E1141A';
  const streakGlow = mode === 'dark' ? '#FFFFFF' : '#9A0B10';
  const streakCssParts = [];

  for (let b = 0; b < streakBuckets; b++) {
    const tOn = +(18 + (b / streakBuckets) * 24).toFixed(2);
    const tPeak = +(tOn + 2.2).toFixed(2);
    const tSettle = +(tOn + 4.4).toFixed(2);
    streakCssParts.push(
      `@keyframes st${b}{` +
        `0%,2%{opacity:0;transform:scale(0.3)}` +
        `6%,${tOn}%{opacity:1;fill:${palette.squares[2]};transform:scale(1)}` +
        `${tPeak}%{opacity:1;fill:${streakGlow};transform:scale(1.22)}` +
        `${tSettle}%,88%{opacity:1;fill:${streakColor};transform:scale(1.06)}` +
        `93%,100%{opacity:0;transform:scale(0.3)}` +
      `}` +
      `.st${b}{transform-box:fill-box;transform-origin:center;animation:st${b} 12s cubic-bezier(.22,1,.36,1) infinite}`
    );
  }

  const gX0 = 36;
  const gY0 = 96;
  const step = 15.5;
  const sq = 12.2;

  const calRects = days
    .map((day, idx) => {
      const x = gX0 + day.w * step;
      const y = gY0 + day.d * step;
      const lvl = LEVEL_MAP[day.contributionLevel] ?? 0;
      const streakSeq = longestMap.get(idx);

      if (streakSeq !== undefined) {
        const b = Math.min(streakBuckets - 1, Math.floor((streakSeq / Math.max(1, longest.count)) * streakBuckets));
        return `<rect class="st${b}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${sq}" height="${sq}" rx="2.4" fill="${streakColor}" stroke="${streakGlow}" stroke-width="1"/>`;
      }

      const wave = Math.min(23, Math.floor((day.w / Math.max(1, weeks.length)) * 24));
      return `<rect class="pw${wave}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${sq}" height="${sq}" rx="2.4" fill="${palette.squares[lvl]}"/>`;
    })
    .join('\n    ');

  const monthSvg = monthLabels
    .map((m) => `<text x="${(gX0 + m.w * step).toFixed(1)}" y="86" class="t-mono t-sec" font-size="11">${escXml(m.label)}</text>`)
    .join('');

  const legendSquares = palette.squares
    .map((c, i) => `<rect x="${86 + i * 16}" y="232" width="12" height="12" rx="2.2" fill="${c}"/>`)
    .join('');

  const panelX = 890;
  const panelW = 354;
  const cards = [
    { title: 'Total Contributions', val: formatNum(totalContribs), sub: totalSpan, highlight: false, wave: 8 },
    { title: 'Current Streak', val: `${current.count} days`, sub: curSpan, highlight: false, wave: 12 },
    { title: 'Longest Streak', val: `${longest.count} days`, sub: longSpan, highlight: true, wave: 16 }
  ]
    .map((c, i) => {
      const cy = 76 + i * 68;
      const stroke = c.highlight ? palette.squares[3] : palette.border;
      const bg = mode === 'dark' ? '#1B0D0F' : '#F6EAE2';
      return `
      <g class="pw${c.wave}">
        <rect x="${panelX}" y="${cy}" width="${panelW}" height="58" rx="9" fill="${bg}" stroke="${stroke}" stroke-width="${c.highlight ? '1.6' : '1'}"/>
        <rect x="${panelX + 14}" y="${cy + 14}" width="8" height="8" rx="2" fill="${c.highlight ? streakColor : palette.squares[2]}"/>
        <text x="${panelX + 30}" y="${cy + 22}" class="t-mono t-sec" font-size="12">${escXml(c.title)}</text>
        <text x="${panelX + 30}" y="${cy + 44}" class="t-mono t-pri" font-size="17" font-weight="700">${escXml(c.val)}</text>
        <text x="${panelX + panelW - 14}" y="${cy + 42}" text-anchor="end" class="t-mono t-sec" font-size="11.5">${escXml(c.sub)}</text>
      </g>`;
    })
    .join('\n');

  const headerRight = isSample
    ? renderSampleBadge({ x: W - 132, y: 20, palette })
    : `<text x="1244" y="37" text-anchor="end" class="t-mono t-sec" font-size="12.5">52-week graph</text>`;

  const body = `
    <g>
      <rect x="36" y="26" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
      <text x="58" y="37" class="t-mono t-pri" font-size="14" font-weight="700">CONTRIBUTION STREAK</text>
      ${headerRight}
      <line x1="36" y1="54" x2="1244" y2="54" stroke="${palette.border}" stroke-width="1"/>
    </g>
    ${monthSvg}
    ${calRects}
    <text x="36" y="242" class="t-mono t-sec" font-size="11.5">Less</text>
    ${legendSquares}
    <text x="174" y="242" class="t-mono t-sec" font-size="11.5">More</text>
    <rect x="242" y="232" width="12" height="12" rx="2.2" fill="${streakColor}" stroke="${streakGlow}" stroke-width="1"/>
    <text x="262" y="242" class="t-mono t-sec" font-size="11.5">Longest streak</text>
    ${cards}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'Contribution Streak',
    palette,
    fontCss,
    extraCss: popCss + '\n' + streakCssParts.join(''),
    body
  });
}

export async function renderProjectsHeadingCard({ config, palette }) {
  const W = 1280;
  const H = 68;
  const textPool = `PROJECTS ${config.projects.length} featured repositories`;
  const fontCss = await embedFontsCss({ regularText: textPool, boldText: textPool });
  const popCss = buildPopWavesCss({ waves: 12, duration: 12 });

  const squares = Array.from({ length: 12 }, (_, i) => {
    const c = palette.squares[i % 5];
    return `<rect class="pw${i}" x="${1076 + i * 14}" y="28" width="10" height="10" rx="2" fill="${c}"/>`;
  }).join('');

  const body = `
    <rect x="36" y="28" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
    <text x="58" y="39" class="t-mono t-pri" font-size="14" font-weight="700">PROJECTS</text>
    <text x="148" y="39" class="t-mono t-sec" font-size="13">${config.projects.length} featured repositories</text>
    ${squares}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'Projects Section Header',
    palette,
    fontCss,
    extraCss: popCss,
    body
  });
}

export async function renderProjectCard({ project, index, palette, mode }) {
  const W = 630;
  const H = 212;
  const descLines = wrapText(project.description, 66, 2);
  const tags = (project.tags ?? []).slice(0, 3);
  const textPool = [project.name, descLines.join(' '), project.language, ...tags, '↗'].join(' ');

  const fontCss = await embedFontsCss({ regularText: textPool, boldText: textPool });
  const popCss = buildPopWavesCss({ waves: 10, duration: 12 });

  const baseWave = index * 2;
  const cornerSquares = Array.from({ length: 4 }, (_, i) => {
    const shade = palette.squares[Math.min(4, 1 + i)];
    return `<rect class="pw${Math.min(9, baseWave + i)}" x="${548 + i * 13}" y="28" width="9" height="9" rx="2" fill="${shade}"/>`;
  }).join('');

  const descSvg = descLines
    .map((line, i) => `<text x="32" y="${96 + i * 24}" class="t-mono t-sec pw${Math.min(9, baseWave + 2)}" font-size="13.5">${escXml(line)}</text>`)
    .join('\n');

  // Right-aligned tag pills
  let tagX = 598;
  const tagSvgs = [];
  for (let i = tags.length - 1; i >= 0; i--) {
    const label = tags[i];
    const pillW = Math.max(46, label.length * 8.2 + 20);
    tagX -= pillW;
    tagSvgs.push(`
      <g class="pw${Math.min(9, baseWave + 4 + i)}">
        <rect x="${tagX}" y="156" width="${pillW}" height="24" rx="5" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
        <text x="${tagX + pillW / 2}" y="172" text-anchor="middle" class="t-mono t-sec" font-size="11.5">${escXml(label)}</text>
      </g>`);
    tagX -= 8;
  }

  const langColor = project.languageColor || palette.squares[3];
  const body = `
    <g class="pw${Math.min(9, baseWave)}">
      <rect x="32" y="26" width="16" height="16" rx="3.5" fill="${palette.squares[0]}" stroke="${palette.squares[3]}" stroke-width="1.4"/>
      <rect x="37" y="31" width="6" height="6" rx="1.2" fill="${palette.squares[3]}"/>
      <text x="58" y="39.5" class="t-mono t-pri" font-size="16" font-weight="700">${escXml(project.name)}</text>
    </g>
    ${cornerSquares}
    <line x1="32" y1="60" x2="598" y2="60" stroke="${palette.border}" stroke-width="1"/>
    ${descSvg}
    <g class="pw${Math.min(9, baseWave + 3)}">
      <circle cx="38" cy="168" r="5.5" fill="${langColor}" stroke="${mode === 'dark' ? palette.border : '#00000018'}" stroke-width="1"/>
      <text x="52" y="172.5" class="t-mono t-pri" font-size="13" font-weight="700">${escXml(project.language)}</text>
    </g>
    ${tagSvgs.join('\n')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${project.name} - ${project.description}`,
    palette,
    fontCss,
    extraCss: popCss,
    body
  });
}

export async function renderLinkCard({ link, index, palette }) {
  const W = 296;
  const H = 86;
  const textPool = `${link.name} ${link.handle}`;
  const fontCss = await embedFontsCss({ regularText: textPool, boldText: textPool });
  const popCss = buildPopWavesCss({ waves: 8, duration: 12 });

  const iconSvg = renderIconSvg({
    slug: link.icon || link.name,
    x: 28,
    y: 29,
    size: 28,
    color: palette.text
  });

  const w = Math.min(7, index * 2);
  const trail = [0, 1, 2]
    .map((k) => `<rect class="pw${Math.min(7, w + k)}" x="${244 + k * 12}" y="38" width="8" height="8" rx="2" fill="${palette.squares[k + 1]}"/>`)
    .join('');

  const body = `
    <g class="pw${w}">
      <rect x="18" y="19" width="48" height="48" rx="10" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1.2"/>
      ${iconSvg}
    </g>
    <g class="pw${Math.min(7, w + 1)}">
      <text x="80" y="38" class="t-mono t-pri" font-size="15" font-weight="700">${escXml(link.name)}</text>
      <text x="80" y="58" class="t-mono t-sec" font-size="12">${escXml(link.handle)}</text>
    </g>
    ${trail}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${link.name} (${link.handle})`,
    palette,
    fontCss,
    extraCss: popCss,
    body
  });
}

export async function renderFooterCard({ palette, mode }) {
  const W = 1280;
  const H = 108;
  const cmd = '$ git push origin main';
  const done = 'Everything up-to-date';
  const textPool = `${cmd} ${done}`;

  const fontCss = await embedFontsCss({ regularText: textPool, boldText: textPool });
  const popCss = buildPopWavesCss({ waves: 24, duration: 12, buildEndPct: 22, holdEndPct: 88, clearEndPct: 94 });

  const bars = Array.from({ length: 30 }, (_, i) => {
    const shade = palette.squares[Math.min(4, 1 + Math.floor((i / 30) * 4))];
    const wave = Math.min(23, Math.floor((i / 30) * 20));
    return `<rect class="pw${wave}" x="${36 + i * 16}" y="66" width="12" height="12" rx="2.4" fill="${shade}"/>`;
  }).join('');

  const okColor = mode === 'dark' ? '#34D399' : '#15803D';

  const body = `
    <g class="pw0">
      <rect x="36" y="29" width="10" height="10" rx="2" fill="${palette.squares[3]}"/>
      <text x="56" y="39" class="t-mono t-pri" font-size="14.5" font-weight="700">${escXml(cmd)}</text>
    </g>
    ${bars}
    <g class="pw22">
      <rect x="1028" y="29" width="12" height="12" rx="2.5" fill="${okColor}"/>
      <text x="1048" y="39.5" class="t-mono t-pri" font-size="14" font-weight="700">${escXml(done)}</text>
    </g>
    <text x="1244" y="76" text-anchor="end" class="t-mono t-sec pw23" font-size="12">branch main · synced</text>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'Footer - git push origin main',
    palette,
    fontCss,
    extraCss: popCss,
    body
  });
}
