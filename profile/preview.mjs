import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const cardsDir = path.join(__dirname, 'cards');
const configPath = path.join(__dirname, 'config.json');

function validateSvgTagBalance(xml) {
  const cleaned = xml
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<title[\s\S]*?<\/title>/g, '');

  const stack = [];
  const tagRe = /<\/?([a-zA-Z0-9:_-]+)(?:\s+(?:"[^"]*"|'[^']*'|[^>"'])*)?>/g;
  let m;
  while ((m = tagRe.exec(cleaned)) !== null) {
    const full = m[0];
    const tag = m[1];
    const selfClosing = full.endsWith('/>');
    if (full.startsWith('</')) {
      const top = stack.pop();
      if (top !== tag) {
        return `Mismatched closing tag </${tag}> (expected </${top ?? 'none'}>)`;
      }
    } else if (!selfClosing) {
      stack.push(tag);
    }
  }
  if (stack.length > 0) {
    return `Unclosed tags: ${stack.join(', ')}`;
  }
  return null;
}

export async function validateAllSvgs() {
  const files = (await fs.readdir(cardsDir)).filter((f) => f.endsWith('.svg')).sort();
  if (files.length === 0) {
    throw new Error('No SVG files found in profile/cards/');
  }

  const results = [];
  for (const file of files) {
    const fullPath = path.join(cardsDir, file);
    const content = await fs.readFile(fullPath, 'utf8');
    const errors = [];

    if (!content.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) {
      errors.push('Missing XML declaration');
    }
    if (!content.includes('<svg xmlns="http://www.w3.org/2000/svg"')) {
      errors.push('Missing root <svg> xmlns');
    }
    if (/<script[\s>]/i.test(content)) {
      errors.push('Contains forbidden <script> tag');
    }
    if (/:hover/i.test(content)) {
      errors.push('Contains forbidden :hover rule');
    }
    if (/https?:\/\/(?![^)]*w3\.org)/i.test(content)) {
      errors.push('Contains external http(s) URL inside SVG');
    }
    if (!content.includes('data:font/woff2;base64,')) {
      errors.push('Missing embedded base64 JetBrains Mono font');
    }
    if (!content.includes('prefers-reduced-motion: reduce')) {
      errors.push('Missing prefers-reduced-motion support');
    }
    const balanceErr = validateSvgTagBalance(content);
    if (balanceErr) {
      errors.push(balanceErr);
    }

    results.push({
      file,
      bytes: Buffer.byteLength(content, 'utf8'),
      ok: errors.length === 0,
      errors
    });
  }
  return results;
}

function buildPreviewHtml(config) {
  const projects = config.projects.slice(0, 4);
  const links = config.links.slice(0, 4);

  const stackHtml = (mode) => `
    <div class="readme-frame ${mode}">
      <div class="row">
        <img src="/cards/header-${mode}.svg" alt="${config.shortName}" style="width:100%" />
      </div>
      <div class="row">
        <img src="/cards/about-${mode}.svg" alt="About" style="width:100%" />
      </div>
      <div class="row">
        <img src="/cards/stack-${mode}.svg" alt="Stack" style="width:100%" />
      </div>
      <div class="row pair">
        <img src="/cards/stats-${mode}.svg" alt="Stats" style="width:49%" />
        <img src="/cards/languages-${mode}.svg" alt="Languages" style="width:49%" />
      </div>
      <div class="row">
        <img src="/cards/streak-${mode}.svg" alt="Streak" style="width:100%" />
      </div>
      <div class="row">
        <img src="/cards/projects-heading-${mode}.svg" alt="Projects" style="width:100%" />
      </div>
      <div class="row pair">
        <a href="${projects[0]?.url ?? '#'}" target="_blank" rel="noreferrer" style="width:49%"><img src="/cards/project-1-${mode}.svg" alt="${projects[0]?.name ?? ''}" style="width:100%" /></a>
        <a href="${projects[1]?.url ?? '#'}" target="_blank" rel="noreferrer" style="width:49%"><img src="/cards/project-2-${mode}.svg" alt="${projects[1]?.name ?? ''}" style="width:100%" /></a>
      </div>
      <div class="row pair">
        <a href="${projects[2]?.url ?? '#'}" target="_blank" rel="noreferrer" style="width:49%"><img src="/cards/project-3-${mode}.svg" alt="${projects[2]?.name ?? ''}" style="width:100%" /></a>
        <a href="${projects[3]?.url ?? '#'}" target="_blank" rel="noreferrer" style="width:49%"><img src="/cards/project-4-${mode}.svg" alt="${projects[3]?.name ?? ''}" style="width:100%" /></a>
      </div>
      <div class="row links">
        ${links
          .map(
            (l, i) =>
              `<a href="${l.url}" target="_blank" rel="noreferrer" style="width:23.5%"><img src="/cards/link-${i + 1}-${mode}.svg" alt="${l.name}" style="width:100%" /></a>`
          )
          .join('')}
      </div>
      <div class="row">
        <img src="/cards/footer-${mode}.svg" alt="Footer" style="width:100%" />
      </div>
    </div>
  `;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>@${config.username} · GitHub Profile Cards Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #f6f8fa;
      color: #1f2328;
      transition: background 0.2s, color 0.2s;
    }
    body.dark-page {
      background: #0d1117;
      color: #e6edf3;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 24px;
      background: rgba(255,255,255,0.9);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid #d0d7de;
    }
    body.dark-page header {
      background: rgba(13,17,23,0.9);
      border-color: #30363d;
    }
    .controls { display: flex; gap: 8px; }
    button {
      padding: 7px 14px;
      border-radius: 8px;
      border: 1px solid #d0d7de;
      background: #fff;
      color: #1f2328;
      font-weight: 600;
      cursor: pointer;
    }
    body.dark-page button {
      background: #21262d;
      color: #e6edf3;
      border-color: #30363d;
    }
    button.active,
    body.dark-page button.active {
      background: #E1141A;
      color: #fff;
      border-color: #E1141A;
    }
    main {
      display: flex;
      justify-content: center;
      gap: 28px;
      padding: 28px 16px 64px;
      flex-wrap: wrap;
    }
    .pane {
      width: 100%;
      max-width: 896px;
    }
    .pane-label {
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 10px;
      opacity: 0.7;
    }
    .readme-frame {
      width: 100%;
      padding: 24px;
      border-radius: 12px;
      border: 1px solid #d0d7de;
      background: #ffffff;
    }
    .readme-frame.dark {
      background: #0d1117;
      border-color: #30363d;
    }
    .row { margin-bottom: 10px; text-align: center; }
    .row:last-child { margin-bottom: 0; }
    .pair {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .links {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    img { display: block; height: auto; }
    a { display: inline-block; text-decoration: none; }
    .hidden { display: none; }
    main.both .pane { max-width: 760px; }
  </style>
</head>
<body>
  <header>
    <div><strong>@${config.username}</strong> · GitHub Profile README Preview (896px width)</div>
    <div class="controls">
      <button id="btn-light" class="active" onclick="setMode('light')">Light</button>
      <button id="btn-dark" onclick="setMode('dark')">Dark</button>
      <button id="btn-both" onclick="setMode('both')">Side by Side</button>
    </div>
  </header>
  <main id="main">
    <section id="pane-light" class="pane">
      <div class="pane-label">Light Mode (prefers-color-scheme: light)</div>
      ${stackHtml('light')}
    </section>
    <section id="pane-dark" class="pane hidden">
      <div class="pane-label">Dark Mode (prefers-color-scheme: dark)</div>
      ${stackHtml('dark')}
    </section>
  </main>
  <script>
    function setMode(mode) {
      const light = document.getElementById('pane-light');
      const dark = document.getElementById('pane-dark');
      const main = document.getElementById('main');
      document.querySelectorAll('.controls button').forEach(b => b.classList.remove('active'));
      document.getElementById('btn-' + mode).classList.add('active');

      if (mode === 'light') {
        light.classList.remove('hidden');
        dark.classList.add('hidden');
        main.classList.remove('both');
        document.body.classList.remove('dark-page');
      } else if (mode === 'dark') {
        light.classList.add('hidden');
        dark.classList.remove('hidden');
        main.classList.remove('both');
        document.body.classList.add('dark-page');
      } else {
        light.classList.remove('hidden');
        dark.classList.remove('hidden');
        main.classList.add('both');
        document.body.classList.remove('dark-page');
      }
    }
  </script>
</body>
</html>`;
}

async function main() {
  const results = await validateAllSvgs();
  const failed = results.filter((r) => !r.ok);
  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.file} (${(r.bytes / 1024).toFixed(1)} KB)${r.errors.length ? ' -> ' + r.errors.join('; ') : ''}`);
  }
  if (failed.length > 0) {
    process.exit(1);
  }

  if (process.argv.includes('--check')) {
    console.log(`All ${results.length} SVG cards validated successfully.`);
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  const port = Number(process.env.PORT || 4173);

  const server = http.createServer(async (req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    if (reqPath === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(buildPreviewHtml(config));
      return;
    }

    if (reqPath.startsWith('/cards/') && reqPath.endsWith('.svg')) {
      const fileName = path.basename(reqPath);
      const filePath = path.join(cardsDir, fileName);
      try {
        const svg = await fs.readFile(filePath);
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'no-store'
        });
        res.end(svg);
      } catch {
        res.writeHead(404);
        res.end('Not found');
      }
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Preview server running at http://127.0.0.1:${port}`);
    console.log(`Root: ${rootDir}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
