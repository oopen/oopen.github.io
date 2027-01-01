export type DownloadPlatform = 'linux' | 'windows' | 'android';

export interface ReleaseAssetInput {
  name?: string;
  size?: number;
  download_count?: number;
  browser_download_url?: string;
}

export interface ReleaseInput {
  tag_name?: string;
  name?: string;
  published_at?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: ReleaseAssetInput[];
}

export interface BuildAssetSummary {
  name: string;
  platform: DownloadPlatform;
  arch: string;
  downloads: number;
  size: number;
  url?: string;
}

export interface ReleaseSummary {
  tag: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
  total: number;
  platforms: Record<DownloadPlatform, number>;
  assets: BuildAssetSummary[];
}

export interface ReleaseCollectionSummary {
  total: number;
  platforms: Record<DownloadPlatform, number>;
  releases: ReleaseSummary[];
  assetsCount: number;
}

export const PLATFORMS: DownloadPlatform[];
export const PLATFORM_LABELS: Record<DownloadPlatform, string>;

export function classifyBuildAsset(
  name: string,
): { platform: DownloadPlatform; arch: string } | null;

export function summarizeReleases(releases: ReleaseInput[]): ReleaseCollectionSummary;
