import { expect, test } from '@playwright/test';
import { captureShare, clickAndShare, gotoTab, pdfText, setStepper, testPhoto } from './helpers';

/**
 * Smoke-Test des Hauptablaufs:
 * Rezept mit Foto anlegen → einplanen → Einkaufsliste prüfen → drei PDFs → Backup exportieren und wieder importieren.
 */
test('Hauptablauf: Rezept → Wochenplan → Einkauf → PDFs → Backup', async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await captureShare(page);
  await page.goto('./');
  // Demo-Daten sind beim ersten Start vorhanden
  await expect(page.getByTestId('recipe-card')).toHaveCount(4);

  // ---------- 1. Rezept mit Foto anlegen ----------
  await page.getByTestId('new-recipe').click();
  await page.getByTestId('recipe-title').fill('Grießbrei für die Kantine');
  await setStepper(page, 'basis-portionen', 4);

  await page.getByTestId('ing-name-0').fill('Milch');
  await page.getByRole('option', { name: /^Milch/ }).click();
  await page.getByTestId('ing-menge-0').fill('1,5');
  await page.getByTestId('ing-einheit-0').selectOption('l');

  await page.getByTestId('add-ingredient').click();
  await page.getByTestId('ing-name-1').fill('Weichweizengrieß');
  await page.getByTestId('ing-menge-1').fill('250');
  await page.getByTestId('ing-einheit-1').selectOption('g');

  await page.getByTestId('add-ingredient').click();
  await page.getByTestId('ing-name-2').fill('Zucker');
  await page.getByRole('option', { name: /^Zucker/ }).click();
  await page.getByTestId('ing-menge-2').fill('100');

  await page.getByTestId('step-0').fill('Milch aufkochen, Grieß einrühren und unter Rühren quellen lassen. Süßen.');

  await page.getByTestId('photo-input').setInputFiles({ name: 'griessbrei.jpg', mimeType: 'image/jpeg', buffer: await testPhoto() });
  await expect(page.getByTestId('photo-preview')).toBeVisible();

  await page.getByTestId('save-recipe').first().click();
  await expect(page).toHaveURL(/#\/rezepte\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Grießbrei für die Kantine' })).toBeVisible();

  // Foto verkleinert (max. 1600 px) gespeichert und in der Detailansicht sichtbar
  const hero = page.getByTestId('recipe-photo');
  await expect(hero).toBeVisible();
  const width = await hero.evaluate((img: HTMLImageElement) => img.naturalWidth);
  expect(width).toBeLessThanOrEqual(1600);
  expect(width).toBeGreaterThan(1000);

  // Portionsregler skaliert live: 4 → 40 Personen (Faktor 10)
  await setStepper(page, 'portion-input', 40);
  const zutaten = page.getByTestId('ingredient-list');
  await expect(zutaten).toContainText('15 l');
  await expect(zutaten).toContainText('2,5 kg');
  await expect(zutaten).toContainText('1 kg');

  // ---------- 2. Rezept-PDF ----------
  const rezeptPdf = await clickAndShare(page, () => page.getByTestId('recipe-pdf').click());
  expect(rezeptPdf.name).toMatch(/\.pdf$/);
  expect(rezeptPdf.type).toBe('application/pdf');
  const rText = await pdfText(rezeptPdf.bytes);
  expect(rText).toContain('Grießbrei für die Kantine');
  expect(rText).toContain('Zutaten für 40 Personen');
  expect(rText).toContain('15 l');
  expect(rText).toContain('2,5 kg');
  expect(rText).toContain('Weichweizengrieß');
  expect(rText).toContain('Süßen');
  // Foto im PDF eingebettet
  expect(Buffer.from(rezeptPdf.bytes).toString('latin1')).toContain('/DCTDecode');

  // Thumbnail in der Liste
  await gotoTab(page, 'rezepte');
  const card = page.getByTestId('recipe-card').filter({ hasText: 'Grießbrei' });
  await expect(card.locator('img')).toBeVisible();

  // ---------- 3. Wochenplan ----------
  await gotoTab(page, 'wochenplan');
  const tage = page.getByTestId('day-card');
  await expect(tage).toHaveCount(5);
  await tage.nth(0).getByTestId('add-entry').click();
  await page.getByTestId('recipe-picker').getByRole('searchbox').fill('Grieß');
  await page.getByTestId('picker-item').first().click();
  await expect(tage.nth(0).getByTestId('week-entry')).toContainText('Grießbrei');
  // Personenzahl des Eintrags ändern: 50 (Standard) → 80
  await tage.nth(0).getByTestId('week-entry').getByRole('button', { name: /Personen/ }).click();
  await setStepper(page, 'entry-persons', 80);
  await page.getByTestId('entry-save').click();
  await expect(tage.nth(0).getByTestId('week-entry')).toContainText('80');

  await tage.nth(1).getByTestId('add-entry').click();
  await page.getByTestId('recipe-picker').getByRole('searchbox').fill('Kartoffelsuppe');
  await page.getByTestId('picker-item').first().click();
  await expect(tage.nth(1).getByTestId('week-entry')).toContainText('Kartoffelsuppe');

  const wochePdf = await clickAndShare(page, () => page.getByTestId('weekplan-pdf').click());
  const wText = await pdfText(wochePdf.bytes);
  expect(wText).toContain('Speiseplan');
  expect(wText).toContain('Grießbrei für die Kantine');
  expect(wText).toContain('(80 Pers.)');
  expect(wText).toContain('Kartoffelsuppe');
  expect(wText).toContain('(50 Pers.)');
  expect(wText).toContain('Dienstag');

  // ---------- 4. Einkaufsliste ----------
  await gotoTab(page, 'einkauf');
  const item = (name: string) => page.getByTestId('shopping-item').filter({ hasText: name });
  // Grießbrei 80 Pers. (Faktor 20): Milch 1,5 l → 30 l, Grieß 250 g → 5 kg, Zucker 100 g → 2 kg
  await expect(item('Milch').getByTestId('shopping-qty')).toHaveText('30 l');
  await expect(item('Weichweizengrieß').getByTestId('shopping-qty')).toHaveText('5 kg');
  await expect(item('Zucker').getByTestId('shopping-qty')).toHaveText('2 kg');
  // Kartoffelsuppe (Basis 8) für 50 Pers.: Kartoffeln 1,5 kg × 6,25 = 9,38 kg
  await expect(item('Kartoffeln').getByTestId('shopping-qty')).toHaveText('9,38 kg');
  // nicht umrechenbare Einheiten getrennt: Petersilie in „Bund“
  await expect(item('Petersilie').getByTestId('shopping-qty')).toHaveText('6,3 Bund');

  await item('Milch').click();
  await expect(item('Milch')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('extra-input').fill('Servietten');
  await page.getByTestId('extra-input').press('Enter');
  await expect(page.getByText('Servietten')).toBeVisible();
  // Status bleibt nach Neuladen erhalten
  await page.reload();
  await expect(item('Milch')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('Servietten')).toBeVisible();

  const einkaufPdf = await clickAndShare(page, () => page.getByTestId('shopping-pdf').click());
  const eText = await pdfText(einkaufPdf.bytes);
  expect(eText).toContain('Einkaufsliste');
  expect(eText).toContain('30 l');
  expect(eText).toContain('5 kg');
  expect(eText).toContain('Weichweizengrieß');
  expect(eText).toContain('Milchprodukte');
  expect(eText).toContain('Gemüse');
  expect(eText).toContain('Servietten');
  expect(eText).toContain('9,38 kg');

  // ---------- 5. Backup exportieren ----------
  await gotoTab(page, 'einstellungen');
  const backup = await clickAndShare(page, () => page.getByTestId('backup-export').click());
  expect(backup.name).toMatch(/^bm-kantine-sicherung-\d{4}-\d{2}-\d{2}\.json$/);
  const json = JSON.parse(Buffer.from(backup.bytes).toString('utf8'));
  expect(json.app).toBe('bm-kantinen-app');
  expect(json.daten.rezepte).toHaveLength(5);
  expect(json.daten.fotos).toHaveLength(1);
  await expect(page.getByTestId('backup-status')).toContainText('Letzte Sicherung');

  // Rezept löschen …
  await gotoTab(page, 'rezepte');
  await page.getByTestId('recipe-card').filter({ hasText: 'Grießbrei' }).click();
  await page.getByTestId('delete-recipe').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('recipe-card')).toHaveCount(4);

  // … und per Import („Ersetzen“) wiederherstellen
  await gotoTab(page, 'einstellungen');
  await page.getByTestId('backup-import-input').setInputFiles({ name: backup.name, mimeType: 'application/json', buffer: Buffer.from(backup.bytes) });
  await expect(page.getByTestId('import-preview')).toContainText('5');
  await page.getByTestId('import-sheet').getByRole('button', { name: 'Ersetzen' }).click();
  await page.getByTestId('import-confirm').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page).toHaveURL(/#\/rezepte$/);
  await expect(page.getByTestId('recipe-card')).toHaveCount(5);
  await page.getByTestId('recipe-card').filter({ hasText: 'Grießbrei' }).click();
  await expect(page.getByTestId('recipe-photo')).toBeVisible();
  // Wochenplan und Einkaufsstatus wurden mit wiederhergestellt
  await gotoTab(page, 'einkauf');
  await expect(item('Milch')).toHaveAttribute('aria-checked', 'true');
});

test('Kochmodus: Schritte per Tippen und Wischen', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('recipe-card').filter({ hasText: 'Kartoffelsuppe' }).click();
  await page.getByTestId('cook-mode').click();
  await expect(page.getByTestId('cook-view')).toContainText('Zutaten für 8 Personen');
  await page.getByTestId('cook-next').click();
  await expect(page.getByTestId('cook-step-text')).toContainText('Speck und Zwiebeln');
  await page.getByTestId('cook-next').click();
  await expect(page.getByTestId('cook-step-text')).toContainText('Gemüse und Kartoffeln');
  // Wischen nach rechts = zurück
  await page.getByTestId('cook-view').evaluate((el) => {
    const fire = (type: string, x: number) => {
      const ev = new Event(type, { bubbles: true });
      const pts = [{ clientX: x, clientY: 300 }];
      Object.defineProperty(ev, 'touches', { value: type === 'touchend' ? [] : pts });
      Object.defineProperty(ev, 'changedTouches', { value: pts });
      el.dispatchEvent(ev);
    };
    fire('touchstart', 50);
    fire('touchend', 300);
  });
  await expect(page.getByTestId('cook-step-text')).toContainText('Speck und Zwiebeln');
});

test('Ungespeicherte Änderungen: Warnung beim Verlassen', async ({ page }) => {
  await page.goto('./#/rezepte/neu');
  await page.getByTestId('recipe-title').fill('Entwurf');
  let gefragt = false;
  page.once('dialog', (d) => {
    gefragt = true;
    void d.dismiss();
  });
  await page.locator('[data-testid="tab-wochenplan"]:visible').first().click();
  await expect.poll(() => gefragt).toBe(true);
  await expect(page).toHaveURL(/#\/rezepte\/neu/);
  await expect(page.getByTestId('recipe-title')).toHaveValue('Entwurf');
});
