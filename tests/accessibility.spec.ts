import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  for (const accent of ['yellow', 'blue', 'green']) {
    for (const path of ['/', '/404']) {
      test(`${path} has no WCAG A or AA violations in ${theme} with ${accent}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.addInitScript(([savedTheme, savedAccent]) => {
          localStorage.setItem('color-theme', savedTheme);
          localStorage.setItem('highlighter', savedAccent);
        }, [theme, accent]);
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        // Check the opened states too, since they use different colours.
        await page.locator('.redaction').first().click();
        await page.getByRole('button', { name: 'help', exact: true }).click();
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        const summary = violations.map(
          ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(' | ')}`,
        );
        expect(summary).toEqual([]);
      });
    }
  }
}
