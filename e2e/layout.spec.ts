import { expect, test } from '@playwright/test';

/**
 * Regression: iPad quer mit Seitenleiste – bei großer Systemschrift wurde der Inhaltsbereich
 * breiter als der Bildschirm und rechts abgeschnitten.
 */
for (const fontSize of [17, 23]) {
  test(`iPad quer: nichts wird rechts abgeschnitten (Schrift ${fontSize}px)`, async ({ page }, info) => {
    test.skip(info.project.name !== 'ipad-webkit', 'nur iPad');
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.addInitScript((fs) => {
      document.addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style');
        s.textContent = `html{font-size:${fs}px !important}`;
        document.head.appendChild(s);
      });
    }, fontSize);
    await page.goto('./');
    await expect(page.locator('.sidebar')).toBeVisible();
    for (const hash of ['#/rezepte', '#/wochenplan', '#/einkauf', '#/lager', '#/einstellungen']) {
      await page.evaluate((h) => (location.hash = h), hash);
      await page.waitForTimeout(300);
      const main = await page.locator('.app-main').boundingBox();
      expect(main, hash).not.toBeNull();
      expect(main!.x + main!.width, `${hash}: Inhaltsbereich`).toBeLessThanOrEqual(1180.5);
      const header = await page.locator('.page-header-row').boundingBox();
      expect(header!.x + header!.width, `${hash}: Kopfzeile`).toBeLessThanOrEqual(1180.5);
    }
  });
}
