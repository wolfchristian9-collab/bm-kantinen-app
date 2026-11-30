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

/** Liegt der Mittelpunkt des Elements oben auf (nicht von Tab-Leiste o. Ä. verdeckt)? */
async function istAntippbar(el: import('@playwright/test').Locator): Promise<boolean> {
  return el.evaluate((node) => {
    const r = node.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const ok = !!hit && (hit === node || node.contains(hit)) && r.bottom <= window.innerHeight;
    if (!ok) throw new Error('VERDECKT ' + JSON.stringify({ r: [r.top, r.bottom], ih: window.innerHeight, hit: hit ? hit.outerHTML.slice(0, 200) : null }));
    return ok;
  });
}

for (const quer of [false, true]) {
  test(`iPhone ${quer ? 'quer' : 'hoch'}: Schaltflächen unten im Sheet sind nicht verdeckt`, async ({ browser }, info) => {
    test.skip(info.project.name !== 'iphone-webkit', 'nur iPhone');
    const ctx = await browser.newContext({
      ...info.project.use,
      viewport: quer ? { width: 852, height: 393 } : { width: 393, height: 852 },
      baseURL: info.project.use.baseURL,
    });
    const page = await ctx.newPage();
    await page.goto('./#/wochenplan');
    await page.getByTestId('day-card').nth(0).getByTestId('add-entry').click();
    await page.getByTestId('picker-item').first().click();
    await page.getByTestId('week-entry').first().getByRole('button').first().click();
    await expect(page.getByTestId('entry-remove')).toBeVisible();
    await page.waitForTimeout(500); // Einblend-Animation abwarten
    expect(await istAntippbar(page.getByTestId('entry-remove'))).toBe(true);
    expect(await istAntippbar(page.getByTestId('entry-save'))).toBe(true);
    await ctx.close();
  });
}

test('iPhone: Zutatenname im Rezept-Editor ist breit genug', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone-webkit', 'nur iPhone');
  await page.goto('./#/rezepte/neu');
  const box = await page.getByTestId('ing-name-0').boundingBox();
  expect(box!.width).toBeGreaterThan(220);
});

test('iPhone: Lager-Dialoge – Zugang und Buchen sind nicht verdeckt', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone-webkit', 'nur iPhone');
  await page.goto('./#/lager');
  await page.getByTestId('stock-add').click();
  await page.getByTestId('stock-booking').getByRole('searchbox').fill('Zitronen');
  await page.getByTestId('lm-option').first().click();
  await page.getByTestId('booking-amount').fill('3');
  await page.waitForTimeout(500);
  expect(await istAntippbar(page.getByTestId('stock-booking-save'))).toBe(true);
  await page.getByTestId('stock-booking-save').click();
  await page.getByTestId('stock-item').first().click();
  await page.waitForTimeout(500);
  expect(await istAntippbar(page.getByTestId('stock-detail').getByRole('button', { name: 'Zugang' }))).toBe(true);
  // Sheet endet oberhalb der Tab-Leiste
  const sheet = await page.locator('.sheet').boundingBox();
  const tabbar = await page.locator('.tabbar').boundingBox();
  expect(sheet!.y + sheet!.height).toBeLessThanOrEqual(tabbar!.y + 0.5);
});

test('Sicherungs-Buttons: Beschriftung passt in den Button', async ({ page }) => {
  await page.goto('./#/einstellungen');
  await expect(page.getByTestId('backup-export')).toBeVisible();
  for (const b of await page.locator('.btn-row > .btn').all()) {
    const ok = await b.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(ok).toBe(true);
  }
});

test('Mahlzeiten: Kaffee steht zwischen Mittagessen und Abendessen', async ({ page }) => {
  await page.goto('./#/einstellungen');
  await expect(page.getByText('Kaffee', { exact: true })).toBeVisible();
  const text = await page.locator('main').innerText();
  const i = (s: string) => text.indexOf(s);
  expect(i('Kaffee')).toBeGreaterThan(i('Mittagessen'));
  expect(i('Kaffee')).toBeLessThan(i('Abendessen'));
  expect(text).not.toContain('Dessert');
});

test('Rezeptkategorien: anlegen, umbenennen, löschen mit Verschieben', async ({ page }) => {
  await page.goto('./#/einstellungen');
  await page.getByTestId('link-kategorien').click();
  const item = (name: string) => page.getByTestId('category-item').filter({ hasText: name });
  await expect(item('Suppe')).toContainText('1 Rezept');

  // anlegen
  await page.getByTestId('category-add').click();
  await page.getByTestId('category-name').fill('Vorspeise');
  await page.getByTestId('category-save').click();
  await expect(item('Vorspeise')).toContainText('0 Rezepte');

  // doppelter Name wird abgelehnt
  await page.getByTestId('category-add').click();
  await page.getByTestId('category-name').fill('suppe');
  await page.getByTestId('category-save').click();
  await expect(page.getByTestId('category-sheet')).toContainText('gibt es bereits');
  await page.getByTestId('category-sheet').getByRole('button', { name: 'Abbrechen' }).click();

  // umbenennen passt das Rezept an
  await item('Suppe').getByRole('button').first().click();
  await page.getByTestId('category-name').fill('Suppen & Eintöpfe');
  await page.getByTestId('category-save').click();
  await expect(item('Suppen & Eintöpfe')).toContainText('1 Rezept');

  // löschen: Rezept wandert in Vorspeise
  await item('Suppen & Eintöpfe').getByTestId('category-delete').click();
  await page.getByTestId('category-target').selectOption('Vorspeise');
  await page.getByTestId('category-delete-confirm').click();
  await expect(item('Suppen & Eintöpfe')).toHaveCount(0);
  await expect(item('Vorspeise')).toContainText('1 Rezept');

  // Editor bietet die eigene Liste an
  await page.goto('./#/rezepte/neu');
  await expect(page.locator('select option', { hasText: 'Vorspeise' })).toHaveCount(1);
  await expect(page.locator('select option', { hasText: 'Suppen & Eintöpfe' })).toHaveCount(0);
});
