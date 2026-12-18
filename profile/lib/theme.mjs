import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const FONT_400_PATH = path.join(
  rootDir,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'
);
const FONT_700_PATH = path.join(
  rootDir,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2'
);

let font400Cache = null;
let font700Cache = null;

async function loadFonts() {
  if (!font400Cache) font400Cache = await fs.readFile(FONT_400_PATH);
  if (!font700Cache) font700Cache = await fs.readFile(FONT_700_PATH);
  return { font400: font400Cache, font700: font700Cache };
}

export function escXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function shortHash(text) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i << 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex = ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'));
  return hex.slice(0, 7);
}

export function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function uniqueChars(strings) {
  const set = new Set([' ']);
  for (const s of strings) {
    for (const ch of String(s ?? '')) {
      set.add(ch);
    }
  }
  return [...set].join('');
}

export async function embedFontsCss({ regularText = '', boldText = '' }) {
  const { font400, font700 } = await loadFonts();
  const regChars = uniqueChars([regularText, '0123456789']);
  const boldChars = uniqueChars([boldText || regularText]);

  const [sub400, sub700] = await Promise.all([
    subsetFont(font400, regChars, { targetFormat: 'woff2' }),
    subsetFont(font700, boldChars, { targetFormat: 'woff2' })
  ]);

  return `
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 400;
  src: url(data:font/woff2;base64,${sub400.toString('base64')}) format('woff2');
}
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 700;
  src: url(data:font/woff2;base64,${sub700.toString('base64')}) format('woff2');
}
`.trim();
}

/**
 * Generates N wave classes (.w0 .. .w{N-1}) for a 12s build -> hold -> clear loop.
 * Base elements remain at opacity: 1 (resting finished state).
 */
export function buildPopWavesCss({
  waves = 24,
  duration = 12,
  buildEndPct = 24,
  holdEndPct = 88,
  clearEndPct = 94,
  scaleFrom = 0.25,
  overshoot = 1.12
} = {}) {
  const rules = [];
  const keyframes = [];

  for (let i = 0; i < waves; i++) {
    const start = +(i * (buildEndPct / waves)).toFixed(2);
    const pop = +Math.min(buildEndPct + 2, start + 2.4).toFixed(2);
    const settle = +Math.min(buildEndPct + 5, start + 4.8).toFixed(2);
    const clearStart = +(holdEndPct + (i / waves) * 2.5).toFixed(2);
    const clearDone = +Math.min(98, clearStart + (clearEndPct - holdEndPct)).toFixed(2);

    keyframes.push(`@keyframes pw${i}{0%${start > 0 ? `,${start}%` : ''}{opacity:0;transform:scale(${scaleFrom})}${pop}%{opacity:1;transform:scale(${overshoot})}${settle}%,${clearStart}%{opacity:1;transform:scale(1)}${clearDone}%,100%{opacity:0;transform:scale(${scaleFrom})}}`);
    rules.push(`.pw${i}{transform-box:fill-box;transform-origin:center;animation:pw${i} ${duration}s cubic-bezier(.22,1,.36,1) infinite}`);
  }

  return `${keyframes.join('')}\n${rules.join('')}`;
}

export function buildDropWavesCss({
  waves = 18,
  duration = 12,
  buildEndPct = 26,
  holdEndPct = 88,
  clearEndPct = 94,
  dropY = -24
} = {}) {
  const rules = [];
  const keyframes = [];

  for (let i = 0; i < waves; i++) {
    const start = +(i * (buildEndPct / waves)).toFixed(2);
    const land = +Math.min(buildEndPct + 4, start + 4.2).toFixed(2);
    const clearStart = +(holdEndPct + (i / waves) * 2).toFixed(2);
    const clearDone = +Math.min(98, clearStart + (clearEndPct - holdEndPct)).toFixed(2);

    keyframes.push(`@keyframes dw${i}{0%${start > 0 ? `,${start}%` : ''}{opacity:0;transform:translateY(${dropY}px)}${land}%,${clearStart}%{opacity:1;transform:translateY(0)}${clearDone}%,100%{opacity:0;transform:translateY(6px)}}`);
    rules.push(`.dw${i}{animation:dw${i} ${duration}s cubic-bezier(.22,1,.36,1) infinite}`);
  }

  return `${keyframes.join('')}\n${rules.join('')}`;
}

export function buildFlipWavesCss({
  waves = 16,
  duration = 12,
  buildEndPct = 28,
  holdEndPct = 88,
  clearEndPct = 94
} = {}) {
  const rules = [];
  const keyframes = [];

  for (let i = 0; i < waves; i++) {
    const start = +(i * (buildEndPct / waves)).toFixed(2);
    const mid = +Math.min(buildEndPct + 3, start + 2.6).toFixed(2);
    const settle = +Math.min(buildEndPct + 6, start + 5.2).toFixed(2);
    const clearStart = +(holdEndPct + (i / waves) * 2.2).toFixed(2);
    const clearDone = +Math.min(98, clearStart + (clearEndPct - holdEndPct)).toFixed(2);

    keyframes.push(`@keyframes fw${i}{0%${start > 0 ? `,${start}%` : ''}{opacity:0;transform:scaleX(0.08) scaleY(0.86)}${mid}%{opacity:1;transform:scaleX(1.06) scaleY(1.02)}${settle}%,${clearStart}%{opacity:1;transform:scaleX(1) scaleY(1)}${clearDone}%,100%{opacity:0;transform:scaleX(0.08) scaleY(0.86)}}`);
    rules.push(`.fw${i}{transform-box:fill-box;transform-origin:center;animation:fw${i} ${duration}s cubic-bezier(.22,1,.36,1) infinite}`);
  }

  return `${keyframes.join('')}\n${rules.join('')}`;
}

export const REDUCED_MOTION_CSS = `
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
  }
}
`.trim();

export function wrapSvg({ width, height, title, palette, fontCss, extraCss = '', body }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escXml(title)}">
  <title>${escXml(title)}</title>
  <style>
    ${fontCss}
    .card-bg { fill: ${palette.card}; stroke: ${palette.border}; stroke-width: 1.5; }
    .t-mono { font-family: 'JetBrains Mono', monospace; }
    .t-pri { fill: ${palette.text}; }
    .t-sec { fill: ${palette.secondaryText}; }
    ${extraCss}
    ${REDUCED_MOTION_CSS}
  </style>
  <rect class="card-bg" x="1" y="1" width="${width - 2}" height="${height - 2}" rx="14"/>
  ${body}
</svg>
`;
}

export function renderSampleBadge({ x, y, palette }) {
  return `
  <g transform="translate(${x}, ${y})">
    <rect x="0" y="0" width="96" height="22" rx="5" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
    <rect x="7" y="7" width="8" height="8" rx="2" fill="${palette.squares[3]}"/>
    <text x="20" y="14.5" class="t-mono t-sec" font-size="10.5" font-weight="700">Sample data</text>
  </g>`;
}

export function getPalette(config, mode) {
  return mode === 'dark' ? config.colours.dark : config.colours.light;
}
