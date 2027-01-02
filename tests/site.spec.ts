import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const routes = [
  '/',
  '/apps/',
  '/apps/party-player/',
  '/devlog/',
  '/devlog/2026-12-27-party-player-visual-pack/',
  '/apps/party-player/stats/',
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

  for (const route of ['/', '/apps/', '/apps/party-player/', '/devlog/', '/apps/party-player/stats/', '/press/', '/404.html']) {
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
  expect(await triggers.count()).toBe(12);

  await triggers.first().click();
  const dialog = page.locator('#gallery-lightbox');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-lightbox-counter]')).toHaveText('01 / 12');
  await expect(dialog.locator('[data-lightbox-caption]')).toHaveText(
    'Master desktop — search results, live playback and Up next',
  );
  await page.keyboard.press('ArrowRight');
  await expect(dialog.locator('[data-lightbox-counter]')).toHaveText('02 / 12');
  await expect(dialog.locator('[data-lightbox-caption]')).toHaveText(
    'Party TV screen — live playback, lyrics and Up next',
  );
  await page.keyboard.press('ArrowRight');
  await expect(dialog.locator('[data-lightbox-counter]')).toHaveText('03 / 12');
  await expect(dialog.locator('[data-lightbox-caption]')).toHaveText('Guest search on mobile (retina)');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.locator('[data-lightbox-counter]')).toHaveText('01 / 12');
  await dialog.getByRole('button', { name: 'Close image viewer' }).click();
  await expect(dialog).toBeHidden();
});

test('Party Player gallery and press kit use the v0.1.0 release visual pack', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/party-player/');
  const tag = await page.locator('[data-release-tag]').getAttribute('data-release-tag');

  const gallery = page.locator('#gallery');
  await expect(gallery).toContainText(`Release ${tag}`);
  await expect(gallery).not.toContainText('Linux arm64');
  await expect(gallery).toContainText(
    `Screenshots captured from Party Player ${tag} release build.`,
  );
  await expect(gallery).not.toContainText('development build');
  await expect(gallery.locator('.gallery-trigger')).toHaveCount(12);
  await expect(gallery.locator('.gallery-trigger img')).toHaveCount(12);
  await expect(gallery).toContainText('More screenshots');
  await expect(gallery).toContainText('Master desktop — search results, live playback and Up next');
  await expect(gallery).toContainText('Party screen on mobile (retina)');
  expect(await gallery.innerHTML()).not.toMatch(/04-party-screen|02-guest-search|03-guest-now-playing/);

  // The three app modes (Master, Party/TV screen, Guest) are featured full-width first,
  // and the nine remaining visuals are small thumbnails.
  const featured = gallery.locator('[data-featured-visual]');
  await expect(featured).toHaveCount(3);
  await expect(gallery.locator('[data-gallery-thumb]')).toHaveCount(9);
  const featuredWidths = await featured.locator('.gallery-trigger').evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect().width),
  );
  const thumbWidth = await gallery
    .locator('[data-gallery-thumb] .gallery-trigger')
    .first()
    .evaluate((node) => node.getBoundingClientRect().width);
  expect(featuredWidths.every((width) => width > thumbWidth * 2)).toBe(true);
  const featuredLabels = await featured
    .locator('.label-mono')
    .evaluateAll((nodes) => nodes.map((node) => (node.textContent ?? '').trim()));
  expect(featuredLabels).toEqual(['Master', 'Party / TV screen', 'Guest']);
  const featuredAlts = await featured
    .locator('.gallery-trigger img')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('alt') ?? ''));
  expect(featuredAlts[0]).toContain('Master desktop app');
  expect(featuredAlts[1]).toContain('read-only party screen');
  expect(featuredAlts[2]).toContain('guest search');

  await page.goto('/press/');
  const visuals = page.locator('main figure');
  await expect(visuals).toHaveCount(12);
  const downloadNames = await page
    .locator('main figure a[download]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('download') ?? ''));
  expect(downloadNames).toHaveLength(12);
  expect(downloadNames.slice(0, 3)).toEqual([
    '01-master-console.webp',
    '11-party-screen.webp',
    '06-guest-search@2x.webp',
  ]);
  for (const name of [
    '01-master-console.webp',
    '11-party-screen.webp',
    '06-guest-search@2x.webp',
    '10-guest-desktop.webp',
    '02-master-now-playing.webp',
    '03-master-settings.webp',
    '07-guest-queue@2x.webp',
    '08-guest-now-playing@2x.webp',
    '09-guest-skip-vote@2x.webp',
    '04-master-mobile.webp',
    '05-master-mobile-queue.webp',
    '12-party-screen-mobile@2x.webp',
  ]) {
    expect(downloadNames).toContain(name);
  }
  for (const oldName of [
    '04-party-screen.webp',
    '02-guest-search.webp',
    '03-guest-now-playing.webp',
  ]) {
    expect(downloadNames).not.toContain(oldName);
  }
  await expect(page.getByRole('link', { name: 'Download visuals (.zip)' })).toHaveAttribute(
    'href',
    '/press/party-player-visuals.zip',
  );
  // Capture provenance stays pinned to the v0.1.0 visual pack.
  await expect(page.locator('main')).toContainText('Captured from Party Player v0.1.0 on Linux arm64');
  // The current release tag is dynamic.
  await expect(page.locator('main')).toContainText(`Party Player ${tag} (released)`);
  await expect(page.locator('main')).toContainText(
    'Every visible invite QR code encodes the public page',
  );
  await expect(page.locator('main')).not.toContainText('development build');
  await expect(page.locator('main')).not.toContainText('04-party-screen.webp');

  // Home roadmap reflects the current release tag too.
  await page.goto('/');
  await expect(page.locator('section#roadmap')).toContainText(`Party Player ${tag}`);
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

  await expect(page.locator('#overview')).toContainText(
    `${tag} is available now for Linux, Windows and Android.`,
  );
  const roadmap = page.locator('section#roadmap');
  await expect(roadmap).toContainText("Releases & what's next");
  await expect(roadmap).toContainText(`${tag} — available now`);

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
  expect(buildCount).toBeGreaterThanOrEqual(8);

  const buildNames = await builds.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('data-build-name') ?? ''),
  );
  const version = tag!.replace(/^v/, '');
  expect(buildNames).not.toContain(`party-player-master-linux-amd64-${tag}`);
  expect(buildNames).not.toContain(`party-player-master-linux-arm64-${tag}`);
  expect(buildNames).toContain(`party-player-master-linux-amd64-${tag}.AppImage`);
  expect(buildNames).toContain(`party-player-master-linux-arm64-${tag}.AppImage`);
  const windowsNames = await downloads
    .locator('[data-download-group][data-platform="windows"] [data-build-name]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-build-name') ?? ''));
  expect(windowsNames).toHaveLength(2);
  expect(windowsNames.some((name) => /^party-player-master-windows-x64-v[\d.]+(-setup)?\.exe$/.test(name))).toBe(true);
  expect(windowsNames.some((name) => /^party-player-master-windows-arm64-v[\d.]+(-setup)?\.exe$/.test(name))).toBe(true);
  expect(buildNames).toContain(`party-player-master-android-arm64-${tag}.apk`);
  expect(buildNames).toContain(`party-player-master-android-armv7-${tag}.apk`);
  expect(buildNames).toContain(`party-player-master-android-x86_64-${tag}.apk`);
  expect(buildNames).toContain(`party-player-master-android-x86-${tag}.apk`);
  expect(version.length).toBeGreaterThan(0);

  const linuxGroup = downloads.locator('[data-download-group][data-platform="linux"]');
  await expect(linuxGroup.locator('[data-build-name]')).toHaveCount(2);
  await expect(downloads.getByText('Recommended', { exact: true })).toHaveCount(0);
  await expect(linuxGroup).toContainText('Portable AppImage');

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

test('downloads detect the CPU architecture and highlight the best build', async ({
  browser,
}) => {
  const cases = [
    {
      name: 'Linux x64',
      userAgent:
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      platform: 'Linux x86_64',
      hints: { architecture: 'x86', bitness: '64', platform: 'Linux', mobile: false },
      expectedPlatform: 'linux',
      expectedArch: 'amd64',
      detected: 'Detected: Linux · Intel / AMD (64-bit)',
      platformLabel: 'Linux',
      archLabel: 'Intel / AMD (64-bit)',
      href: (tag: string) =>
        `https://github.com/oopen/party-player/releases/download/${tag}/party-player-master-linux-amd64-${tag}.AppImage`,
    },
    {
      name: 'Windows ARM64',
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      platform: 'Win32',
      hints: { architecture: 'arm', bitness: '64', platform: 'Windows', mobile: false },
      expectedPlatform: 'windows',
      expectedArch: 'arm64',
      detected: 'Detected: Windows · Windows on ARM',
      platformLabel: 'Windows',
      archLabel: 'Windows on ARM',
      href: null,
    },
    {
      name: 'Android ARM64',
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      platform: 'Linux armv8l',
      hints: { architecture: 'arm', bitness: '64', platform: 'Android', mobile: true },
      expectedPlatform: 'android',
      expectedArch: 'arm64-v8a',
      detected: 'Detected: Android · Most modern phones',
      platformLabel: 'Android',
      archLabel: 'Most modern phones',
      href: (tag: string) =>
        `https://github.com/oopen/party-player/releases/download/${tag}/party-player-master-android-arm64-${tag}.apk`,
    },
    {
      name: 'Android x86_64',
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      platform: 'Linux x86_64',
      hints: { architecture: 'x86', bitness: '64', platform: 'Android', mobile: true },
      expectedPlatform: 'android',
      expectedArch: 'x86_64',
      detected: 'Detected: Android · 64-bit emulators',
      platformLabel: 'Android',
      archLabel: '64-bit emulators',
      href: (tag: string) =>
        `https://github.com/oopen/party-player/releases/download/${tag}/party-player-master-android-x86_64-${tag}.apk`,
    },
  ];

  for (const item of cases) {
    const context = await browser.newContext({ userAgent: item.userAgent });
    await context.addInitScript(
      ({ hints, platform }) => {
        Object.defineProperty(navigator, 'platform', { configurable: true, get: () => platform });
        Object.defineProperty(navigator, 'userAgentData', {
          configurable: true,
          value: {
            platform: hints.platform,
            mobile: hints.mobile,
            getHighEntropyValues: async () => ({ ...hints }),
          },
        });
      },
      { hints: item.hints, platform: item.platform },
    );
    const page = await context.newPage();
    await page.goto('/apps/party-player/');
    const tag = await page.locator('[data-release-tag]').getAttribute('data-release-tag');
    const downloads = page.locator('#downloads');
    const visibleGroup = downloads.locator('[data-download-group]:visible');

    await expect(
      downloads.getByRole('button', { name: item.platformLabel, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(visibleGroup).toHaveCount(1);
    await expect(visibleGroup).toHaveAttribute('data-platform', item.expectedPlatform);
    await expect(downloads.locator('[data-download-detected]')).toHaveText(item.detected);

    const bestRows = visibleGroup.locator('[data-build-arch]');
    const bestRow = visibleGroup.locator('[data-build-arch="' + item.expectedArch + '"]');
    await expect(bestRow).toHaveCount(1);
    await expect(bestRow).toHaveClass(/download-build-best/);
    await expect(bestRows.first()).toHaveAttribute('data-build-arch', item.expectedArch);
    await expect(visibleGroup.locator('[data-best-match-badge]:visible')).toHaveCount(1);
    await expect(bestRow.locator('[data-best-match-badge]')).toBeVisible();

    const suggested = downloads.locator('[data-suggested-download]');
    await expect(suggested).toBeVisible();
    await expect(suggested).toContainText(`Download for ${item.platformLabel}`);
    await expect(suggested).toHaveAttribute(
      'aria-label',
      `Download for ${item.platformLabel} — ${item.archLabel}`,
    );
    if (item.href) {
      await expect(suggested).toHaveAttribute('href', item.href(tag!));
    } else {
      await expect(suggested).toHaveAttribute(
        'href',
        new RegExp(`/releases/download/${tag}/party-player-master-windows-arm64-.*\\.exe$`),
      );
    }

    await downloads.getByRole('button', { name: 'All platforms' }).click();
    await expect(downloads.locator('[data-download-group]:visible')).toHaveCount(3);
    await expect(suggested).toBeVisible();
    await expect(downloads.locator('[data-download-detected]')).toBeVisible();
    await expect(downloads.locator('[data-best-match-badge]:visible')).toHaveCount(1);
    await context.close();
  }

  // Apple Silicon macOS: no build yet, all platforms are shown with a clear notice.
  const mac = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  });
  await mac.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgentData', {
      configurable: true,
      value: {
        platform: 'macOS',
        mobile: false,
        getHighEntropyValues: async () => ({
          architecture: 'arm',
          bitness: '64',
          platform: 'macOS',
          mobile: false,
        }),
      },
    });
  });
  const macPage = await mac.newPage();
  await macPage.goto('/apps/party-player/');
  const macDownloads = macPage.locator('#downloads');
  await expect(macDownloads.locator('[data-download-group]:visible')).toHaveCount(3);
  await expect(macDownloads.locator('[data-download-detected]')).toContainText(
    'Apple Silicon detected — Apple platforms are not available yet',
  );
  await expect(macDownloads.locator('[data-suggested-download]')).toBeHidden();
  await mac.close();
});

test('downloads fall back to WebGL when ARM64 user agents are frozen to x86_64', async ({
  browser,
}) => {
  const cases = [
    {
      name: 'Linux ARM64 with frozen x86_64 UA',
      userAgent:
        'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
      platform: 'Linux x86_64',
      renderer: 'Mesa Adreno (TM) 740 (0xFFFFFFFFFFF)',
      expectedPlatform: 'linux',
      expectedArch: 'arm64',
      detected: 'Detected: Linux · ARM64 (Raspberry Pi, ARM laptops)',
      platformLabel: 'Linux',
      archLabel: 'ARM64 (Raspberry Pi, ARM laptops)',
      href: (tag: string) =>
        `https://github.com/oopen/party-player/releases/download/${tag}/party-player-master-linux-arm64-${tag}.AppImage`,
    },
    {
      name: 'Windows ARM64 with frozen Win64 UA',
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      platform: 'Win32',
      renderer: 'ANGLE (Qualcomm, Adreno (TM) 8cx Gen 3, OpenGL ES 3.2)',
      expectedPlatform: 'windows',
      expectedArch: 'arm64',
      detected: 'Detected: Windows · Windows on ARM',
      platformLabel: 'Windows',
      archLabel: 'Windows on ARM',
      href: null,
    },
    {
      name: 'Linux x64 with Intel GPU',
      userAgent:
        'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
      platform: 'Linux x86_64',
      renderer: 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 620, OpenGL 4.6)',
      expectedPlatform: 'linux',
      expectedArch: 'amd64',
      detected: 'Detected: Linux · Intel / AMD (64-bit)',
      platformLabel: 'Linux',
      archLabel: 'Intel / AMD (64-bit)',
      href: (tag: string) =>
        `https://github.com/oopen/party-player/releases/download/${tag}/party-player-master-linux-amd64-${tag}.AppImage`,
    },
  ];

  for (const item of cases) {
    const firefox = /Firefox\//.test(item.userAgent);
    const context = await browser.newContext({ userAgent: item.userAgent });
    await context.addInitScript(
      ({ platform, renderer, firefox }) => {
        Object.defineProperty(navigator, 'platform', { configurable: true, get: () => platform });
        Object.defineProperty(navigator, 'userAgentData', {
          configurable: true,
          value: undefined,
        });
        const debugCalls: string[] = [];
        (window as unknown as { __webglDebugCalls: string[] }).__webglDebugCalls = debugCalls;
        const originalGetContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (
          this: HTMLCanvasElement,
          type: string,
          ...args: unknown[]
        ) {
          if (type === 'webgl' || type === 'experimental-webgl') {
            return {
              getExtension: (name: string) => {
                if (name === 'WEBGL_debug_renderer_info') {
                  debugCalls.push(name);
                  return { UNMASKED_RENDERER_WEBGL: 0x9246 };
                }
                return null;
              },
              getParameter: (param: number) => {
                if (param === 0x1f01) return firefox ? renderer : 'WebKit WebGL';
                return renderer;
              },
            };
          }
          return originalGetContext.apply(
            this,
            [type, ...args] as Parameters<HTMLCanvasElement['getContext']>,
          );
        } as typeof HTMLCanvasElement.prototype.getContext;
      },
      { platform: item.platform, renderer: item.renderer, firefox },
    );
    const page = await context.newPage();
    const consoleMessages: string[] = [];
    page.on('console', (message) => consoleMessages.push(message.text()));
    await page.goto('/apps/party-player/');
    const tag = await page.locator('[data-release-tag]').getAttribute('data-release-tag');
    const downloads = page.locator('#downloads');
    const visibleGroup = downloads.locator('[data-download-group]:visible');

    await expect(visibleGroup).toHaveCount(1);
    await expect(visibleGroup).toHaveAttribute('data-platform', item.expectedPlatform);
    await expect(downloads.locator('[data-download-detected]')).toHaveText(item.detected);
    const bestRow = visibleGroup.locator(`[data-build-arch="${item.expectedArch}"]`);
    await expect(bestRow).toHaveClass(/download-build-best/);
    await expect(bestRow.locator('[data-best-match-badge]')).toBeVisible();
    await expect(visibleGroup.locator('[data-build-arch]').first()).toHaveAttribute(
      'data-build-arch',
      item.expectedArch,
    );

    const suggested = downloads.locator('[data-suggested-download]');
    await expect(suggested).toBeVisible();
    await expect(suggested).toContainText(`Download for ${item.platformLabel}`);
    await expect(suggested).toHaveAttribute(
      'aria-label',
      `Download for ${item.platformLabel} — ${item.archLabel}`,
    );
    if (item.href) {
      await expect(suggested).toHaveAttribute('href', item.href(tag!));
    } else {
      await expect(suggested).toHaveAttribute(
        'href',
        new RegExp(`/releases/download/${tag}/party-player-master-windows-arm64-.*\\.exe$`),
      );
    }

    const debugCalls = await page.evaluate(
      () => (window as unknown as { __webglDebugCalls: string[] }).__webglDebugCalls,
    );
    if (firefox) {
      // Firefox exposes the renderer through RENDERER; the deprecated extension must not be called.
      expect(debugCalls).toEqual([]);
    } else {
      expect(debugCalls).toContain('WEBGL_debug_renderer_info');
    }
    expect(
      consoleMessages.some((message) => message.includes('WEBGL_debug_renderer_info')),
    ).toBe(false);
    await context.close();
  }

  // No reliable architecture signal: keep platform filtering but never guess x64.
  const unknown = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  });
  await unknown.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { configurable: true, get: () => 'Win32' });
    Object.defineProperty(navigator, 'userAgentData', {
      configurable: true,
      value: undefined,
    });
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type === 'webgl' || type === 'experimental-webgl') {
        return {
          getExtension: () => null,
          getParameter: () => '',
        };
      }
      return originalGetContext.apply(
        this,
        [type, ...args] as Parameters<HTMLCanvasElement['getContext']>,
      );
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  const unknownPage = await unknown.newPage();
  await unknownPage.goto('/apps/party-player/');
  const unknownDownloads = unknownPage.locator('#downloads');
  await expect(
    unknownDownloads.getByRole('button', { name: 'Windows', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(unknownDownloads.locator('[data-download-detected]')).toHaveText(
    'Detected: Windows',
  );
  await expect(unknownDownloads.locator('[data-best-match-badge]:visible')).toHaveCount(0);
  await expect(unknownDownloads.locator('[data-suggested-download]')).toBeHidden();
  await unknown.close();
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

  const targets = developers.locator('[data-release-targets] li');
  const targetCount = await targets.count();
  expect(targetCount).toBeGreaterThanOrEqual(10);
  const targetLinks = developers.locator('[data-release-targets] a[data-dev-target]');
  await expect(targetLinks).toHaveCount(targetCount);
  const targetHrefs = await targetLinks.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('href') ?? ''),
  );
  expect(new Set(targetHrefs).size).toBe(targetCount);
  for (const href of targetHrefs) expect(href.startsWith(baseDownload)).toBe(true);
  await expect(
    developers.locator(`a[data-dev-target="party-player-master-linux-amd64-${tag}"]`),
  ).toHaveAttribute('href', `${baseDownload}/party-player-master-linux-amd64-${tag}`);
  await expect(
    developers.locator(`a[data-dev-target="party-player-master-linux-arm64-${tag}"]`),
  ).toHaveAttribute('href', `${baseDownload}/party-player-master-linux-arm64-${tag}`);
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

test('SEO meta tags, Open Graph and structured data are complete', async ({ page, request }) => {
  const meta = (name: string, attr = 'name') =>
    page.locator(`meta[${attr}="${name}"]`).getAttribute('content');

  // Home
  await page.goto('/');
  expect(await page.title()).toBe('oOpen — Open-source apps, built together');
  expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
    'https://oopen.github.io/',
  );
  expect(await meta('description')).toContain('Party Player');
  expect(await meta('robots')).toBe('index,follow,max-image-preview:large');
  expect(await meta('og:type', 'property')).toBe('website');
  expect(await meta('og:image', 'property')).toBe('https://oopen.github.io/og.png');
  expect(await meta('og:image:type', 'property')).toBe('image/png');
  expect(await meta('og:image:width', 'property')).toBe('1200');
  expect(await meta('og:image:height', 'property')).toBe('630');
  expect(await meta('og:image:alt', 'property')).toContain('oOpen');
  expect(await meta('og:url', 'property')).toBe('https://oopen.github.io/');
  expect(await meta('twitter:card')).toBe('summary_large_image');
  expect(await meta('twitter:image:alt')).toContain('oOpen');
  expect(await page.locator('link[rel="sitemap"]').getAttribute('href')).toBe(
    '/sitemap-index.xml',
  );
  const homeGraph = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .evaluate((node) => {
      const parsed = JSON.parse(node.textContent ?? '{}') as {
        '@graph': Array<Record<string, unknown>>;
      };
      return parsed['@graph'];
    });
  const types = homeGraph.map((item) => item['@type']);
  expect(types).toEqual(expect.arrayContaining(['WebSite', 'Person', 'WebPage']));
  expect(homeGraph.find((item) => item['@type'] === 'Person')?.jobTitle).toBe(
    'Independent developer',
  );

  // App page
  await page.goto('/apps/party-player/');
  expect(await page.title()).toBe('Party Player — open-source party music player — oOpen');
  expect(await meta('description')).toContain('shared party jukebox');
  expect((await meta('description'))!.length).toBeLessThanOrEqual(170);
  expect(await meta('og:image', 'property')).toBe(
    'https://oopen.github.io/og/party-player.png',
  );
  expect(await meta('og:image:alt', 'property')).toContain('Party Player');
  expect(await meta('twitter:image:alt')).toContain('Party Player');
  const appSchema = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .evaluate((node) => {
      const parsed = JSON.parse(node.textContent ?? '{}') as {
        '@graph': Array<Record<string, unknown>>;
      };
      return parsed['@graph'].find((item) => item['@type'] === 'SoftwareApplication');
    });
  expect(Array.isArray(appSchema?.screenshot)).toBe(true);
  expect((appSchema?.screenshot as string[]).length).toBeGreaterThanOrEqual(4);
  expect((appSchema?.featureList as string[]).length).toBe(8);
  expect(String(appSchema?.license)).toBe(
    'https://github.com/oopen/party-player/blob/main/LICENSE',
  );
  expect(appSchema?.sameAs).toEqual(['https://github.com/oopen/party-player']);
  expect(appSchema?.dateModified).toBeTruthy();

  // Apps index
  await page.goto('/apps/');
  expect(await page.title()).toBe('Open-source apps — oOpen');
  expect(await meta('og:image', 'property')).toBe('https://oopen.github.io/og/apps.png');
  const appsGraph = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .evaluate((node) => {
      const parsed = JSON.parse(node.textContent ?? '{}') as {
        '@graph': Array<Record<string, unknown>>;
      };
      return parsed['@graph'];
    });
  expect(appsGraph.some((item) => item['@type'] === 'CollectionPage')).toBe(true);
  const itemList = appsGraph.find((item) => item['@type'] === 'ItemList');
  expect(JSON.stringify(itemList)).toContain('/apps/party-player/');

  // Devlog article
  await page.goto('/devlog/2026-12-27-party-player-visual-pack/');
  expect(await meta('og:type', 'property')).toBe('article');
  expect(await meta('og:image', 'property')).toBe(
    'https://oopen.github.io/og/devlog-2026-12-27-party-player-visual-pack.png',
  );
  expect(await meta('og:image:alt', 'property')).toContain('Party Player');
  expect(await meta('article:published_time', 'property')).toBe(
    '2026-12-27T00:00:00.000Z',
  );
  expect(await meta('article:section', 'property')).toBe('Devlog');
  expect(await meta('article:author', 'property')).toBe('oOpen');
  expect(await page.locator('meta[property="article:tag"]').count()).toBe(2);
  const postSchema = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .evaluate((node) => {
      const parsed = JSON.parse(node.textContent ?? '{}') as {
        '@graph': Array<Record<string, unknown>>;
      };
      return parsed['@graph'].find((item) => item['@type'] === 'BlogPosting');
    });
  expect(String(postSchema?.image)).toContain('/og/devlog-2026-12-27-party-player-visual-pack.png');
  expect(typeof postSchema?.wordCount).toBe('number');
  expect(
    (postSchema?.author as { '@type'?: string } | undefined)?.['@type'],
  ).toBe('Person');

  // 404
  const notFound = await request.get('/404.html');
  const notFoundHtml = await notFound.text();
  expect(notFoundHtml).toContain('<meta name="robots" content="noindex">');
  expect(notFoundHtml).not.toContain('rel="canonical"');

  // Sitemap lastmod values
  const sitemapIndex = await request.get('/sitemap-index.xml');
  expect(sitemapIndex.status()).toBe(200);
  const sitemap = await request.get('/sitemap-0.xml');
  const sitemapXml = await sitemap.text();
  expect(sitemapXml).toMatch(
    /<loc>https:\/\/oopen\.github\.io\/apps\/party-player\/<\/loc><lastmod>2026-12-28/,
  );
  expect(sitemapXml).toMatch(
    /<loc>https:\/\/oopen\.github\.io\/devlog\/2026-12-26-welcome-to-oopen\/<\/loc><lastmod>2026-12-26/,
  );
});

const metricsUrl =
  'https://raw.githubusercontent.com/oopen/oopen.github.io/metrics/metrics/downloads.json';

const mockMetricsData = {
  schema_version: 1,
  app: 'party-player',
  updated_at: '2027-01-03T04:17:00.000Z',
  latest: {
    total: 130,
    platforms: { linux: 70, windows: 40, android: 20 },
    releases: [
      {
        tag: 'v0.2.2',
        publishedAt: '2026-12-28T03:14:08Z',
        htmlUrl: 'https://github.com/oopen/party-player/releases/tag/v0.2.2',
        total: 100,
        platforms: { linux: 50, windows: 30, android: 20 },
        assets: [
          {
            name: 'party-player-master-linux-amd64-v0.2.2.AppImage',
            platform: 'linux',
            arch: 'amd64',
            downloads: 50,
          },
          {
            name: 'party-player-master-windows-x64-v0.2.2-setup.exe',
            platform: 'windows',
            arch: 'x64',
            downloads: 30,
          },
          {
            name: 'party-player-master-android-arm64-v0.2.2.apk',
            platform: 'android',
            arch: 'arm64-v8a',
            downloads: 20,
          },
        ],
      },
      {
        tag: 'v0.2.1',
        publishedAt: '2026-12-20T12:00:00Z',
        htmlUrl: 'https://github.com/oopen/party-player/releases/tag/v0.2.1',
        total: 30,
        platforms: { linux: 20, windows: 10, android: 0 },
        assets: [
          {
            name: 'party-player-master-linux-arm64-v0.2.1.AppImage',
            platform: 'linux',
            arch: 'arm64',
            downloads: 20,
          },
          {
            name: 'party-player-master-windows-arm64-v0.2.1-setup.exe',
            platform: 'windows',
            arch: 'arm64',
            downloads: 10,
          },
        ],
      },
    ],
  },
  snapshots: [
    { date: '2027-01-01', total: 80 },
    { date: '2027-01-02', total: 100 },
    { date: '2027-01-03', total: 130 },
  ],
};

const mockMetricsV2 = {
  schema_version: 2,
  updated_at: '2027-01-03T04:17:00.000Z',
  apps: {
    'party-player': {
      repo: 'oopen/party-player',
      updated_at: mockMetricsData.updated_at,
      latest: mockMetricsData.latest,
      snapshots: mockMetricsData.snapshots,
    },
    'other-app': {
      repo: 'oopen/other-app',
      updated_at: '2027-01-03T04:17:00.000Z',
      latest: {
        total: 999,
        platforms: { linux: 999, windows: 0, android: 0 },
        releases: [
          {
            tag: 'v9.9.9',
            publishedAt: '2027-01-01T00:00:00Z',
            htmlUrl: 'https://example.test/other-app',
            total: 999,
            platforms: { linux: 999, windows: 0, android: 0 },
            assets: [
              {
                name: 'other-app-master-linux-amd64-v9.9.9.AppImage',
                platform: 'linux',
                arch: 'amd64',
                downloads: 999,
              },
            ],
          },
        ],
      },
      snapshots: [{ date: '2027-01-01', total: 999 }],
    },
  },
};

test('download stats page aggregates metrics snapshot data and history', async ({ page }) => {
  let apiCalls = 0;
  await page.route('https://api.github.com/**', (route) => {
    apiCalls += 1;
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
  });
  await page.route(`${metricsUrl}*`, (route) => route.fulfill({ json: mockMetricsV2 }));

  await page.goto('/apps/party-player/stats/');
  const content = page.locator('[data-stats-content]');
  await expect(content).toBeVisible();
  await expect(page.locator('[data-stats-loading]')).toBeHidden();
  expect(apiCalls).toBe(0);
  await expect(page.locator('[data-stats-updated]')).toContainText(
    'Snapshot Jan 3, 04:17 UTC · refreshed at',
  );

  // The HTML is rendered without baked-in stats: data comes from the metrics JSON at render time.
  const rawHtml = await (await page.request.get('/apps/party-player/stats/')).text();
  expect(rawHtml).toContain('data-stats-total');
  expect(rawHtml).not.toContain('>130<');
  expect(rawHtml).not.toContain('party-player-master-linux-amd64-v0.2.2.AppImage');

  await expect(page.locator('[data-stats-total]')).toHaveText('130');
  await expect(page.locator('[data-releases-body]')).not.toContainText('999');
  await expect(page.locator('[data-stats-since]')).toContainText('2 releases');
  await expect(page.locator('[data-stats-latest-tag]')).toHaveText('v0.2.2');
  await expect(page.locator('[data-stats-latest-downloads]')).toHaveText('100');
  await expect(page.locator('[data-stats-latest-share]')).toHaveText('77%');

  await expect(page.locator('[data-platform-count="linux"]')).toHaveText('70');
  await expect(page.locator('[data-platform-count="windows"]')).toHaveText('40');
  await expect(page.locator('[data-platform-count="android"]')).toHaveText('20');
  await expect(page.locator('[data-platform-share="linux"]')).toHaveText('54%');
  await expect(page.locator('[data-platform-bar="linux"]')).toHaveAttribute(
    'style',
    /width: 54%/,
  );

  await expect(page.locator('[data-trend-content]')).toBeVisible();
  await expect(page.locator('[data-trend-summary]')).toContainText('+50 in last 2 days');
  await expect(page.locator('[data-trend-chart] > div')).toHaveCount(2);
  await expect(page.locator('[data-trend-table] tr')).toHaveCount(2);

  const rows = page.locator('[data-releases-body] tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('v0.2.2');
  await expect(rows.first()).toContainText('Latest');
  await expect(page.locator('[data-release-platform="v0.2.2:linux"]')).toHaveText('50');
  await expect(page.locator('[data-release-platform="v0.2.2:windows"]')).toHaveText('30');
  await expect(page.locator('[data-release-platform="v0.2.2:android"]')).toHaveText('20');

  const assets = page.locator('[data-assets-list]');
  await expect(assets).toContainText('party-player-master-linux-amd64-v0.2.2.AppImage');
  await expect(assets).not.toContainText('SHA256SUMS');
  await expect(assets).not.toContainText('.sig');
  expect(apiCalls).toBe(0);
});

test('download stats page handles metrics fetch failures gracefully', async ({ page }) => {
  await page.route(`${metricsUrl}*`, (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }),
  );

  await page.goto('/apps/party-player/stats/');
  await expect(page.locator('[data-stats-error]')).toBeVisible();
  await expect(page.locator('[data-stats-error]')).toContainText(
    'GitHub stats are temporarily unavailable',
  );
  await expect(page.locator('[data-stats-content]')).toBeHidden();
  await expect(page.locator('[data-stats-loading]')).toBeHidden();
});

test('download stats refresh reloads the metrics snapshot dynamically', async ({ page }) => {
  let extra = 0;
  await page.route(`${metricsUrl}*`, (route) => {
    const data = structuredClone(mockMetricsV2);
    const app = data.apps['party-player'];
    app.snapshots = [];
    if (extra > 0) {
      app.latest.total += extra;
      app.latest.platforms.linux += extra;
      app.latest.releases[0].total += extra;
      app.latest.releases[0].platforms.linux += extra;
      app.latest.releases[0].assets[0].downloads += extra;
    }
    return route.fulfill({ json: data });
  });

  await page.goto('/apps/party-player/stats/');
  await expect(page.locator('[data-stats-total]')).toHaveText('130');
  await expect(page.locator('[data-trend-empty]')).toBeVisible();

  extra = 23;
  await page.locator('[data-stats-refresh]').click();
  await expect(page.locator('[data-stats-total]')).toHaveText('153');
  await expect(page.locator('[data-trend-content]')).toBeHidden();
});

test('legacy /stats/ URL redirects to the Party Player stats page', async ({ page }) => {
  await page.route(`${metricsUrl}*`, (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
  );
  await page.goto('/stats/');
  await page.waitForURL('**/apps/party-player/stats/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Download stats');
});

test('app page shows grand total downloads and a lazy-loaded stats summary', async ({
  page,
}) => {
  let metricsRequests = 0;
  await page.route(`${metricsUrl}*`, (route) => {
    metricsRequests += 1;
    return route.fulfill({ json: mockMetricsV2 });
  });
  await page.goto('/apps/party-player/');

  // Grand total in the hero and in the Downloads section.
  const totalLink = page.locator('[data-app-total-link]');
  await expect(totalLink).toBeVisible();
  await expect(totalLink).toContainText('130 downloads');
  await expect(totalLink).toHaveAttribute('href', '/apps/party-player/stats/');
  const downloadsTotal = page.locator('[data-downloads-total]');
  await expect(downloadsTotal).toBeVisible();
  await expect(downloadsTotal).toContainText('130 downloads so far');
  await expect(downloadsTotal.getByRole('link', { name: 'View stats' })).toHaveAttribute(
    'href',
    '/apps/party-player/stats/',
  );
  expect(metricsRequests).toBe(1);

  // The For developers summary is lazy-loaded, but reuses the shared fetch (no extra request).
  const summary = page.locator('[data-download-stats-summary]');
  await expect(summary).toBeVisible();
  await summary.scrollIntoViewIfNeeded();
  await expect(summary.locator('[data-stats-summary-content]')).toBeVisible();
  expect(metricsRequests).toBe(1);
  await expect(summary.locator('[data-stats-summary-total]')).toHaveText('130');
  await expect(summary.locator('[data-stats-summary-tag]')).toHaveText('v0.2.2');
  await expect(summary.locator('[data-stats-summary-platforms]')).toContainText('Linux 70');
  await expect(summary.getByRole('link', { name: 'Detailed stats' })).toHaveAttribute(
    'href',
    '/apps/party-player/stats/',
  );
});

test('app page hides download totals when metrics are unavailable', async ({ page }) => {
  await page.route(`${metricsUrl}*`, (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
  );
  await page.goto('/apps/party-player/');
  await expect(page.locator('[data-app-total-link]')).toBeHidden();
  await expect(page.locator('[data-downloads-total]')).toBeHidden();
});

test('download metrics still support legacy v1 payloads', async ({ page }) => {
  await page.route(`${metricsUrl}*`, (route) => route.fulfill({ json: mockMetricsData }));
  await page.goto('/apps/party-player/stats/');
  await expect(page.locator('[data-stats-total]')).toHaveText('130');
});

test('download clicks emit GoatCounter events', async ({ browser }) => {
  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgentData', {
      configurable: true,
      value: {
        platform: 'Linux',
        mobile: false,
        brands: [],
        getHighEntropyValues: async () => ({
          architecture: 'x86',
          bitness: '64',
          platform: 'Linux',
          mobile: false,
        }),
      },
    });
    (window as unknown as { __goatEvents: unknown[] }).__goatEvents = [];
    (window as unknown as { goatcounter?: unknown }).goatcounter = {
      count: (options: unknown) =>
        (window as unknown as { __goatEvents: unknown[] }).__goatEvents.push(options),
    };
  });
  const page = await context.newPage();
  await page.goto('/apps/party-player/');
  const downloads = page.locator('#downloads');
  const suggested = downloads.locator('[data-suggested-download]');
  await expect(suggested).toBeVisible();
  await suggested.evaluate((el) => el.addEventListener('click', (event) => event.preventDefault()));
  await suggested.click();

  let events = await page.evaluate(
    () => (window as unknown as { __goatEvents: Array<Record<string, unknown>> }).__goatEvents,
  );
  expect(events).toEqual([
    {
      path: 'download/party-player/linux/amd64',
      title: 'Party Player download — linux/amd64',
      event: true,
    },
  ]);

  const buildLink = downloads.locator('[data-download-group] a[data-download-platform]').first();
  await buildLink.evaluate((el) => el.addEventListener('click', (event) => event.preventDefault()));
  await buildLink.click();
  events = await page.evaluate(
    () => (window as unknown as { __goatEvents: Array<Record<string, unknown>> }).__goatEvents,
  );
  expect(events).toHaveLength(2);
  expect(events[1]).toMatchObject({
    path: 'download/party-player/linux/amd64',
    event: true,
  });
  await context.close();
});

test('sections and cards include decorative SVG icons', async ({ page }) => {
  await page.goto('/apps/party-player/');
  await expect(page.locator('#overview .icon-chip')).toHaveCount(1);
  await expect(page.locator('#features .icon-chip')).toHaveCount(9);
  await expect(page.locator('#how-it-works .icon-chip')).toHaveCount(4);
  await expect(page.locator('#downloads [data-download-group] .icon-chip')).toHaveCount(3);
  await expect(page.locator('#gallery [data-featured-visual] .label-mono svg')).toHaveCount(3);
  await expect(page.locator('#roadmap .icon-chip')).toHaveCount(4);
  await expect(page.locator('#developers .icon-chip')).toHaveCount(1);
  expect(await page.locator('.icon-chip[aria-hidden="true"]').count()).toBeGreaterThan(10);

  await page.goto('/');
  await expect(page.locator('#apps .icon-chip')).toHaveCount(1);
  await expect(page.locator('#community .icon-chip')).toHaveCount(1);
  await expect(page.locator('#roadmap .icon-chip')).toHaveCount(5);
  await expect(page.locator('#devlog .icon-chip')).toHaveCount(1);

  await page.goto('/press/');
  await expect(page.locator('main section .icon-chip')).toHaveCount(3);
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
