// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

/**
 * @param {string} file
 * @param {string} key
 */
function readFrontmatterDate(file, key) {
  try {
    const content = fs.readFileSync(file, 'utf8');
    const match = content.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
    if (!match) return null;
    const value = match[1].trim().replace(/^['"]|['"]$/g, '');
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

/**
 * @param {string} dir
 * @param {string} key
 * @param {string} routePrefix
 */
function collectContentDates(dir, key, routePrefix) {
  const dates = new Map();
  try {
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.md')) continue;
      const date = readFrontmatterDate(path.join(dir, file), key);
      if (date) dates.set(`${routePrefix}${file.replace(/\.md$/, '')}/`, date);
    }
  } catch {
    // content directory missing: no dates
  }
  return dates;
}

const appDates = collectContentDates('./src/content/apps', 'updated', '/apps/');
const devlogDates = collectContentDates('./src/content/devlog', 'pubDate', '/devlog/');

/** @param {Map<string, Date>} dates */
function latest(dates) {
  const values = [...dates.values()].map((date) => date.valueOf());
  return values.length > 0 ? new Date(Math.max(...values)) : new Date();
}

const lastmods = new Map([
  ...appDates,
  ...devlogDates,
  ['/', latest(new Map([...appDates, ...devlogDates]))],
  ['/apps/', latest(appDates)],
  ['/devlog/', latest(devlogDates)],
  ['/press/', latest(new Map([...appDates, ...devlogDates]))],
]);

const buildDate = new Date();

// https://astro.build/config
export default defineConfig({
  site: 'https://oopen.github.io',
  trailingSlash: 'ignore',
  integrations: [
    sitemap({
      serialize(item) {
        const pathname = new URL(item.url).pathname;
        const lastmod = lastmods.get(pathname) ?? buildDate;
        return { ...item, lastmod: lastmod.toISOString() };
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
