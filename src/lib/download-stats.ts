import {
  summarizeReleases,
  type DownloadPlatform,
  type ReleaseCollectionSummary,
  type ReleaseInput,
} from './download-assets.mjs';

export const PARTY_PLAYER_RELEASES_API =
  'https://api.github.com/repos/oopen/party-player/releases?per_page=100';
export const METRICS_HISTORY_URL =
  'https://raw.githubusercontent.com/oopen/oopen.github.io/metrics/metrics/downloads.json';

const CACHE_TTL_MS = 10 * 60 * 1000;

export interface MetricsSnapshot {
  date: string;
  total: number;
  platforms: Record<DownloadPlatform, number>;
  releases?: Record<string, { total: number; platforms: Record<DownloadPlatform, number> }>;
}

export interface MetricsHistory {
  schema_version: number;
  app?: string;
  updated_at?: string;
  snapshots: MetricsSnapshot[];
}

export interface TrendPoint {
  date: string;
  downloads: number;
  total: number;
}

function readCache<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; value: T };
    if (!parsed || typeof parsed.at !== 'number') return null;
    if (Date.now() - parsed.at > CACHE_TTL_MS) return null;
    return parsed.value;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, value: T) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // storage may be unavailable (private mode): ignore caching
  }
}

async function fetchReleasePages(): Promise<ReleaseInput[]> {
  const all: ReleaseInput[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const url = `${PARTY_PLAYER_RELEASES_API}&page=${page}`;
    const response = await fetch(url, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!response.ok) throw new Error(`GitHub releases API error (${response.status})`);
    const batch = (await response.json()) as ReleaseInput[];
    if (!Array.isArray(batch)) throw new Error('Unexpected GitHub releases payload');
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

export async function fetchDownloadStats(force = false): Promise<ReleaseCollectionSummary> {
  const cacheKey = 'oopen:download-stats';
  if (!force) {
    const cached = readCache<ReleaseCollectionSummary>(cacheKey);
    if (cached) return cached;
  }
  const releases = await fetchReleasePages();
  const summary = summarizeReleases(releases);
  writeCache(cacheKey, summary);
  return summary;
}

export async function fetchMetricsHistory(force = false): Promise<MetricsHistory | null> {
  const cacheKey = 'oopen:download-history';
  if (!force) {
    const cached = readCache<MetricsHistory | null>(cacheKey);
    if (cached !== null) return cached;
  }
  try {
    const response = await fetch(METRICS_HISTORY_URL, { cache: 'no-store' });
    if (!response.ok) return null;
    const data = (await response.json()) as MetricsHistory;
    if (
      !data ||
      data.schema_version !== 1 ||
      !Array.isArray(data.snapshots) ||
      data.snapshots.length === 0
    ) {
      return null;
    }
    writeCache(cacheKey, data);
    return data;
  } catch {
    return null;
  }
}

/** Compute daily download deltas from cumulative snapshot totals. */
export function buildTrend(history: MetricsHistory | null, days = 30): TrendPoint[] {
  if (!history || !Array.isArray(history.snapshots) || history.snapshots.length < 2) return [];
  const snapshots = [...history.snapshots]
    .filter((snapshot) => typeof snapshot.date === 'string' && Number.isFinite(snapshot.total))
    .sort((a, b) => a.date.localeCompare(b.date));
  const points: TrendPoint[] = [];
  for (let index = 1; index < snapshots.length; index += 1) {
    const previous = snapshots[index - 1];
    const current = snapshots[index];
    points.push({
      date: current.date,
      downloads: Math.max(0, current.total - previous.total),
      total: current.total,
    });
  }
  return points.slice(-Math.max(1, days));
}

export function summarizeTrend(points: TrendPoint[]): {
  last7: number;
  best: TrendPoint | null;
} {
  const last7 = points.slice(-7).reduce((sum, point) => sum + point.downloads, 0);
  const best = points.reduce<TrendPoint | null>(
    (top, point) => (!top || point.downloads > top.downloads ? point : top),
    null,
  );
  return { last7, best };
}
