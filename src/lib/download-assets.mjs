export const PLATFORMS = ['linux', 'windows', 'android'];

export const PLATFORM_LABELS = {
  linux: 'Linux',
  windows: 'Windows',
  android: 'Android',
};

const TARGETS = [
  ['linux-amd64', 'linux', 'amd64'],
  ['linux-arm64', 'linux', 'arm64'],
  ['windows-x64', 'windows', 'x64'],
  ['windows-arm64', 'windows', 'arm64'],
  ['android-arm64', 'android', 'arm64-v8a'],
  ['android-armv7', 'android', 'armeabi-v7a'],
  ['android-x86_64', 'android', 'x86_64'],
  ['android-x86', 'android', 'x86'],
];

/**
 * Classify a GitHub release asset as a downloadable Party Player build.
 * Technical assets (.sig, checksums, SBOM, manifests, latest.json) return null.
 * @param {string} name
 * @returns {{ platform: 'linux' | 'windows' | 'android', arch: string } | null}
 */
export function classifyBuildAsset(name) {
  if (typeof name !== 'string') return null;
  if (name.endsWith('.sig')) return null;
  if (!name.startsWith('party-player-master-')) return null;
  for (const [token, platform, arch] of TARGETS) {
    if (name.startsWith(`party-player-master-${token}-`)) return { platform, arch };
  }
  return null;
}

function emptyPlatformCounts() {
  return { linux: 0, windows: 0, android: 0 };
}

/**
 * Aggregate build asset download counts from GitHub releases API payloads.
 * @param {import('./download-assets.d.mts').ReleaseInput[]} releases
 * @returns {import('./download-assets.d.mts').ReleaseCollectionSummary}
 */
export function summarizeReleases(releases) {
  const platforms = emptyPlatformCounts();
  let total = 0;
  let assetsCount = 0;
  const summaries = [];

  for (const release of Array.isArray(releases) ? releases : []) {
    if (!release || release.draft || release.prerelease) continue;
    const tag = typeof release.tag_name === 'string' ? release.tag_name : '';
    if (!tag) continue;

    const releasePlatforms = emptyPlatformCounts();
    let releaseTotal = 0;
    const assets = [];

    for (const asset of Array.isArray(release.assets) ? release.assets : []) {
      const name = typeof asset?.name === 'string' ? asset.name : '';
      const target = classifyBuildAsset(name);
      if (!target) continue;
      const downloads = Number.isFinite(asset.download_count) ? Number(asset.download_count) : 0;
      const size = Number.isFinite(asset.size) ? Number(asset.size) : 0;
      const summary = {
        name,
        platform: target.platform,
        arch: target.arch,
        downloads,
        size,
      };
      if (typeof asset.browser_download_url === 'string') {
        summary.url = asset.browser_download_url;
      }
      assets.push(summary);
      releasePlatforms[target.platform] += downloads;
      releaseTotal += downloads;
      total += downloads;
      platforms[target.platform] += downloads;
      assetsCount += 1;
    }

    summaries.push({
      tag,
      name: typeof release.name === 'string' && release.name ? release.name : tag,
      publishedAt: typeof release.published_at === 'string' ? release.published_at : '',
      htmlUrl: typeof release.html_url === 'string' ? release.html_url : '',
      total: releaseTotal,
      platforms: releasePlatforms,
      assets,
    });
  }

  summaries.sort((a, b) => {
    const time = (value) => {
      const parsed = Date.parse(value);
      return Number.isNaN(parsed) ? 0 : parsed;
    };
    return time(b.publishedAt) - time(a.publishedAt);
  });

  return { total, platforms, releases: summaries, assetsCount };
}
