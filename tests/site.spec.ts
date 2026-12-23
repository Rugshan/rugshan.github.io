import { readdirSync, readFileSync } from 'node:fs';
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

test('starts dark and remembers the theme choice', async ({ page }) => {
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible();
});

test('every menu link is visible and works from the keyboard', async ({ page }) => {
  await page.goto('/');
  const links = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
  await expect(links).toHaveCount(5);
  for (const link of await links.all()) await expect(link).toBeInViewport({ ratio: 1 });
  await links.last().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#contact')).toBeInViewport();
});

test('redactions open and close from the keyboard', async ({ page }) => {
  await page.goto('/');
  const bar = page.locator('h1 .redaction');
  await expect(bar).toHaveAccessibleName(/withheld/);
  await bar.focus();
  await page.keyboard.press('Enter');
  await expect(bar).toHaveAttribute('aria-expanded', 'true');
  await expect(bar).toHaveAccessibleName('governments');
  await page.keyboard.press('Enter');
  await expect(bar).toHaveAttribute('aria-expanded', 'false');
});

test('the migration demo runs to the end', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Run the two days' }).click();
  await expect(page.locator('#custom-count')).not.toHaveText('600,000 files');
  await expect(page.getByRole('button', { name: 'Run it again' })).toBeEnabled({ timeout: 10_000 });
  await expect(page.locator('#custom-count')).toHaveText('600,000 files');
  await expect(page.locator('#standard-count')).toHaveText('12,000 files');
});

test('the savings calculator adds up', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#say-total')).toHaveText('$178,653');
  await page.getByLabel('Each month').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#say-monthly')).toHaveText('$350');
  await expect(page.locator('#say-total')).toHaveText('$208,428');
});

test('the savings chart grows with the monthly amount', async ({ page }) => {
  await page.goto('/');
  const scale = page.locator('#savings-scale');
  const lastBar = page.locator('#savings-bars > div:not([hidden]) b').last();
  const height = async () => (await lastBar.boundingBox())!.height;
  await page.getByLabel('Each month').focus();
  await expect(scale).toHaveText('$250,000');
  const before = await height();
  await page.keyboard.press('ArrowRight');
  await expect(scale).toHaveText('$250,000');
  expect(await height()).toBeGreaterThan(before);
  await page.keyboard.press('End');
  await expect(scale).toHaveText('$1,000,000');
});

for (const path of ['/', '/404']) {
  test(`the console works on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole('button', { name: 'highlight blue' }).click();
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-accent', 'blue');
    await page.reload();
    await expect(html).toHaveAttribute('data-accent', 'blue');

    await page.getByRole('button', { name: 'Console', exact: true }).click();
    const input = page.getByLabel('Command');
    await expect(input).toBeFocused();
    await input.fill('theme light');
    await input.press('Enter');
    await expect(html).toHaveAttribute('data-theme', 'light');
    // Typed text must be shown as text, never run as HTML.
    await input.fill('<img src=x>');
    await input.press('Enter');
    await expect(page.locator('#console-log img')).toHaveCount(0);
    await expect(page.locator('#console-log')).toContainText('I don’t know');
    await input.press('Escape');
    await expect(page.locator('#console-panel')).toBeHidden();

    const headerButton = page.getByRole('button', { name: 'Open the console' });
    await headerButton.click();
    await expect(input).toBeFocused();
    await expect(headerButton).toHaveAttribute('aria-expanded', 'true');
    await input.press('Escape');
    await expect(headerButton).toBeFocused();
    await expect(headerButton).toHaveAttribute('aria-expanded', 'false');
  });
}

const inkedPixels = (canvas: HTMLCanvasElement) => {
  const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
  return count;
};

test('the portrait is drawn in text, described, and redrawn for the theme', async ({ page }) => {
  await page.goto('/');
  const portrait = page.getByRole('img', { name: 'Rug smiling, drawn in text characters' });
  await expect(portrait).toBeVisible();
  await expect.poll(() => portrait.evaluate(inkedPixels)).toBeGreaterThan(2000);
  const dark = await portrait.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect.poll(() => portrait.evaluate((c: HTMLCanvasElement) => c.toDataURL())).not.toBe(dark);
});

test('the portrait falls back to the photo without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('.portrait canvas')).toBeHidden();
  await expect(page.getByRole('img', { name: 'Rug smiling, wearing glasses and a cream knit shirt' })).toBeVisible();
  await context.close();
});

test('no client is named anywhere in the published pages', async ({ page }) => {
  // Checks the wording only clients would use, without listing the clients in a public file.
  for (const path of ['/', '/404']) {
    const html = await (await page.request.get(path)).text();
    expect(html).not.toMatch(/\b(ministry of|department of|region of|county of|city of|agency of)\b/i);
  }
});

test('photos carry no camera or location data', () => {
  const photos = ['public/images', 'src/assets'].flatMap((folder) =>
    readdirSync(folder)
      .filter((name) => /\.jpe?g$/i.test(name))
      .map((name) => `${folder}/${name}`),
  );
  expect(photos.length).toBeGreaterThan(0);
  expect(photos.filter((photo) => readFileSync(photo).includes('Exif\0\0'))).toEqual([]);
});

test('links to other sites open in a new tab and say so', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('a[href^="http"]');
  expect(await links.count()).toBeGreaterThan(0);
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAccessibleName(/opens in a new tab/);
    await expect(link.locator('svg')).toBeVisible();
  }
});
