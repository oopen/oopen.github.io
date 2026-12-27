import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const routes = [
  '/',
  '/apps/',
  '/apps/party-player/',
  '/devlog/',
  '/devlog/2026-12-27-party-player-visual-pack/',
  '/press/',
];

async function loadAllImages(page: Page) {
  await page.evaluate(async () => {
    const step = Math.max(window.innerHeight * 0.8, 400);
    const height = document.documentElement.scrollHeight;
    for (let y = 0; y <= height; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForFunction(
    () => Array.from(document.images).every((image) => image.complete),
    undefined,
    { timeout: 10_000 },
  );
}

for (const route of routes) {
  test(`${route} renders, loads images and passes accessibility checks`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);

    await loadAllImages(page);

    const broken = await page.evaluate(() =>
      Array.from(document.images)
        .filter((image) => image.getAttribute('src'))
        .filter((image) => !(image.complete && image.naturalWidth > 0))
        .map((image) => image.currentSrc || image.src),
    );
    expect(broken).toEqual([]);

    const accessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const serious = accessibility.violations
      .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
      .map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.map((node) => node.target.join(' ')),
      }));
    expect(serious).toEqual([]);
  });
}

test('mobile layout has no horizontal overflow on key pages', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });

  for (const route of ['/', '/apps/', '/apps/party-player/', '/devlog/', '/press/', '/404.html']) {
    await page.goto(route);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `horizontal overflow on ${route}`).toBeLessThanOrEqual(1);
  }
});

test('mobile menu uses a popover and closes with Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const menu = page.locator('#mobile-nav');
  await expect(menu).toBeHidden();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
});

test('gallery lightbox opens, navigates with keyboard and closes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/party-player/');

  const triggers = page.locator('.gallery-trigger');
  await expect(triggers.first()).toBeVisible();
  expect(await triggers.count()).toBeGreaterThanOrEqual(4);

  await triggers.first().click();
  const dialog = page.locator('#gallery-lightbox');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-lightbox-counter]')).toHaveText('01 / 04');
  await page.keyboard.press('ArrowRight');
  await expect(dialog.locator('[data-lightbox-counter]')).toHaveText('02 / 04');
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.locator('[data-lightbox-counter]')).toHaveText('01 / 04');
  await dialog.getByRole('button', { name: 'Close image viewer' }).click();
  await expect(dialog).toBeHidden();
});

test('apps page filters by status', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/');

  const items = page.locator('[data-app-item]');
  const total = await items.count();
  expect(total).toBeGreaterThan(0);

  const statusButton = page.locator('[data-filter]:not([data-filter="all"])').first();
  await statusButton.click();
  await expect(statusButton).toHaveAttribute('aria-pressed', 'true');
  const visibleAfterFilter = await items.evaluateAll(
    (nodes) => nodes.filter((node) => !(node as HTMLElement).hidden).length,
  );
  expect(visibleAfterFilter).toBeGreaterThan(0);

  await page.locator('[data-filter="all"]').click();
  await expect(page.locator('[data-filter="all"]')).toHaveAttribute('aria-pressed', 'true');
  const visibleAfterReset = await items.evaluateAll(
    (nodes) => nodes.filter((node) => !(node as HTMLElement).hidden).length,
  );
  expect(visibleAfterReset).toBe(total);
});

test('devlog home page links to its first article', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/devlog/');
  await page.getByRole('link', { name: /Party Player in pictures/ }).click();
  await expect(page).toHaveURL(/\/devlog\/2026-12-27-party-player-visual-pack\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Party Player in pictures');
});

test('RSS feed is served and lists posts', async ({ request }) => {
  const response = await request.get('/rss.xml');
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).toContain('<rss');
  expect(body).toContain('Party Player in pictures');
  expect(body).toContain('Welcome to the oOpen lab');
});

test('unknown routes return the custom 404 page', async ({ page }) => {
  const response = await page.goto('/does-not-exist/');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Signal lost' })).toBeVisible();
});

test('Party Player page highlights the matching download and hides technical details', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/party-player/');

  const statusStrip = page.locator('[data-release-tag]');
  const tag = await statusStrip.getAttribute('data-release-tag');
  expect(tag).toMatch(/^v\d+\.\d+\.\d+/);
  await expect(statusStrip).toContainText(tag!);

  const downloadCta = page.locator('[data-release-download]');
  await expect(downloadCta).toContainText(`Download ${tag}`);
  await expect(downloadCta).toHaveAttribute('href', '#downloads');
  await expect(page.locator('[data-how-it-works]')).toHaveAttribute('href', '#how-it-works');

  const downloads = page.locator('#downloads');
  await expect(downloads).toBeVisible();

  // Linux Chromium is auto-detected: only Linux is shown and marked for this device.
  await expect(downloads.getByRole('button', { name: 'Linux', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(downloads.locator('[data-download-detected]')).toContainText('Linux');
  await expect(downloads.locator('[data-download-group]:visible')).toHaveCount(1);
  await expect(downloads.locator('[data-download-group]:visible [data-recommended]')).toBeVisible();

  await downloads.getByRole('button', { name: 'All platforms' }).click();
  for (const label of ['Linux', 'Windows', 'Android']) {
    await expect(downloads.getByRole('heading', { name: label, exact: true })).toBeVisible();
  }

  const builds = downloads.locator('[data-build-name]');
  const buildCount = await builds.count();
  expect(buildCount).toBeGreaterThanOrEqual(10);

  const buildNames = await builds.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('data-build-name') ?? ''),
  );
  const version = tag!.replace(/^v/, '');
  expect(buildNames).toContain(`party-player-master-linux-amd64-${tag}`);
  expect(buildNames).toContain(`party-player-master-linux-amd64-${tag}.AppImage`);
  expect(buildNames).toContain(`party-player-master-linux-arm64-${tag}`);
  expect(buildNames).toContain(`party-player-master-windows-x64-${tag}.exe`);
  expect(buildNames).toContain(`party-player-master-windows-arm64-${tag}.exe`);
  expect(buildNames).toContain(`party-player-master-android-arm64-${tag}.apk`);
  expect(buildNames).toContain(`party-player-master-android-armv7-${tag}.apk`);
  expect(buildNames).toContain(`party-player-master-android-x86_64-${tag}.apk`);
  expect(buildNames).toContain(`party-player-master-android-x86-${tag}.apk`);
  expect(version.length).toBeGreaterThan(0);

  const downloadLinks = builds.locator('a[aria-label^="Download "]');
  expect(await downloadLinks.count()).toBe(buildCount);
  const hrefs = await downloadLinks.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('href') ?? ''),
  );
  const releaseDownloadPrefix = `https://github.com/oopen/party-player/releases/download/${tag}/`;
  for (const href of hrefs) expect(href.startsWith(releaseDownloadPrefix)).toBe(true);
  expect(new Set(hrefs).size).toBe(buildCount);
  expect(hrefs.some((href) => /SHA256SUMS|sbom|\.json$/i.test(href))).toBe(false);

  // The user-facing downloads block stays free of developer details.
  const downloadText = await downloads.innerText();
  expect(downloadText).not.toMatch(/SHA-?256|SHA256SUMS|SBOM|checksum|party-player-master-/i);
  expect(await downloads.locator('code, details').count()).toBe(0);

  // Structured data exposes the app version and download URL.
  const softwareApp = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .evaluate((node) => {
      const parsed = JSON.parse(node.textContent ?? '{}') as {
        '@graph': Array<Record<string, unknown>>;
      };
      return parsed['@graph'].find((item) => item['@type'] === 'SoftwareApplication');
    });
  expect(softwareApp?.softwareVersion).toBe(version);
  expect(String(softwareApp?.downloadUrl)).toContain('/releases/');
  expect(String(softwareApp?.operatingSystem)).toBe('Linux, Windows, Android');
});

test('downloads auto-select the detected platform', async ({ browser }) => {
  const cases = [
    {
      name: 'Windows',
      platform: 'windows',
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    },
    {
      name: 'Android',
      platform: 'android',
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    },
  ];

  for (const item of cases) {
    const context = await browser.newContext({ userAgent: item.userAgent });
    const page = await context.newPage();
    await page.goto('/apps/party-player/');
    const downloads = page.locator('#downloads');

    await expect(
      downloads.getByRole('button', { name: item.name, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(downloads.locator('[data-download-detected]')).toContainText(item.name);
    await expect(downloads.locator('[data-download-group]:visible')).toHaveCount(1);
    await expect(downloads.locator('[data-download-group]:visible')).toHaveAttribute(
      'data-platform',
      item.platform,
    );
    await expect(
      downloads.locator('[data-download-group]:visible [data-recommended]'),
    ).toBeVisible();

    await downloads.getByRole('button', { name: 'All platforms' }).click();
    await expect(downloads.locator('[data-download-group]:visible')).toHaveCount(3);
    await context.close();
  }

  // Apple platforms are not available yet: all platforms are shown with a notice.
  const mac = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  });
  const macPage = await mac.newPage();
  await macPage.goto('/apps/party-player/');
  const macDownloads = macPage.locator('#downloads');
  await expect(macDownloads.locator('[data-download-group]:visible')).toHaveCount(3);
  await expect(macDownloads.locator('[data-download-detected]')).toContainText('not available yet');
  await mac.close();
});

test('Party Player page has a developer section with source and release assets', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/party-player/');
  const tag = await page.locator('[data-release-tag]').getAttribute('data-release-tag');

  const developers = page.locator('#developers');
  await expect(developers).toBeVisible();
  await expect(developers.getByRole('link', { name: 'Repository' })).toHaveAttribute(
    'href',
    'https://github.com/oopen/party-player',
  );
  await expect(developers.getByRole('link', { name: `Release ${tag}` })).toHaveAttribute(
    'href',
    /\/releases\/tag\//,
  );
  await expect(developers.getByRole('link', { name: 'Issues' })).toHaveAttribute(
    'href',
    'https://github.com/oopen/party-player/issues',
  );
  await expect(developers.getByRole('link', { name: 'License' })).toHaveAttribute(
    'href',
    /\/blob\/main\/LICENSE$/,
  );

  const baseDownload = `https://github.com/oopen/party-player/releases/download/${tag}`;
  await expect(
    developers.getByRole('link', { name: `party-player-${tag}-release.json` }),
  ).toHaveAttribute('href', `${baseDownload}/party-player-${tag}-release.json`);
  await expect(
    developers.getByRole('link', { name: `SHA256SUMS-${tag}`, exact: true }),
  ).toHaveAttribute('href', `${baseDownload}/SHA256SUMS-${tag}`);
  await expect(
    developers.getByRole('link', { name: `sbom-${tag}.cdx.json`, exact: true }),
  ).toHaveAttribute('href', `${baseDownload}/sbom-${tag}.cdx.json`);

  await expect(developers.getByRole('link', { name: /^[0-9a-f]{7}$/ })).toHaveAttribute(
    'href',
    /\/commit\/[0-9a-f]{40}$/,
  );
  await expect(developers.locator('[data-release-targets] li')).toHaveCount(10);
});

test('Party Player SVG logo is used across the site', async ({ page, request }) => {
  for (const path of ['/logo.svg', '/favicon.svg']) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
  }

  await page.goto('/');
  await expect(page.locator('header img[src="/logo.svg"]')).toBeVisible();
  await expect(page.locator('footer img[src="/logo.svg"]')).toBeVisible();
  await expect(page.locator('link[rel="icon"][href="/favicon.svg"]')).toHaveCount(1);
  expect(await page.content()).not.toContain('/logo.png');

  await page.goto('/apps/party-player/');
  await expect(page.locator('main img[src="/logo.svg"]').first()).toBeVisible();
  expect(await page.content()).not.toContain('/logo.png');
});

test('home page header marks the active section while scrolling', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page
    .locator('header nav[aria-label="Main"]')
    .getByRole('link', { name: 'Community' })
    .click();
  await page.waitForTimeout(250);
  const active = page.locator('header nav[aria-label="Main"] a[aria-current="location"]');
  await expect(active).toHaveCount(1);
  await expect(active).toContainText('Community');
});
