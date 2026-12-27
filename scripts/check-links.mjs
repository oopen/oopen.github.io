import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const distDir = path.resolve('dist');
const errors = [];
let checkedPages = 0;
let checkedLinks = 0;

async function collectHtmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await collectHtmlFiles(full)));
    else if (entry.name.endsWith('.html')) files.push(full);
  }
  return files;
}

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

async function resolveTarget(urlPath) {
  const clean = urlPath.split('?')[0].split('#')[0];
  const relative = clean.replace(/^\/+/, '');
  const base = path.join(distDir, relative);

  if (clean.endsWith('/')) {
    return (await exists(path.join(base, 'index.html'))) ? path.join(base, 'index.html') : null;
  }
  if (await exists(base)) {
    const info = await stat(base);
    if (info.isDirectory()) {
      return (await exists(path.join(base, 'index.html'))) ? path.join(base, 'index.html') : null;
    }
    return base;
  }
  if (await exists(`${base}.html`)) return `${base}.html`;
  if (await exists(path.join(base, 'index.html'))) return path.join(base, 'index.html');
  return null;
}

const htmlIdsCache = new Map();
async function getIds(filePath) {
  if (!htmlIdsCache.has(filePath)) {
    const html = await readFile(filePath, 'utf8');
    const ids = new Set();
    for (const match of html.matchAll(/\sid="([^"]+)"/g)) ids.add(match[1]);
    for (const match of html.matchAll(/\sname="([^"]+)"/g)) ids.add(match[1]);
    htmlIdsCache.set(filePath, ids);
  }
  return htmlIdsCache.get(filePath);
}

const htmlFiles = await collectHtmlFiles(distDir);

for (const file of htmlFiles) {
  checkedPages += 1;
  const html = await readFile(file, 'utf8');
  const relFile = path.relative(distDir, file);

  if (!/<html[^>]*\slang="en"/.test(html)) errors.push(`${relFile}: missing lang="en"`);
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push(`${relFile}: missing <title>`);
  const h1Count = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1Count !== 1) errors.push(`${relFile}: expected exactly one <h1>, found ${h1Count}`);
  for (const tag of html.match(/<img\b[^>]*>/g) ?? []) {
    if (!/\salt(?:=|\s|>)/.test(tag)) {
      errors.push(`${relFile}: <img> without alt attribute (${tag.slice(0, 80)})`);
    }
  }

  const refs = [];
  for (const match of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) refs.push(match[1]);
  for (const match of html.matchAll(/\ssrcset="([^"]*)"/g)) {
    for (const candidate of match[1].split(',')) {
      const url = candidate.trim().split(/\s+/)[0];
      if (url) refs.push(url);
    }
  }

  for (const rawRef of refs) {
    const ref = rawRef.trim();
    if (!ref) continue;
    if (/^(https?:|mailto:|tel:|data:|javascript:|\/\/)/.test(ref)) continue;

    checkedLinks += 1;
    const [pathPart, hashPart] = ref.split('#');
    let targetFile;

    if (pathPart === '') {
      targetFile = file;
    } else if (pathPart.startsWith('/')) {
      targetFile = await resolveTarget(pathPart);
      const clean = pathPart.split('?')[0];
      if (!targetFile && clean !== '/rss.xml') {
        // rss.xml / non-HTML assets are resolved by the generic resolver too; flag only if missing
        const fallback = path.join(distDir, clean.replace(/^\/+/, ''));
        if (!(await exists(fallback))) {
          errors.push(`${relFile}: missing target ${ref}`);
          continue;
        }
        targetFile = fallback;
      }
    } else {
      const resolved = path.resolve(path.dirname(file), pathPart.split('?')[0]);
      targetFile = (await exists(resolved)) ? resolved : null;
      if (!targetFile) errors.push(`${relFile}: missing relative target ${ref}`);
    }

    if (!targetFile) {
      errors.push(`${relFile}: missing target ${ref}`);
      continue;
    }

    if (hashPart && targetFile.endsWith('.html')) {
      const ids = await getIds(targetFile);
      if (!ids.has(hashPart)) errors.push(`${relFile}: missing anchor #${hashPart} in ${ref}`);
    }
  }
}

if (errors.length > 0) {
  console.error(`Link check failed with ${errors.length} error(s):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `Link check passed: ${checkedPages} pages, ${checkedLinks} local references, all targets and anchors resolved.`,
);
