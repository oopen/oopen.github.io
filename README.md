# oOpen — oopen.github.io

Official website of **oOpen**: a community-driven home for open-source apps, built together.

Live at [oopen.github.io](https://oopen.github.io).

## Stack

- [Astro](https://astro.build) — static site, zero JS by default
- [Tailwind CSS v4](https://tailwindcss.com) — styling
- [Astro Content Collections](https://docs.astro.build/en/guides/content-collections/) — app catalog
- [GitHub Pages](https://pages.github.com) + GitHub Actions — hosting and deployment

## Development

Requirements: Node.js 24+ and npm.

```bash
npm install
npm run dev      # local dev server
npm run build    # production build to ./dist
npm run preview  # preview the production build
```

## Project structure

```
.github/workflows/deploy.yml  Build and deploy to GitHub Pages on push to master
public/                       Static assets (logo, favicon, OG image, robots.txt, webmanifest)
src/
  components/                 UI components (Header, Footer, AppCard, StatusBadge, ...)
  content/apps/               One Markdown file per app
  content.config.ts           Schema for the apps collection
  data/site.ts                Site metadata, links and navigation
  layouts/BaseLayout.astro    HTML shell, SEO and Open Graph meta
  lib/status.ts               App status labels and styles
  pages/
    index.astro               Home (hero, apps, community, roadmap)
    apps/[slug].astro         App detail page
    404.astro                 Not found page
  styles/global.css           Tailwind theme and custom utilities
```

## Adding an app

Create a Markdown file in `src/content/apps/<slug>.md` (the filename becomes the URL
`/apps/<slug>/`) and fill in the frontmatter:

```yaml
---
name: My App
tagline: One-line pitch.
description: Short description shown on cards and in meta tags.
status: in-development # in-development | beta | released | planned | exploring
category: Optional
icon: /images/apps/my-app/icon.png # optional visual used on cards and the app hero
license: AGPL-3.0-or-later # optional, shown in the app status strip
order: 2
featured: false
features: [] # [{ title, description }]
howItWorks: [] # [{ title, description }] — roles / concepts shown as cards
gallery: # [{ src, src2x?, alt, caption?, width?, height?, portrait? }]
  - src: /images/apps/my-app/screenshot.webp
    src2x: /images/apps/my-app/screenshot@2x.webp # optional, for srcset
    width: 1600
    height: 1000
    caption: Short caption
    alt: Accessible description
    portrait: false # true renders the shot in a phone frame
roadmap: [] # [{ title, status, description }]
links: {} # { repo, website, download } — all optional URLs
---

Markdown body for the "Overview" section of the app page.
```

The app automatically appears on the home page and gets its own detail page. Empty
optional sections (`features`, `howItWorks`, `gallery`, `roadmap`) are hidden or show
"coming soon" placeholders until they are filled.

## Deployment

Pushing to `master` triggers `.github/workflows/deploy.yml`, which builds the site and
deploys it to GitHub Pages. In the repository settings, **Settings → Pages → Source**
must be set to **GitHub Actions**.

## License

Website source licensed under [AGPL-3.0](LICENSE).
