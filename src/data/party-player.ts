export const PARTY_PLAYER_REPO = 'https://github.com/oopen/party-player';

/** Last known release tag, used only when the GitHub API is unavailable at build time. */
export const FALLBACK_RELEASE_TAG = 'v0.1.0';

/** Provenance of the current visual pack (screenshots keep this version until a new pack ships). */
export const VISUAL_PACK = {
  version: 'v0.1.0',
  commit: 'e2066ba',
} as const;
