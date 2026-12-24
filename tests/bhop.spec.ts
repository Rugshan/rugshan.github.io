import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { FEEL, createPlayer, horizontalSpeed, step } from '../src/scripts/bhop/physics';
import { COURSE } from '../src/scripts/bhop/course';

const still = { forward: 0, side: 0, jump: false, turn: 0 };
const run = (ticks: number) => {
  const p = createPlayer();
  for (let i = 0; i < ticks; i++) step(p, { ...still, forward: 1 });
  return p;
};

test.describe('bhop movement', () => {
  // These run no browser, so once is enough.
  test.skip(({ isMobile }) => isMobile, 'Runs in the desktop project only');

  test('running tops out at 250 and friction stops you', () => {
    const p = run(300);
    expect(horizontalSpeed(p.vel)).toBeCloseTo(250, 0);
    for (let i = 0; i < FEEL.tickrate; i++) step(p, still);
    expect(horizontalSpeed(p.vel)).toBeLessThan(1);
  });

  test('hopping forward without strafing gains nothing', () => {
    const p = run(300);
    for (let i = 0; i < 1000; i++) step(p, { ...still, forward: 1, jump: true });
    expect(horizontalSpeed(p.vel)).toBeLessThan(252);
  });

  test('strafing and turning together gains speed, with every landing a perfect jump', () => {
    const p = run(300);
    for (let i = 0; i < 1000; i++) {
      const side = Math.floor(i / 60) % 2 ? 1 : -1;
      const v = horizontalSpeed(p.vel), heading = Math.atan2(p.vel.y, p.vel.x);
      const amount = Math.min((FEEL.airaccelerate * FEEL.maxspeed) / FEEL.tickrate, FEEL.airCap);
      const angle = Math.acos(Math.max(-1, Math.min(1, (FEEL.airCap - amount) / Math.max(v, 1))));
      const yaw = side > 0 ? heading + Math.PI / 2 - angle : heading - Math.PI / 2 + angle;
      const turn = -(yaw - p.yaw);
      p.yaw = yaw;
      step(p, { forward: 0, side, jump: true, turn });
    }
    expect(horizontalSpeed(p.vel)).toBeGreaterThan(400);
    expect(p.stats.jumps).toBeGreaterThan(10);
    expect(p.stats.perfect).toBe(p.stats.jumps - 1);
    expect(p.stats.syncTicks / p.stats.airTicks).toBeGreaterThan(0.9);
  });

  test('you stand on platforms, fall off edges and slide along walls', () => {
    const p = createPlayer();
    for (let i = 0; i < 50; i++) step(p, still, FEEL, true, COURSE.boxes);
    expect(p.onGround).toBe(true);
    expect(p.pos.z).toBeCloseTo(0, 1);
    // Walk off the start platform into the first gap.
    for (let i = 0; i < 200; i++) step(p, { ...still, forward: 1 }, FEEL, true, COURSE.boxes);
    expect(p.pos.z).toBeLessThan(-50);

    const wall = [{ min: { x: 100, y: -1000, z: -64 }, max: { x: 164, y: 1000, z: 200 } }, ...COURSE.boxes];
    const q = createPlayer();
    q.yaw = Math.PI / 4; // walk diagonally into the wall
    for (let i = 0; i < 200; i++) {
      step(q, { ...still, forward: 1 }, FEEL, true, wall);
      expect(q.pos.x).toBeLessThanOrEqual(100 - 16 + 0.01);
    }
    expect(q.pos.y).toBeGreaterThan(100);
  });

  test('every gap can be cleared well below top speed', () => {
    const blocks = COURSE.boxes;
    for (let i = 1; i < blocks.length; i++) {
      const [a, b] = [blocks[i - 1], blocks[i]];
      const gap = Math.max(b.min.x - a.max.x, b.min.y - a.max.y, a.min.x - b.max.x, a.min.y - b.max.y);
      expect(gap / 0.75, `gap before platform ${i}`).toBeLessThan(450);
    }
  });
});

async function openBhop(page: Page) {
  await page.getByRole('button', { name: 'Console', exact: true }).click();
  const input = page.getByLabel('Command');
  await input.fill('bhop');
  await input.press('Enter');
  return input;
}

test.describe('the bhop command', () => {
  test('opens the game on a computer and reports back when you quit', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Phones get a message instead');
    const problems: string[] = [];
    const chunks: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('request', (request) => request.url().includes('game') && chunks.push(request.url()));
    await page.goto('/');
    expect(chunks, 'the game loads only when asked for').toEqual([]);

    await page.getByRole('button', { name: 'Console', exact: true }).click();
    const input = page.getByLabel('Command');
    await input.fill('help');
    await input.press('Enter');
    await expect(page.locator('#console-log')).not.toContainText('bhop');

    await input.fill('bhop');
    await input.press('Enter');
    const game = page.getByRole('dialog', { name: 'bhop' });
    await expect(game).toBeVisible();
    await expect(game.getByRole('button', { name: 'Play' })).toBeFocused();
    expect(chunks.length).toBeGreaterThan(0);
    // The course is drawn behind the menu.
    await expect
      .poll(() => game.locator('.bhop-world').evaluate((canvas: HTMLCanvasElement) => {
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
        let inked = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 0) inked++;
        return inked;
      }))
      .toBeGreaterThan(1000);

    // Settings are remembered between visits.
    await game.getByRole('slider', { name: /Mouse sensitivity/ }).fill('3.5');
    await game.getByRole('button', { name: 'Lines' }).click();
    await expect(game.getByRole('button', { name: 'Lines' })).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('Escape');
    await expect(game).toHaveCount(0);
    await expect(page.locator('#console-log')).toContainText('No finish this time.');
    await expect(input).toBeFocused();

    await input.fill('bhop');
    await input.press('Enter');
    await expect(game.getByRole('slider', { name: /Mouse sensitivity/ })).toHaveValue('3.5');
    await expect(game.getByRole('button', { name: 'Lines' })).toHaveAttribute('aria-pressed', 'true');
    await game.getByRole('button', { name: 'Quit' }).click();
    await expect(game).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('tells phone visitors it needs a keyboard and mouse', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Computers get the game');
    await page.goto('/');
    await openBhop(page);
    await expect(page.locator('#console-log')).toContainText('needs a keyboard and mouse');
    await expect(page.getByRole('dialog', { name: 'bhop' })).toHaveCount(0);
  });

  for (const theme of ['light', 'dark']) {
    test(`its menu has no WCAG A or AA violations in ${theme}`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'Phones get a message instead');
      await page.addInitScript((saved) => localStorage.setItem('color-theme', saved), theme);
      await page.goto('/');
      await openBhop(page);
      await expect(page.getByRole('dialog', { name: 'bhop' })).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).include('.bhop').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(' | ')}`)).toEqual([]);
    });
  }
});
