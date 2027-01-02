import fs from 'node:fs';
import path from 'node:path';
import { summarizeReleases } from '../src/lib/download-assets.mjs';
import { METRICS_APPS } from '../src/lib/metrics-apps.mjs';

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

const token = (process.env.PUBLIC_RELEASES_TOKEN || '').trim();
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
  if (!token) parts.push('unauthenticated request; configure PUBLIC_RELEASES_TOKEN');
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

function releasesApiBase(repo) {
  const template = process.env.RELEASES_API_URL;
  if (template) {
    const base = template.replace('{repo}', repo);
    return base.endsWith('/releases') ? base : `${base.replace(/\/+$/, '')}/releases`;
  }
  return `https://api.github.com/repos/${repo}/releases`;
}

async function fetchReleases(repo) {
  const apiBase = releasesApiBase(repo);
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

function normalizeSnapshots(value) {
  return (Array.isArray(value) ? value : [])
    .filter((entry) => typeof entry?.date === 'string' && Number.isFinite(entry?.total))
    .map((entry) => ({ date: entry.date, total: entry.total }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function normalizeAppHistory(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!raw.latest || typeof raw.latest !== 'object') return null;
  return {
    updatedAt: typeof raw.updated_at === 'string' ? raw.updated_at : '',
    latest: raw.latest,
    snapshots: normalizeSnapshots(raw.snapshots),
  };
}

function readPrevious(file) {
  if (!file) return { schemaVersion: 0, updatedAt: '', apps: {} };
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!data || typeof data !== 'object') {
      return { schemaVersion: 0, updatedAt: '', apps: {} };
    }
    const apps = {};
    if (data.schema_version === 2 && data.apps && typeof data.apps === 'object') {
      for (const [appId, entry] of Object.entries(data.apps)) {
        const normalized = normalizeAppHistory(entry);
        if (normalized) apps[appId] = normalized;
      }
      return {
        schemaVersion: 2,
        updatedAt: typeof data.updated_at === 'string' ? data.updated_at : '',
        apps,
      };
    }
    // Legacy v1 format: top-level single app (party-player)
    if (data.schema_version === 1) {
      const normalized = normalizeAppHistory(data);
      if (normalized) apps['party-player'] = normalized;
      return {
        schemaVersion: 1,
        updatedAt: typeof data.updated_at === 'string' ? data.updated_at : '',
        apps,
      };
    }
  } catch {
    // first run or unreadable history: start fresh
  }
  return { schemaVersion: 0, updatedAt: '', apps: {} };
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

const appEntries = Object.entries(METRICS_APPS);
if (appEntries.length === 0) {
  console.error('No apps configured in METRICS_APPS.');
  process.exit(1);
}

const previous = readPrevious(previousPath);
const now = new Date();
const date = now.toISOString().slice(0, 10);
const nextApps = {};
let anyChanged = previous.schemaVersion !== 2;

// Preserve previously collected apps that might temporarily leave the registry.
for (const [appId, entry] of Object.entries(previous.apps)) {
  if (!(appId in METRICS_APPS)) {
    nextApps[appId] = {
      repo: undefined,
      updated_at: entry.updatedAt || now.toISOString(),
      latest: entry.latest,
      snapshots: entry.snapshots,
    };
  }
}

for (const [appId, config] of appEntries) {
  const releases = await fetchReleases(config.repo);
  const summary = summarizeReleases(releases);
  const latest = buildLatest(summary);
  const prevApp = previous.apps[appId] ?? null;
  const snapshots = [
    ...(prevApp?.snapshots ?? []).filter((entry) => entry.date !== date),
    { date, total: summary.total },
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-365);

  const unchanged =
    prevApp !== null &&
    JSON.stringify(prevApp.latest) === JSON.stringify(latest) &&
    JSON.stringify(prevApp.snapshots) === JSON.stringify(snapshots);

  if (!unchanged) anyChanged = true;

  nextApps[appId] = {
    repo: config.repo,
    updated_at: unchanged && prevApp?.updatedAt ? prevApp.updatedAt : now.toISOString(),
    latest,
    snapshots,
  };

  const previousTotal = prevApp?.snapshots?.[prevApp.snapshots.length - 1]?.total ?? null;
  console.log(
    `[${appId}] ${unchanged ? 'Unchanged' : 'Snapshot'} ${date}: ${summary.total} total downloads (${summary.platforms.linux} linux, ${summary.platforms.windows} windows, ${summary.platforms.android} android) across ${summary.releases.length} releases${
      previousTotal !== null
        ? `, +${Math.max(0, summary.total - previousTotal)} since last snapshot`
        : ''
    }.`,
  );
}

// Keep deterministic app ordering: registry first, then preserved extras.
const orderedApps = {};
for (const [appId] of appEntries) orderedApps[appId] = nextApps[appId];
for (const [appId, entry] of Object.entries(nextApps)) {
  if (!(appId in orderedApps)) orderedApps[appId] = entry;
}

const history = {
  schema_version: 2,
  updated_at: !anyChanged && previous.updatedAt ? previous.updatedAt : now.toISOString(),
  apps: orderedApps,
};

fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
const tmpPath = `${outputPath}.tmp`;
fs.writeFileSync(tmpPath, `${JSON.stringify(history, null, 2)}\n`);
fs.renameSync(tmpPath, outputPath);

console.log(anyChanged ? 'Metrics updated.' : 'Metrics unchanged.');
