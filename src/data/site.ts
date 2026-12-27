export const SITE = {
  name: 'oOpen',
  tagline: 'Open-source apps, built together',
  description:
    'oOpen is the alias of an independent developer building open-source apps in public. Discover Party Player and upcoming projects.',
  url: 'https://oopen.github.io',
  github: 'https://github.com/oopen',
  repo: 'https://github.com/oopen/oopen.github.io',
  license: 'AGPL-3.0-or-later',
  ogImage: '/og.png',
} as const;

export const NAV_LINKS = [
  { href: '/apps/', label: 'Apps' },
  { href: '/#community', label: 'Community' },
  { href: '/#roadmap', label: 'Roadmap' },
  { href: '/devlog/', label: 'Devlog' },
] as const;

export const FOOTER_LINKS = [
  { href: '/apps/', label: 'Apps' },
  { href: '/#community', label: 'Community' },
  { href: '/#roadmap', label: 'Roadmap' },
  { href: '/devlog/', label: 'Devlog' },
  { href: '/press/', label: 'Press kit' },
] as const;
