# oOpen — oopen.github.io

Official website of **oOpen**: a community-driven home for open-source apps, built together.

Live at [oopen.github.io](https://oopen.github.io).

## Stack

- [Astro](https://astro.build) — static site, zero JS by default
- [Tailwind CSS v4](https://tailwindcss.com) — styling
- [Astro Content Collections](https://docs.astro.build/en/guides/content-collections/) — app catalog and devlog
- [Astro Assets](https://docs.astro.build/en/guides/images/) — responsive AVIF/WebP images
- [Playwright](https://playwright.dev) + [axe-core](https://github.com/dequelabs/axe-core) — end-to-end and accessibility tests
- [GitHub Pages](https://pages.github.com) + GitHub Actions — hosting and deployment

## Development

Requirements: Node.js 24+ and npm.

```bash
npm install
npm run dev          # local dev server
npm run build        # production build to ./dist
npm run preview      # preview the production build
npm run check        # Astro + TypeScript checks
npm run check:links  # verify internal links, anchors and image alts in ./dist
npm run test:e2e     # Playwright + axe tests against ./dist (run build first)
```

## Project structure

```
.github/workflows/ci.yml      Typecheck, build, link check, Playwright + axe tests
.github/workflows/deploy.yml  Build and deploy to GitHub Pages on push master + release dispatch
.github/workflows/metrics.yml Daily snapshot of GitHub release download counts (metrics branch)
.github/dependabot.yml        Weekly npm and GitHub Actions updates
public/                       Static assets (logo, favicon, OG images, press kits, robots.txt, security.txt)
scripts/                      Link checker, static server, download metrics collector
src/
  assets/apps/                Optimised app icons and screenshots (imported with astro:assets)
  components/                 UI components (Header, Footer, Gallery, AppCard, ...)
  content/apps/               One Markdown file per app
  content/devlog/             One Markdown file per devlog post
  content.config.ts           Schemas for the apps and devlog collections
  data/site.ts                Site metadata, links and navigation
  layouts/BaseLayout.astro    HTML shell, SEO, Open Graph, JSON-LD, analytics hook
  lib/client-system.ts        Client OS/CPU detection (UAParser.js + Client Hints + WebGL)
  lib/download-assets.mjs     Release asset classification/aggregation (shared site + scripts)
  lib/download-stats.ts       GitHub download stats + metrics history client helpers
  lib/status.ts               App status labels and styles
  pages/
    index.astro               Home (hero, apps, community, roadmap, devlog)
    apps/index.astro          App listing with status filters
    apps/[slug].astro         App detail page (overview, how it works, gallery, features, roadmap)
    devlog/index.astro        Devlog listing
    devlog/[slug].astro       Devlog article
    press.astro               Press kit and downloadable Party Player media assets
    apps/[slug]/stats.astro   App download stats dashboard (GitHub Releases + daily snapshots)
    rss.xml.ts                RSS feed for the devlog
    404.astro                 Not found page
  styles/global.css           Tailwind theme and custom utilities
tests/                        Playwright smoke, UX and accessibility tests
```

## Adding an app

1. Put its icon and screenshots in `src/assets/apps/<slug>/` (they are optimised at build time).
2. Create `src/content/apps/<slug>.md` (the filename becomes the URL `/apps/<slug>/`):

```yaml
---
name: My App
tagline: One-line pitch.
description: Short description shown on cards.
seoTitle: My App — short search-friendly title # optional, defaults to name
metaDescription: 150–160 character description for search and social # optional, defaults to description
status: in-development # in-development | beta | released | planned | exploring
category: Optional
icon: /logo.svg # optional visual used on cards and the app hero (SVG or raster path)
ogImage: /og/my-app.png # optional 1200×630 social card (falls back to /og.png)
ogImageAlt: Accessible social card description # optional
license: AGPL-3.0-or-later # optional, shown in the app status strip
order: 2
featured: false
updated: 2026-12-27 # optional date shown in the status strip
features: [] # [{ title, description }]
howItWorks: [] # [{ title, description }] — roles / concepts shown as cards
gallery: # [{ src, alt, caption?, portrait? }]
  - src: ../../assets/apps/my-app/screenshot.webp
    caption: Short caption
    alt: Accessible description
    portrait: false # true renders the shot in a phone frame
roadmap: [] # [{ title, status, description }]
links: {} # { repo, website, download } — all optional URLs
---

Markdown body for the "Overview" section of the app page.
```

The app automatically appears on the home page, on `/apps/` and gets its own detail page.
Empty optional sections (`features`, `howItWorks`, `gallery`, `roadmap`) are hidden or show
"coming soon" placeholders until they are filled. A public `repo` link also enables the
"Source code" and "Contribute" buttons.

## Release downloads

When an app defines `links.repo` pointing to a GitHub repository, the build fetches the latest
release and its manifest (`party-player-<tag>-release.json`) to display the version and
publication date, a **Download <tag>** button that scrolls to the `#downloads` section, and a
user-facing Downloads section grouped by platform with direct download links and automatic
platform detection (with an "All platforms" switch). A **For developers** section at the bottom
of the page lists the repository, releases, issues, license, manifest, `SHA256SUMS`, SBOM and
release targets. JSON-LD exposes `softwareVersion`/`downloadUrl`. If the GitHub API or the
manifest is unavailable at build time, the page falls back to the static content
(`links.download` still renders a release link) without failing the build.

## Writing a devlog post

Create `src/content/devlog/YYYY-MM-DD-slug.md`:

```yaml
---
title: Post title
description: Short summary used on cards, meta tags and RSS.
pubDate: 2026-12-27
tags: [oopen, update]
draft: false
ogImage: /og/devlog-my-post.png # optional 1200×630 card (falls back to /og.png)
ogImageAlt: Post title — short description # optional
---

Markdown body.
```

Posts appear on `/devlog/`, on the home page (latest two) and in `/rss.xml`.

## Press kit

`/press/` shares facts about oOpen (the alias of an independent developer, not an organization)
and downloadable Party Player screenshots. The personal oOpen logo and brand assets are not
distributed as press assets. The zip archive lives in `public/press/`; the Party Player visuals
are copies of `public/images/apps/party-player/` and `src/assets/apps/party-player/`.

## Download stats

`/apps/party-player/stats/` shows aggregate Party Player download counts grouped by platform and release, excluding signatures/checksums/SBOM/manifests (the legacy `/stats/` URL redirects there). The app presentation page displays the all-time grand total (hero + Downloads section, linking to the stats page), and the For developers section shows a compact, lazy-loaded summary. Data is read in the browser at render time from the hourly metrics snapshot (`metrics/downloads.json` on the `metrics` branch, served via `raw.githubusercontent.com`), cached in `sessionStorage` for 10 minutes and shared between the page components; the browser never calls `api.github.com`, and no cookies or personal data are used.

The snapshot uses `schema_version: 2` with an `apps` map (`{repo, updated_at, latest, snapshots}` per app ID). The app registry lives in `src/lib/metrics-apps.mjs`; add new repositories there. An hourly workflow (`.github/workflows/metrics.yml`, minute 17 + `workflow_dispatch`) runs `scripts/collect-download-stats.mjs`, which fetches the public GitHub Releases API for every configured app (optional read-only `PUBLIC_RELEASES_TOKEN` secret for higher limits, falling back to the automatic workflow token), migrates legacy v1 files automatically, and writes a compact `latest` block plus one `{date, total}` snapshot per day (365-day retention). The file is rewritten only when figures change, and the `metrics` branch always keeps a single amended commit (`--force-with-lease`) so it does not accumulate commit history. The workflow never pushes to `master`, so it does not trigger a site deploy.

## Analytics (optional)

The site has no cookies and no tracking by default (footer: "No tracking · No cookies"). To enable privacy-friendly, cookieless [GoatCounter](https://www.goatcounter.com/) analytics, set `PUBLIC_GOATCOUNTER_CODE` as a repository variable (passed to the build). Download buttons then emit cookieless GoatCounter events (`download/party-player/<platform>/<arch>`, `event: true`), and the footer switches to "Cookieless analytics · No cookies". No script is loaded when the variable is unset.

## SEO & Open Graph

`BaseLayout` emits canonical URLs, robots directives, Open Graph/Twitter tags (with `article:*`
metadata for devlog posts), and JSON-LD (`WebSite`, `Person`, `WebPage`, plus page-specific
`SoftwareApplication`, `CollectionPage`, `Blog`/`BlogPosting` and breadcrumbs). Devlog and app
social images live in `public/og/` (1200×630 PNG). The sitemap adds `lastmod` dates read from
content frontmatter, and `scripts/check-links.mjs` validates titles, H1s, image alts, internal
links and anchors on every built page.

## Deployment

`.github/workflows/deploy.yml` checks, builds and deploys the site to GitHub Pages when:

- `master` is pushed;
- the workflow is started manually (`workflow_dispatch`);
- a `party-player-release` `repository_dispatch` event is received — sent by the Party Player
  release workflow after a new version is published, using the `SITE_DISPATCH_TOKEN` secret
  (fine-grained PAT scoped to this repository with **Contents: Read and write**).

The build fetches the latest GitHub release and its manifest, so a dispatched deploy publishes the
new version, download links, JSON-LD, sitemap `lastmod` and metadata automatically. In the
repository settings, **Settings → Pages → Source** must be set to **GitHub Actions**.

## License

Website source licensed under [AGPL-3.0-or-later](LICENSE).
