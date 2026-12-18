import * as simpleIcons from 'simple-icons';

function toExportName(slug) {
  const clean = String(slug ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean) return '';
  return 'si' + clean.charAt(0).toUpperCase() + clean.slice(1);
}

const SLUG_ALIASES = {
  css3: 'css',
  nodejs: 'nodedotjs',
  node: 'nodedotjs',
  tailwind: 'tailwindcss',
  tailwindcss: 'tailwindcss',
  reactnative: 'react',
  ts: 'typescript',
  js: 'javascript'
};

// Simple crisp line icons on a 24x24 viewBox when simple-icons lacks a brand logo
const LINE_ICONS = {
  java: `
    <path d="M8 10h7v5a3.5 3.5 0 0 1-7 0v-5Z" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M15 11.5h2a1.8 1.8 0 0 1 0 3.5h-2" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M6 19.5h11M10 4.5c0 1.4 1.5 1.8 1.5 3M13.5 4.5c0 1.4 1.5 1.8 1.5 3" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round"/>
  `,
  linkedin: `
    <rect x="3.5" y="3.5" width="17" height="17" rx="3.5" fill="none" stroke="COLOR" stroke-width="1.8"/>
    <path d="M8 10.5v6M8 7.5v.4M11.5 16.5v-6m0 2c0-1.3 1-2 2.2-2s2.3.8 2.3 2.4v3.6" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  email: `
    <rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="COLOR" stroke-width="1.8"/>
    <path d="M4.5 7l7.5 5.5L19.5 7" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  fallback: `
    <rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="COLOR" stroke-width="1.8"/>
    <rect x="9" y="9" width="6" height="6" rx="1.5" fill="COLOR"/>
  `
};

export function renderIconSvg({ slug, x, y, size, color }) {
  const key = String(slug ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const resolvedSlug = SLUG_ALIASES[key] ?? key;
  const exportName = toExportName(resolvedSlug);
  const si = simpleIcons[exportName];

  if (si?.path) {
    const scale = size / 24;
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})"><path d="${si.path}" fill="${color}"/></g>`;
  }

  const lineSvg = LINE_ICONS[key] ?? LINE_ICONS.fallback;
  const scale = size / 24;
  return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})">${lineSvg.replaceAll('COLOR', color)}</g>`;
}
