export interface RepoStats {
  stars: number;
  forks: number;
  openIssues: number;
  pushedAt: string;
  url: string;
}

export interface ReleaseAsset {
  name: string;
  size: number;
  browserDownloadUrl: string;
}

export interface ReleaseBuild {
  name: string;
  platform: string;
  arch: string;
  kind: string;
  size: number;
  sha256: string;
  url?: string;
}

export interface ReleaseManifest {
  schemaVersion: number;
  app: string;
  tag: string;
  version: string;
  commit: string;
  releaseUrl: string;
  publishedAt: string;
  checksumsFile: string;
  sbomFile: string;
  builds: ReleaseBuild[];
}

export interface LatestRelease {
  tag: string;
  name: string;
  htmlUrl: string;
  publishedAt: string;
  assets: ReleaseAsset[];
  manifest: ReleaseManifest | null;
}

function parseRepoUrl(repoUrl: string): { owner: string; repo: string } | null {
  try {
    const url = new URL(repoUrl);
    if (url.hostname !== 'github.com') return null;
    const [owner, repo] = url.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (!owner || !repo) return null;
    return { owner, repo: repo.replace(/\.git$/, '') };
  } catch {
    return null;
  }
}

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'oopen-site-build',
  };
  const token = process.env.GITHUB_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

/**
 * Build-time fetch of public GitHub repository stats.
 * Returns null when the repository is unavailable or the request fails,
 * so builds never depend on the GitHub API being reachable.
 */
export async function fetchRepoStats(repoUrl: string): Promise<RepoStats | null> {
  const parsed = parseRepoUrl(repoUrl);
  if (!parsed) return null;

  try {
    const response = await fetch(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`,
      { headers: githubHeaders(), signal: AbortSignal.timeout(3000) },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      stargazers_count?: number;
      forks_count?: number;
      open_issues_count?: number;
      pushed_at?: string;
      html_url?: string;
    };
    if (typeof data.stargazers_count !== 'number' || !data.pushed_at) return null;
    return {
      stars: data.stargazers_count,
      forks: data.forks_count ?? 0,
      openIssues: data.open_issues_count ?? 0,
      pushedAt: data.pushed_at,
      url: data.html_url ?? repoUrl,
    };
  } catch {
    return null;
  }
}

function parseManifest(raw: unknown, fallbackTag: string, fallbackUrl: string): ReleaseManifest | null {
  if (!isRecord(raw)) return null;
  if (raw.schema_version !== 1 || raw.app !== 'party-player') return null;
  if (!Array.isArray(raw.builds)) return null;

  const builds: ReleaseBuild[] = [];
  for (const item of raw.builds) {
    if (!isRecord(item)) continue;
    const name = asString(item.name);
    const platform = asString(item.platform);
    const arch = asString(item.arch);
    const kind = asString(item.kind);
    const sha256 = asString(item.sha256).toLowerCase();
    const size = item.size;
    if (!name || !platform || !arch || !kind) continue;
    if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) continue;
    if (!/^[a-f0-9]{64}$/.test(sha256)) continue;

    const build: ReleaseBuild = { name, platform, arch, kind, size, sha256 };
    const url = asString(item.url);
    if (url && url.startsWith('https://')) build.url = url;
    builds.push(build);
  }

  if (builds.length === 0) return null;

  const tag = asString(raw.tag, fallbackTag);
  const version = asString(raw.version, tag.replace(/^v/, ''));
  if (!tag || !version) return null;

  return {
    schemaVersion: 1,
    app: 'party-player',
    tag,
    version,
    commit: asString(raw.commit),
    releaseUrl: asString(raw.release_url, fallbackUrl),
    publishedAt: asString(raw.published_at),
    checksumsFile: asString(raw.checksums_file),
    sbomFile: asString(raw.sbom_file),
    builds,
  };
}

/**
 * Build-time fetch of the latest GitHub release and its release manifest
 * (`party-player-<tag>-release.json`). Returns null when the release or the
 * manifest cannot be retrieved, and never throws during the build.
 */
export async function fetchLatestRelease(repoUrl: string): Promise<LatestRelease | null> {
  const parsed = parseRepoUrl(repoUrl);
  if (!parsed) return null;

  try {
    const response = await fetch(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/releases/latest`,
      { headers: githubHeaders(), signal: AbortSignal.timeout(4000) },
    );
    if (!response.ok) return null;

    const data = (await response.json()) as {
      tag_name?: string;
      name?: string;
      html_url?: string;
      published_at?: string;
      assets?: Array<{ name?: string; size?: number; browser_download_url?: string }>;
    };

    const tag = asString(data.tag_name);
    const htmlUrl = asString(data.html_url);
    if (!tag || !htmlUrl) return null;

    const assets: ReleaseAsset[] = [];
    for (const asset of Array.isArray(data.assets) ? data.assets : []) {
      const name = asString(asset.name);
      const url = asString(asset.browser_download_url);
      if (!name || !url) continue;
      assets.push({
        name,
        size: typeof asset.size === 'number' && Number.isFinite(asset.size) ? asset.size : 0,
        browserDownloadUrl: url,
      });
    }

    const manifestName = `party-player-${tag}-release.json`;
    const manifestAsset =
      assets.find((asset) => asset.name === manifestName) ??
      assets.find((asset) => /^party-player-.+-release\.json$/.test(asset.name));

    let manifest: ReleaseManifest | null = null;
    if (manifestAsset) {
      try {
        const manifestResponse = await fetch(manifestAsset.browserDownloadUrl, {
          headers: { 'User-Agent': 'oopen-site-build' },
          signal: AbortSignal.timeout(5000),
        });
        if (manifestResponse.ok) {
          const raw = await manifestResponse.json().catch(() => null);
          manifest = parseManifest(raw, tag, htmlUrl);
        }
      } catch {
        manifest = null;
      }
    }

    return {
      tag,
      name: asString(data.name, tag),
      htmlUrl,
      publishedAt: asString(data.published_at),
      assets,
      manifest,
    };
  } catch {
    return null;
  }
}
