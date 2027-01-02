import fs from 'node:fs';
import path from 'node:path';
import { summarizeReleases } from '../src/lib/download-assets.mjs';

const args = process.argv.slice(2);
const outputPath = args.find((arg) => !arg.startsWith('--'));
let previousPath = '';
const previousFlag = args.indexOf('--previous');
if (previousFlag !== -1) previousPath = args[previousFlag + 1] ?? '';

if (!outputPath) {
  console.error(
    'Usage: node scripts/collect-download-stats.mjs <output.json> [--previous <history.json>]',
  );
  process.exit(1);
}

const apiBase =
  process.env.RELEASES_API_URL ?? 'https://api.github.com/repos/oopen/party-player/releases';
const token = (process.env.PARTY_PLAYER_RELEASES_TOKEN || '').trim();
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'oopen-site-metrics',
};
if (token) headers.Authorization = `Bearer ${token}`;

const MAX_RETRIES = 2;
const MAX_RETRY_DELAY_MS = 15_000;

function formatApiError(response) {
  const parts = [`GitHub API error ${response.status}`];
  const remaining = response.headers.get('x-ratelimit-remaining');
  if (remaining !== null) parts.push(`rate-limit remaining ${remaining}`);
  const reset = Number(response.headers.get('x-ratelimit-reset'));
  if (Number.isFinite(reset) && reset > 0) {
    parts.push(`resets ${new Date(reset * 1000).toISOString()}`);
  }
  const retryAfter = response.headers.get('retry-after');
  if (retryAfter) parts.push(`retry-after ${retryAfter}`);
  if (!token) parts.push('unauthenticated request; configure PARTY_PLAYER_RELEASES_TOKEN');
  return new Error(parts.join(', '));
}

function retryDelayMs(response) {
  if (response.status !== 429 && response.status !== 403 && response.status < 500) return null;
  const retryAfter = response.headers.get('retry-after');
  if (retryAfter) {
    const seconds = Number(retryAfter.trim());
    if (Number.isFinite(seconds) && seconds >= 0) return Math.max(0, Math.round(seconds * 1000));
    const retryDate = Date.parse(retryAfter);
    if (!Number.isNaN(retryDate)) return Math.max(0, retryDate - Date.now());
  }
  if (response.status === 403) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    const reset = Number(response.headers.get('x-ratelimit-reset'));
    if (remaining === '0' && Number.isFinite(reset) && reset > 0) {
      return Math.max(0, reset * 1000 - Date.now());
    }
    return null;
  }
  return 1000;
}

async function fetchWithRetry(url) {
  let attempt = 0;
  for (;;) {
    const response = await fetch(url, { headers });
    if (response.ok) return response;
    const error = formatApiError(response);
    const delay = retryDelayMs(response);
    if (delay !== null && delay <= MAX_RETRY_DELAY_MS && attempt < MAX_RETRIES) {
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, Math.max(delay, 1000)));
      continue;
    }
    throw error;
  }
}

async function fetchReleases() {
  const releases = [];
  for (let page = 1; page <= 5; page += 1) {
    const response = await fetchWithRetry(`${apiBase}?per_page=100&page=${page}`);
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error('Unexpected GitHub releases payload');
    releases.push(...batch);
    if (batch.length < 100) break;
  }
  return releases;
}

function readPrevious(file) {
  if (!file) return null;
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data?.schema_version === 1 && Array.isArray(data.snapshots)) {
      return {
        updatedAt: typeof data.updated_at === 'string' ? data.updated_at : '',
        latest: data.latest ?? null,
        snapshots: data.snapshots
          .filter((entry) => typeof entry?.date === 'string' && Number.isFinite(entry?.total))
          .map((entry) => ({ date: entry.date, total: entry.total }))
          .sort((a, b) => a.date.localeCompare(b.date)),
      };
    }
  } catch {
    // first run or unreadable history: start fresh
  }
  return null;
}

function buildLatest(summary) {
  return {
    total: summary.total,
    platforms: summary.platforms,
    releases: summary.releases.map((release) => ({
      tag: release.tag,
      publishedAt: release.publishedAt,
      htmlUrl: release.htmlUrl,
      total: release.total,
      platforms: release.platforms,
      assets: release.assets.map((asset) => ({
        name: asset.name,
        platform: asset.platform,
        arch: asset.arch,
        downloads: asset.downloads,
      })),
    })),
  };
}

const releases = await fetchReleases();
const summary = summarizeReleases(releases);
if (summary.releases.length === 0) {
  console.error('No published releases with build assets found.');
  process.exit(1);
}

const previous = readPrevious(previousPath);
const now = new Date();
const date = now.toISOString().slice(0, 10);
const latest = buildLatest(summary);

const snapshots = [
  ...(previous?.snapshots ?? []).filter((entry) => entry.date !== date),
  { date, total: summary.total },
]
  .sort((a, b) => a.date.localeCompare(b.date))
  .slice(-365);

const unchanged =
  previous !== null &&
  previous.latest !== null &&
  JSON.stringify(previous.latest) === JSON.stringify(latest) &&
  JSON.stringify(previous.snapshots) === JSON.stringify(snapshots);

const history = {
  schema_version: 1,
  app: 'party-player',
  updated_at: unchanged && previous?.updatedAt ? previous.updatedAt : now.toISOString(),
  latest,
  snapshots,
};

fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
const tmpPath = `${outputPath}.tmp`;
fs.writeFileSync(tmpPath, `${JSON.stringify(history, null, 2)}\n`);
fs.renameSync(tmpPath, outputPath);

const previousTotal = previous?.snapshots?.[previous.snapshots.length - 1]?.total ?? null;
console.log(
  `${unchanged ? 'Unchanged' : 'Snapshot'} ${date}: ${summary.total} total downloads (${summary.platforms.linux} linux, ${summary.platforms.windows} windows, ${summary.platforms.android} android) across ${summary.releases.length} releases${
    previousTotal !== null ? `, +${Math.max(0, summary.total - previousTotal)} since last snapshot` : ''
  }.`,
);
