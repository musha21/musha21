import { seededRandom } from './theme.mjs';

export function buildSampleGithubData(username) {
  const rand = seededRandom(20261218);
  const weeks = [];
  const end = new Date('2026-12-18T00:00:00Z');
  const start = new Date(end);
  start.setUTCDate(end.getUTCDate() - 52 * 7 - end.getUTCDay());

  let totalContributions = 0;
  const cursor = new Date(start);

  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      if (cursor > end) {
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        continue;
      }
      const iso = cursor.toISOString().slice(0, 10);
      // Guarantee a realistic 19-day longest streak around Oct and 6-day current streak
      const inLongest = w >= 41 && w <= 43 && (w > 41 || d >= 3) && (w < 43 || d <= 5);
      const inCurrent = w === 52 || (w === 51 && d >= 5);

      let count = 0;
      if (inLongest || inCurrent) {
        count = 2 + Math.floor(rand() * 7);
      } else if (rand() > 0.38) {
        count = 1 + Math.floor(Math.pow(rand(), 1.6) * 8);
      }

      totalContributions += count;
      let level = 'NONE';
      if (count >= 7) level = 'FOURTH_QUARTILE';
      else if (count >= 4) level = 'THIRD_QUARTILE';
      else if (count >= 2) level = 'SECOND_QUARTILE';
      else if (count >= 1) level = 'FIRST_QUARTILE';

      days.push({
        date: iso,
        contributionCount: count,
        contributionLevel: level
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    if (days.length > 0) {
      weeks.push({ contributionDays: days });
    }
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 412,
      prs: 28,
      issues: 14,
      stars: 18,
      repos: 26,
      followers: 12
    },
    calendar: {
      totalContributions,
      weeks
    },
    languages: [
      { name: 'TypeScript', color: '#3178C6', size: 380000 },
      { name: 'JavaScript', color: '#E2B93B', size: 290000 },
      { name: 'Java', color: '#B07219', size: 170000 },
      { name: 'Python', color: '#3572A5', size: 110000 },
      { name: 'HTML', color: '#E34C26', size: 50000 }
    ]
  };
}
