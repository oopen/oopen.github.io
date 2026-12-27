export interface RepoStats {
  stars: number;
  forks: number;
  openIssues: number;
  pushedAt: string;
  url: string;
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

/**
 * Build-time fetch of public GitHub repository stats.
 * Returns null when the repository is unavailable or the request fails,
 * so builds never depend on the GitHub API being reachable.
 */
export async function fetchRepoStats(repoUrl: string): Promise<RepoStats | null> {
  const parsed = parseRepoUrl(repoUrl);
  if (!parsed) return null;

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'oopen-site-build',
  };
  const token = process.env.GITHUB_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const response = await fetch(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`,
      { headers, signal: AbortSignal.timeout(3000) },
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
