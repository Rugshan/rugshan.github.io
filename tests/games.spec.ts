import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { BHOP_FEEL, SURF_FEEL, createPlayer, horizontalSpeed, step, type Player } from '../src/scripts/bhop/physics';
import { BHOP_COURSE, BHOP_PADS, SURF_COURSE, SURF_RAMPS, inside, type Area } from '../src/scripts/bhop/courses';
import { box, ramp } from '../src/scripts/bhop/geometry';

const GAMES = ['bhop', 'surf'] as const;
const still = { forward: 0, side: 0, jump: false, turn: 0 };
const run = (ticks: number) => {
  const p = createPlayer();
  for (let i = 0; i < ticks; i++) step(p, { ...still, forward: 1 });
  return p;
};

test.describe('movement', () => {
  // These run no browser, so once is enough.
  test.skip(({ isMobile }) => isMobile, 'Runs in the desktop project only');

  test('running tops out at 250 and friction stops you', () => {
    const p = run(300);
    expect(horizontalSpeed(p.vel)).toBeCloseTo(250, 0);
    for (let i = 0; i < BHOP_FEEL.tickrate; i++) step(p, still);
    expect(horizontalSpeed(p.vel)).toBeLessThan(1);
  });

  test('hopping forward without strafing gains nothing', () => {
    const p = run(300);
    for (let i = 0; i < 1000; i++) step(p, { ...still, forward: 1, jump: true });
    expect(horizontalSpeed(p.vel)).toBeLessThan(252);
  });

  test('strafing and turning together gains speed, with every landing a perfect jump', () => {
    const s = BHOP_FEEL;
    const p = run(300);
    for (let i = 0; i < 1000; i++) {
      const side = Math.floor(i / 60) % 2 ? 1 : -1;
      const v = horizontalSpeed(p.vel), heading = Math.atan2(p.vel.y, p.vel.x);
      const amount = Math.min((s.airaccelerate * s.maxspeed) / s.tickrate, s.airCap);
      const angle = Math.acos(Math.max(-1, Math.min(1, (s.airCap - amount) / Math.max(v, 1))));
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
    const solids = BHOP_COURSE.solids;
    const p = createPlayer();
    for (let i = 0; i < 50; i++) step(p, still, BHOP_FEEL, true, solids);
    expect(p.onGround).toBe(true);
    expect(p.pos.z).toBeCloseTo(0, 1);
    // Walk off the start platform into the first gap.
    for (let i = 0; i < 200; i++) step(p, { ...still, forward: 1 }, BHOP_FEEL, true, solids);
    expect(p.pos.z).toBeLessThan(-50);

    const walled = [box(100, 164, -1000, 1000, -64, 200), ...solids];
    const q = createPlayer();
    q.yaw = Math.PI / 4; // walk diagonally into the wall
    for (let i = 0; i < 200; i++) {
      step(q, { ...still, forward: 1 }, BHOP_FEEL, true, walled);
      expect(q.pos.x).toBeLessThanOrEqual(100 - 16 + 0.05);
    }
    expect(q.pos.y).toBeGreaterThan(100);
  });

  test('every bhop gap can be cleared well below top speed', () => {
    for (let i = 1; i < BHOP_PADS.length; i++) {
      const [a, b] = [BHOP_PADS[i - 1], BHOP_PADS[i]];
      const gap = Math.max(b.x0 - a.x1, b.y0 - a.y1, a.x0 - b.x1, a.y0 - b.y1);
      expect(gap / 0.75, `gap before platform ${i}`).toBeLessThan(450);
    }
  });

  // A level ramp along x: ridge at z 0, sides dropping 320 over 256 (about 51°).
  const onRamp = (side: number, solids = [ramp(-1e4, 0, 1e4, 0, 0, 0, 256, 320)], seconds = 3) => {
    const p = createPlayer();
    p.pos = { x: 0, y: 220, z: 0 }; // above the +y side, facing +x: strafing right pushes towards -y, into the ramp
    p.vel = { x: 800, y: 0, z: 0 };
    p.onGround = false;
    let surfing = 0, grounded = 0;
    for (let i = 0; i < seconds * SURF_FEEL.tickrate; i++) {
      step(p, { ...still, side }, SURF_FEEL, true, solids);
      if (p.surfing) surfing++;
      if (p.onGround) grounded++;
    }
    return { p, surfing, grounded };
  };

  test('strafing into a surf ramp keeps you on it at speed, and you never stand on it', () => {
    const { p, surfing, grounded } = onRamp(1);
    expect(p.pos.z).toBeGreaterThan(-320);
    expect(surfing).toBeGreaterThan(200);
    expect(grounded).toBe(0);
    expect(horizontalSpeed(p.vel)).toBeGreaterThan(760);
  });

  test('letting go slides you off a ramp, and a downhill ramp speeds you up', () => {
    expect(onRamp(0).p.pos.z).toBeLessThan(-400);
    const downhill = onRamp(1, [ramp(-1e4, 0, 1e4, 0, 1500, -1500, 256, 320)], 4);
    expect(horizontalSpeed(downhill.p.vel)).toBeGreaterThan(1100);
  });

  // A simple bot surfs each stage: it turns to face along the ramp below and strafes towards its ridge.
  function surfTo(spawn: number, goal: Area) {
    const p: Player = createPlayer();
    const s = SURF_COURSE.spawns[spawn];
    p.pos = { x: s.x, y: s.y, z: s.z };
    p.yaw = s.yaw;
    for (let i = 0; i < 40 * SURF_FEEL.tickrate; i++) {
      let side = 0, turn = 0;
      for (const r of SURF_RAMPS) {
        const length = Math.hypot(r.bx - r.ax, r.by - r.ay), dx = (r.bx - r.ax) / length, dy = (r.by - r.ay) / length;
        const along = (p.pos.x - r.ax) * dx + (p.pos.y - r.ay) * dy;
        if (p.onGround || along < -700 || along > length) continue;
        turn = -Math.max(-0.01, Math.min(0.01, Math.atan2(dy, dx) - p.yaw));
        p.yaw -= turn;
        side = (p.pos.x - r.ax) * -dy + (p.pos.y - r.ay) * dx > 0 ? 1 : -1;
        break;
      }
      step(p, { forward: p.onGround ? 1 : 0, side, jump: false, turn }, SURF_FEEL, true, SURF_COURSE.solids);
      if (p.onGround && inside(p.pos, goal) && Math.abs(p.pos.z - goal.top) < 2) return i / SURF_FEEL.tickrate;
      if (p.pos.z < SURF_COURSE.fallLimit) return null;
    }
    return null;
  }

  test('every surf stage can be surfed by holding into the ramps', () => {
    const goals = [...SURF_COURSE.checkpoints, SURF_COURSE.finish];
    const times = goals.map((goal, stage) => surfTo(stage, goal));
    times.forEach((time, stage) => expect(time, `stage ${stage + 1}`).not.toBeNull());
    // A first clean run should take around 45 seconds.
    const total = times.reduce((sum: number, t) => sum + (t ?? 0), 0);
    expect(total).toBeGreaterThan(30);
    expect(total).toBeLessThan(60);
  });
});

async function runCommand(page: Page, command: string) {
  await page.getByRole('button', { name: 'Console', exact: true }).click();
  const input = page.getByLabel('Command');
  await input.fill(command);
  await input.press('Enter');
  return input;
}

test.describe('the game commands', () => {
  for (const name of GAMES) {
    test(`${name} opens on a computer and reports back when you quit`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'Phones get a message instead');
      const problems: string[] = [];
      const chunks: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('request', (request) => request.url().includes('game') && chunks.push(request.url()));
      await page.goto('/');
      expect(chunks, 'the game loads only when asked for').toEqual([]);

      const input = await runCommand(page, 'help');
      await expect(page.locator('#console-log')).not.toContainText(name);

      await input.fill(name);
      await input.press('Enter');
      const game = page.getByRole('dialog', { name });
      await expect(game).toBeVisible();
      await expect(game.getByRole('button', { name: 'Play' })).toBeFocused();
      expect(chunks.length).toBeGreaterThan(0);
      // The course is drawn behind the menu.
      await expect
        .poll(() =>
          game.locator('.bhop-world').evaluate((canvas: HTMLCanvasElement) => {
            const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
            let inked = 0;
            for (let i = 3; i < data.length; i += 4) if (data[i] > 0) inked++;
            return inked;
          }),
        )
        .toBeGreaterThan(1000);

      // Settings are remembered between visits.
      await game.getByRole('slider', { name: /Mouse sensitivity/ }).fill('3.5');
      await game.getByRole('button', { name: 'Lines' }).click();
      await expect(game.getByRole('button', { name: 'Lines' })).toHaveAttribute('aria-pressed', 'true');

      await page.keyboard.press('Escape');
      await expect(game).toHaveCount(0);
      await expect(page.locator('#console-log')).toContainText('No finish this time.');
      await expect(input).toBeFocused();

      await input.fill(name);
      await input.press('Enter');
      await expect(game.getByRole('slider', { name: /Mouse sensitivity/ })).toHaveValue('3.5');
      await expect(game.getByRole('button', { name: 'Lines' })).toHaveAttribute('aria-pressed', 'true');
      await game.getByRole('button', { name: 'Quit' }).click();
      await expect(game).toHaveCount(0);
      expect(problems).toEqual([]);
    });

    test(`${name} tells phone visitors it needs a keyboard and mouse`, async ({ page, isMobile }) => {
      test.skip(!isMobile, 'Computers get the game');
      await page.goto('/');
      await runCommand(page, name);
      await expect(page.locator('#console-log')).toContainText('needs a keyboard and mouse');
      await expect(page.getByRole('dialog', { name })).toHaveCount(0);
    });

    for (const theme of ['light', 'dark']) {
      test(`the ${name} menu has no WCAG A or AA violations in ${theme}`, async ({ page, isMobile }) => {
        test.skip(isMobile, 'Phones get a message instead');
        await page.addInitScript((saved) => localStorage.setItem('color-theme', saved), theme);
        await page.goto('/');
        await runCommand(page, name);
        await expect(page.getByRole('dialog', { name })).toBeVisible();
        const { violations } = await new AxeBuilder({ page }).include('.bhop').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(' | ')}`)).toEqual([]);
      });
    }
  }
});
