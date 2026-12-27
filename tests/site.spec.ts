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
