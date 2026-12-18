import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractPortraitGrid } from './lib/portrait.mjs';
import { buildSampleGithubData } from './lib/sample-data.mjs';
import { getPalette } from './lib/theme.mjs';
import {
  renderAboutCard,
  renderFooterCard,
  renderHeaderCard,
  renderLanguagesCard,
  renderLinkCard,
  renderProjectCard,
  renderProjectsHeadingCard,
  renderStackCard,
  renderStatsCard,
  renderStreakCard
} from './lib/cards.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const githubDataPath = path.join(__dirname, 'data', 'github.json');
const cardsDir = path.join(__dirname, 'cards');
const readmePath = path.join(rootDir, 'README.md');

async function loadGithubData(username) {
  try {
    const raw = await fs.readFile(githubDataPath, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...parsed, isSample: false };
  } catch {
    return buildSampleGithubData(username);
  }
}

function pictureTag({ baseName, alt, width }) {
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${baseName}-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${baseName}-light.svg" />
  <img alt="${alt}" src="profile/cards/${baseName}-light.svg" width="${width}" />
</picture>`;
}

function linkedPicture({ baseName, alt, width, href }) {
  return `<a href="${href}">
${pictureTag({ baseName, alt, width })}
</a>`;
}

function buildReadme(config) {
  const projects = config.projects.slice(0, 4);
  const links = config.links.slice(0, 4);

  return `<p align="center">
${pictureTag({
  baseName: 'header',
  alt: `${config.shortName} - ${config.role}`,
  width: '100%'
})}
</p>

<p align="center">
${pictureTag({
  baseName: 'about',
  alt: 'About me as a git commit log',
  width: '100%'
})}
</p>

<p align="center">
${pictureTag({
  baseName: 'stack',
  alt: 'Tech stack tiles',
  width: '100%'
})}
</p>

<p align="center">
${pictureTag({
  baseName: 'stats',
  alt: 'GitHub activity stats',
  width: '49%'
})}
${pictureTag({
  baseName: 'languages',
  alt: 'Top languages 10x10 breakdown',
  width: '49%'
})}
</p>

<p align="center">
${pictureTag({
  baseName: 'streak',
  alt: 'Contribution calendar and streak stats',
  width: '100%'
})}
</p>

<p align="center">
${pictureTag({
  baseName: 'projects-heading',
  alt: 'Projects section header',
  width: '100%'
})}
</p>

<p align="center">
${linkedPicture({
  baseName: 'project-1',
  alt: `${projects[0]?.name ?? 'Project 1'} repository card`,
  width: '49%',
  href: projects[0]?.url ?? '#'
})}
${linkedPicture({
  baseName: 'project-2',
  alt: `${projects[1]?.name ?? 'Project 2'} repository card`,
  width: '49%',
  href: projects[1]?.url ?? '#'
})}
</p>

<p align="center">
${linkedPicture({
  baseName: 'project-3',
  alt: `${projects[2]?.name ?? 'Project 3'} repository card`,
  width: '49%',
  href: projects[2]?.url ?? '#'
})}
${linkedPicture({
  baseName: 'project-4',
  alt: `${projects[3]?.name ?? 'Project 4'} repository card`,
  width: '49%',
  href: projects[3]?.url ?? '#'
})}
</p>

<p align="center">
${links
  .map((link, idx) =>
    linkedPicture({
      baseName: `link-${idx + 1}`,
      alt: `${link.name} link (${link.handle})`,
      width: '23%',
      href: link.url
    })
  )
  .join('\n')}
</p>

<p align="center">
${pictureTag({
  baseName: 'footer',
  alt: 'git push origin main - Everything up-to-date',
  width: '100%'
})}
</p>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  const data = await loadGithubData(config.username);
  const photoPath = path.resolve(rootDir, config.photo);
  const portraitGrid = await extractPortraitGrid(photoPath, config.photoCrop ?? null);

  await fs.mkdir(cardsDir, { recursive: true });

  const outputs = [];
  for (const mode of ['light', 'dark']) {
    const palette = getPalette(config, mode);

    const cardSpecs = [
      ['header', () => renderHeaderCard({ config, portraitGrid, palette, mode })],
      ['about', () => renderAboutCard({ config, palette, mode })],
      ['stack', () => renderStackCard({ config, palette, mode })],
      ['stats', () => renderStatsCard({ data, palette, mode })],
      ['languages', () => renderLanguagesCard({ data, palette, mode })],
      ['streak', () => renderStreakCard({ data, palette, mode })],
      ['projects-heading', () => renderProjectsHeadingCard({ config, palette })],
      ...config.projects.slice(0, 4).map((project, idx) => [
        `project-${idx + 1}`,
        () => renderProjectCard({ project, index: idx, palette, mode })
      ]),
      ...config.links.slice(0, 4).map((link, idx) => [
        `link-${idx + 1}`,
        () => renderLinkCard({ link, index: idx, palette })
      ]),
      ['footer', () => renderFooterCard({ palette, mode })]
    ];

    for (const [name, renderFn] of cardSpecs) {
      const svg = await renderFn();
      const filePath = path.join(cardsDir, `${name}-${mode}.svg`);
      await fs.writeFile(filePath, svg, 'utf8');
      outputs.push(filePath);
    }
  }

  await fs.writeFile(readmePath, buildReadme(config), 'utf8');
  console.log(
    `Rendered ${outputs.length} SVG cards (${data.isSample ? 'sample data' : 'live GitHub data'}) and updated README.md`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
