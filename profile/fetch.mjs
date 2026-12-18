import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const outDir = path.join(__dirname, 'data');
const outPath = path.join(outDir, 'github.json');

const QUERY = `
query($login: String!, $cursor: String) {
  user(login: $login) {
    login
    followers {
      totalCount
    }
    pullRequests {
      totalCount
    }
    issues {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, after: $cursor) {
      totalCount
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function graphql(token, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'musha21-profile-cards'
    },
    body: JSON.stringify({ query: QUERY, variables })
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('GITHUB_TOKEN is not set; skipping fetch (render.mjs will use sample data if no cached data exists).');
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  const username = config.username;
  if (!username) {
    throw new Error('Missing "username" in profile/config.json');
  }

  let cursor = null;
  let userSnapshot = null;
  const allRepos = [];

  do {
    const data = await graphql(token, { login: username, cursor });
    const user = data?.user;
    if (!user) {
      throw new Error(`GitHub user "${username}" not found`);
    }
    if (!userSnapshot) {
      userSnapshot = user;
    }
    allRepos.push(...(user.repositories?.nodes ?? []));
    cursor = user.repositories?.pageInfo?.hasNextPage
      ? user.repositories.pageInfo.endCursor
      : null;
  } while (cursor);

  const stars = allRepos.reduce((sum, r) => sum + (r.stargazerCount ?? 0), 0);

  const langTotals = new Map();
  for (const repo of allRepos) {
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node?.name;
      if (!name) continue;
      const prev = langTotals.get(name) ?? {
        name,
        color: edge.node?.color ?? '#8b949e',
        size: 0
      };
      prev.size += edge.size ?? 0;
      langTotals.set(name, prev);
    }
  }

  const languages = [...langTotals.values()]
    .filter((l) => l.size > 0)
    .sort((a, b) => b.size - a.size);

  const cc = userSnapshot.contributionsCollection;
  const payload = {
    fetchedAt: new Date().toISOString(),
    username: userSnapshot.login,
    stats: {
      commits: (cc.totalCommitContributions ?? 0) + (cc.restrictedContributionsCount ?? 0),
      prs: userSnapshot.pullRequests?.totalCount ?? cc.totalPullRequestContributions ?? 0,
      issues: userSnapshot.issues?.totalCount ?? cc.totalIssueContributions ?? 0,
      stars,
      repos: userSnapshot.repositories?.totalCount ?? allRepos.length,
      followers: userSnapshot.followers?.totalCount ?? 0
    },
    calendar: cc.contributionCalendar,
    languages
  };

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data for @${username} to ${path.relative(rootDir, outPath)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
