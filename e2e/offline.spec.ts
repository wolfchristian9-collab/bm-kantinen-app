import { expect, test } from '@playwright/test';
import { clickAndDownload, disableShare, gotoTab, pdfText } from './helpers';

/** Nach dem ersten Laden Netzwerk trennen, neu laden – alle Bereiche müssen funktionieren. */
test('Offline: App lädt und alle Bereiche funktionieren ohne Netz', async ({ page, context }) => {
  // ohne Web Share API → Download-Fallback wird mitgeprüft
  await disableShare(page);
  await page.goto('./');
  await expect(page.getByTestId('recipe-card')).toHaveCount(4);
  // warten, bis der Service Worker aktiv ist und alles vorab gecacht hat
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.active?.state;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('recipe-card')).toHaveCount(4);

  await page.getByTestId('recipe-card').filter({ hasText: 'Apfelstrudel' }).click();
  await expect(page.getByTestId('ingredient-list')).toContainText('Äpfel');
  // PDF-Modul wird lazy geladen – muss offline aus dem Cache kommen
  const pdf = await clickAndDownload(page, () => page.getByTestId('recipe-pdf').click());
  expect(await pdfText(pdf.bytes)).toContain('Äpfel');

  await gotoTab(page, 'wochenplan');
  await expect(page.getByTestId('day-card')).toHaveCount(5);
  await gotoTab(page, 'einkauf');
  await expect(page.getByText('Nichts einzukaufen')).toBeVisible();
  await gotoTab(page, 'einstellungen');
  await expect(page.getByTestId('backup-status')).toBeVisible();

  // Kaltstart offline über eine Unterseite (Hash-Routing, kein Server nötig)
  await page.goto('./#/wochenplan');
  await expect(page.getByTestId('day-card')).toHaveCount(5);
  await context.setOffline(false);
});
