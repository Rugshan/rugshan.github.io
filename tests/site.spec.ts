import { test, expect } from '@playwright/test';

test('loads without script errors or missing files', async ({ page, baseURL }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`script error: ${error.message}`));
  page.on('response', (response) => {
    if (response.url().startsWith(baseURL!) && response.status() >= 400) {
      problems.push(`${response.status()} ${response.url()}`);
    }
  });

  await page.goto('/', { waitUntil: 'load' });
  await expect(page.locator('h1')).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('every image loads', async ({ page }) => {
  await page.goto('/');
  const sources = await page
    .locator('img')
    .evaluateAll((images) => images.map((image) => (image as HTMLImageElement).src));
  expect(sources.length).toBeGreaterThan(0);
  for (const source of new Set(sources)) {
    const response = await page.request.get(source);
    expect(response.ok(), source).toBe(true);
    expect(response.headers()['content-type'], source).toContain('image/');
  }
});

test('in-page links point to a section that exists', async ({ page }) => {
  await page.goto('/');
  const broken = await page.locator('a[href^="#"]').evaluateAll((links) =>
    links
      .map((link) => link.getAttribute('href')!)
      .filter((href) => href === '#' || !document.getElementById(href.slice(1))),
  );
  expect(broken).toEqual([]);
});

test('link previews and icons point to files that exist', async ({ page }) => {
  await page.goto('/');
  const urls = await page
    .locator('meta[property="og:image"], meta[property="twitter:image"], link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="mask-icon"], link[rel="manifest"]')
    .evaluateAll((tags) => tags.map((tag) => tag.getAttribute('content') ?? tag.getAttribute('href')!));
  expect(urls.length).toBeGreaterThan(0);
  for (const url of new Set(urls)) {
    // Ask the local build for the same path, whichever host the tag names.
    const { pathname } = new URL(url, 'https://rugshan.dev');
    const response = await page.request.get(pathname);
    expect(response.status(), url).toBe(200);
  }
});

test('link preview image is on the public site', async ({ page }) => {
  await page.goto('/');
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(image).toMatch(/^https:\/\/rugshan\.dev\//);
});

for (const width of [320, 390, 768, 1280]) {
  test(`does not scroll sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/', { waitUntil: 'load' });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('theme choice is remembered', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).not.toHaveClass(/\bdark\b/);
  await page.getByRole('button', { name: /dark mode/i }).click();
  await expect(html).toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(html).toHaveClass(/\bdark\b/);
});

test('phone menu works from the keyboard', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The menu button only shows on small screens.');
  await page.goto('/');
  const menu = page.locator('#mobile-menu');
  await expect(menu).toBeHidden();
  await page.getByRole('button', { name: /mobile menu/i }).focus();
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(menu.getByRole('link').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
});
