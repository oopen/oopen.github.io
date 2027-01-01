import fs from 'node:fs';
import path from 'node:path';
import { summarizeReleases } from '../src/lib/download-assets.mjs';

const args = process.argv.slice(2);
const outputPath = args.find((arg) => !arg.startsWith('--'));
let previousPath = '';
const previousFlag = args.indexOf('--previous');
if (previousFlag !== -1) previousPath = args[previousFlag + 1] ?? '';

if (!outputPath) {
  console.error('Usage: node scripts/collect-download-stats.mjs <output.json> [--previous <history.json>]');
  process.exit(1);
}

const apiBase =
  process.env.RELEASES_API_URL ?? 'https://api.github.com/repos/oopen/party-player/releases';
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'oopen-site-metrics',
};
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function fetchReleases() {
  const releases = [];
  for (let page = 1; page <= 5; page += 1) {
    const response = await fetch(`${apiBase}?per_page=100&page=${page}`, { headers });
    if (!response.ok) throw new Error(`GitHub API error ${response.status}`);
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error('Unexpected GitHub releases payload');
    releases.push(...batch);
    if (batch.length < 100) break;
  }
  return releases;
}

function readPrevious(file) {
  if (!file) return [];
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data?.schema_version === 1 && Array.isArray(data.snapshots)) return data.snapshots;
  } catch {
    // first run or corrupted history: start a fresh one
  }
  return [];
}

const releases = await fetchReleases();
const summary = summarizeReleases(releases);
if (summary.releases.length === 0) {
  console.error('No published releases with build assets found.');
  process.exit(1);
}

const now = new Date();
const date = now.toISOString().slice(0, 10);
const snapshot = {
  date,
  total: summary.total,
  platforms: summary.platforms,
  releases: Object.fromEntries(
    summary.releases.map((release) => [
      release.tag,
      { total: release.total, platforms: release.platforms },
    ]),
  ),
};

const previous = readPrevious(previousPath);
const snapshots = [...previous.filter((entry) => entry?.date !== date), snapshot]
  .filter((entry) => typeof entry?.date === 'string' && Number.isFinite(entry.total))
  .sort((a, b) => a.date.localeCompare(b.date))
  .slice(-365);

const history = {
  schema_version: 1,
  app: 'party-player',
  updated_at: now.toISOString(),
  snapshots,
};

fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(history, null, 2)}\n`);

const previousTotal = previous.length > 0 ? previous[previous.length - 1].total : null;
console.log(
  `Snapshot ${date}: ${summary.total} total downloads (${summary.platforms.linux} linux, ${summary.platforms.windows} windows, ${summary.platforms.android} android) across ${summary.releases.length} releases${
    previousTotal !== null ? `, +${Math.max(0, summary.total - previousTotal)} since last snapshot` : ''
  }.`,
);
