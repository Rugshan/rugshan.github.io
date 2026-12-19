import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';

for (const colorScheme of ['light', 'dark'] as const) {
  test(`has no WCAG A or AA violations in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'load' });
    // Colours fade when the theme is applied; measure the final ones.
    await page.addStyleTag({ content: '*, ::before, ::after { transition: none !important; animation: none !important; }' });
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const summary = violations.map(
      ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(' | ')}`,
    );
    expect(summary).toEqual([]);
  });
}
