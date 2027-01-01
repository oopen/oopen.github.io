export const SITE = {
  name: 'oOpen',
  tagline: 'Open-source apps, built together',
  description:
    'Party Player: everyone picks the music at the party. Open-source apps built in public by oOpen, an independent developer.',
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
  { href: '/stats/', label: 'Stats' },
  { href: '/press/', label: 'Press kit' },
] as const;
