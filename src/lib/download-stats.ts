import type { DownloadPlatform } from './download-assets.mjs';

export const METRICS_DATA_URL =
  'https://raw.githubusercontent.com/oopen/oopen.github.io/metrics/metrics/downloads.json';

const CACHE_TTL_MS = 10 * 60 * 1000;

export interface DownloadAssetSummary {
  name: string;
  platform: DownloadPlatform;
  arch: string;
  downloads: number;
}

export interface DownloadReleaseSummary {
  tag: string;
  publishedAt: string;
  htmlUrl: string;
  total: number;
  platforms: Record<DownloadPlatform, number>;
  assets: DownloadAssetSummary[];
}

export interface LatestDownloads {
  total: number;
  platforms: Record<DownloadPlatform, number>;
  releases: DownloadReleaseSummary[];
}

export interface DailySnapshot {
  date: string;
  total: number;
}

export interface MetricsData {
  schema_version: number;
  app?: string;
  updated_at?: string;
  latest: LatestDownloads;
  snapshots: DailySnapshot[];
}

export interface TrendPoint {
  date: string;
  downloads: number;
  total: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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
    // storage unavailable (private mode): ignore caching
  }
}

function platformCounts(value: unknown): Record<DownloadPlatform, number> {
  const record = isRecord(value) ? value : {};
  const count = (key: string) => (Number.isFinite(record[key]) ? Number(record[key]) : 0);
  return { linux: count('linux'), windows: count('windows'), android: count('android') };
}

function normalizeMetrics(raw: unknown): MetricsData | null {
  if (!isRecord(raw) || raw.schema_version !== 1) return null;
  const latestRaw = raw.latest;
  if (!isRecord(latestRaw) || !Array.isArray(latestRaw.releases)) return null;

  const releases: DownloadReleaseSummary[] = [];
  for (const item of latestRaw.releases) {
    if (!isRecord(item) || typeof item.tag !== 'string') continue;
    const assets: DownloadAssetSummary[] = [];
    for (const asset of Array.isArray(item.assets) ? item.assets : []) {
      if (!isRecord(asset) || typeof asset.name !== 'string') continue;
      const platform = asset.platform;
      if (platform !== 'linux' && platform !== 'windows' && platform !== 'android') continue;
      assets.push({
        name: asset.name,
        platform,
        arch: typeof asset.arch === 'string' ? asset.arch : '',
        downloads: Number.isFinite(asset.downloads) ? Number(asset.downloads) : 0,
      });
    }
    releases.push({
      tag: item.tag,
      publishedAt: typeof item.publishedAt === 'string' ? item.publishedAt : '',
      htmlUrl: typeof item.htmlUrl === 'string' ? item.htmlUrl : '',
      total: Number.isFinite(item.total) ? Number(item.total) : 0,
      platforms: platformCounts(item.platforms),
      assets,
    });
  }

  if (releases.length === 0) return null;

  const snapshots: DailySnapshot[] = [];
  for (const snapshot of Array.isArray(raw.snapshots) ? raw.snapshots : []) {
    if (!isRecord(snapshot) || typeof snapshot.date !== 'string') continue;
    if (!Number.isFinite(snapshot.total)) continue;
    snapshots.push({ date: snapshot.date, total: Number(snapshot.total) });
  }

  return {
    schema_version: 1,
    app: typeof raw.app === 'string' ? raw.app : undefined,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
    latest: {
      total: Number.isFinite(latestRaw.total) ? Number(latestRaw.total) : 0,
      platforms: platformCounts(latestRaw.platforms),
      releases,
    },
    snapshots,
  };
}

let pendingMetrics: Promise<MetricsData> | null = null;

export async function fetchMetricsData(force = false): Promise<MetricsData> {
  if (pendingMetrics) return pendingMetrics;

  const cacheKey = 'oopen:download-metrics';
  if (!force) {
    const cached = readCache<MetricsData>(cacheKey);
    if (cached) return cached;
  }

  const request = (async () => {
    const url = force ? `${METRICS_DATA_URL}?t=${Date.now()}` : METRICS_DATA_URL;
    const response = await fetch(url, force ? { cache: 'no-store' } : undefined);
    if (!response.ok) throw new Error(`Download stats unavailable (${response.status})`);
    const payload = normalizeMetrics(await response.json());
    if (!payload) throw new Error('Invalid download metrics payload');
    writeCache(cacheKey, payload);
    return payload;
  })();

  pendingMetrics = request;
  try {
    return await request;
  } finally {
    pendingMetrics = null;
  }
}

export async function fetchDownloadStats(force = false): Promise<LatestDownloads> {
  const data = await fetchMetricsData(force);
  return data.latest;
}

/** Compute daily download deltas from cumulative snapshot totals. */
export function buildTrend(data: MetricsData | null, days = 30): TrendPoint[] {
  if (!data || !Array.isArray(data.snapshots) || data.snapshots.length < 2) return [];
  const snapshots = [...data.snapshots]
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

export function formatSnapshotTime(value: string | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const formatted = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    hour12: false,
  }).format(date);
  return `${formatted} UTC`;
}
