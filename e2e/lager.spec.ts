import { expect, test, type Page } from '@playwright/test';
import { gotoTab } from './helpers';

const lagerZeile = (page: Page, name: string) => page.getByTestId('stock-item').filter({ hasText: name });
const einkauf = (page: Page, name: string) => page.getByTestId('shopping-item').filter({ hasText: name });

async function zugangBuchen(page: Page, suche: string, menge: string) {
  await gotoTab(page, 'lager');
  await page.getByTestId('stock-add').click();
  await page.getByTestId('stock-booking').getByRole('searchbox').fill(suche);
  await page.getByTestId('lm-option').filter({ hasText: new RegExp(`^${suche}`) }).first().click();
  await page.getByTestId('booking-amount').fill(menge);
  await page.getByTestId('booking-unit').selectOption('kg');
  await page.getByTestId('stock-booking-save').click();
  await expect(page.getByTestId('stock-booking')).toHaveCount(0);
}

/**
 * Lagerverwaltung: Zugang buchen → Einkaufsliste zieht Bestand ab → abgehakte Ware einlagern →
 * „Gekocht“ bucht Verbrauch ab (und lässt sich zurücknehmen).
 */
test('Lager: Bestand reduziert Einkaufsliste, Kochen reduziert Bestand', async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('./');
  await expect(page.getByTestId('recipe-card')).toHaveCount(4);

  // 20 kg Kartoffeln einlagern
  await zugangBuchen(page, 'Kartoffeln', '20');
  await expect(lagerZeile(page, 'Kartoffeln').getByTestId('stock-qty')).toHaveText('20 kg');

  // Kartoffelsuppe (Basis 8) für 50 Personen am Montag einplanen: Kartoffeln 9,38 kg, Möhren 1,88 kg
  await gotoTab(page, 'wochenplan');
  await page.getByTestId('day-card').nth(0).getByTestId('add-entry').click();
  await page.getByTestId('recipe-picker').getByRole('searchbox').fill('Kartoffelsuppe');
  await page.getByTestId('picker-item').first().click();
  await expect(page.getByTestId('day-card').nth(0).getByTestId('week-entry')).toContainText('Kartoffelsuppe');

  // Einkaufsliste: Kartoffeln vollständig aus dem Lager gedeckt
  await gotoTab(page, 'einkauf');
  await expect(einkauf(page, 'Möhren').getByTestId('shopping-qty')).toHaveText('1,88 kg');
  await expect(einkauf(page, 'Kartoffeln')).toHaveCount(0);
  await expect(page.getByTestId('covered-item').filter({ hasText: 'Kartoffeln' })).toBeVisible();

  // Lager ausschalten → voller Bedarf
  const lagerSchalter = page.getByTestId('stock-banner').getByRole('switch');
  // Schalter speichert asynchron in den Einstellungen → per Klick umschalten und auf den neuen Zustand warten
  await lagerSchalter.click({ force: true });
  await expect(lagerSchalter).not.toBeChecked();
  await expect(einkauf(page, 'Kartoffeln').getByTestId('shopping-qty')).toHaveText('9,38 kg');
  await lagerSchalter.click({ force: true });
  await expect(lagerSchalter).toBeChecked();
  await expect(einkauf(page, 'Kartoffeln')).toHaveCount(0);

  // Möhren abhaken und einlagern → bleiben als „eingekauft & eingelagert“ abgehakt stehen
  await einkauf(page, 'Möhren').click();
  await page.getByTestId('store-checked').click();
  await page.getByTestId('store-confirm-inline').click();
  await expect(page.getByTestId('store-sheet')).toHaveCount(0);
  await expect(einkauf(page, 'Möhren')).toHaveAttribute('aria-checked', 'true');
  await expect(einkauf(page, 'Möhren').getByTestId('stored-note')).toBeVisible();
  await expect(einkauf(page, 'Möhren').getByTestId('shopping-qty')).toHaveText('1,88 kg');
  await expect(page.getByTestId('covered-item').filter({ hasText: 'Möhren' })).toHaveCount(0);
  await expect(page.getByTestId('store-checked')).toHaveCount(0);

  // Teilweise gedeckt: Speckwürfel-Bedarf 200 g × 6,25 = 1,25 kg, im Lager nur 1 kg
  await zugangBuchen(page, 'Speckwürfel', '1');
  await gotoTab(page, 'einkauf');
  await expect(einkauf(page, 'Speckwürfel').getByTestId('shopping-qty')).toHaveText('250 g');
  await expect(einkauf(page, 'Speckwürfel').getByTestId('shopping-stock-note')).toHaveText('1 kg aus Lager');

  // Als gekocht markieren → Verbrauch wird abgebucht
  await gotoTab(page, 'wochenplan');
  const eintrag = page.getByTestId('day-card').nth(0).getByTestId('week-entry');
  await eintrag.getByRole('button', { name: 'Kartoffelsuppe' }).click();
  await page.getByTestId('entry-cook').click();
  await expect(eintrag).toHaveAttribute('data-cooked', 'true');

  await gotoTab(page, 'lager');
  await expect(lagerZeile(page, 'Kartoffeln').getByTestId('stock-qty')).toHaveText('10,63 kg');
  // Speck: 1 kg vorhanden, 1,25 kg benötigt → nur der Bestand wird abgebucht, nie negativ
  await expect(lagerZeile(page, 'Speckwürfel')).toHaveCount(0);
  // Eingelagerte Möhren (exakter Bedarf) sind vollständig verbraucht – kein „0 kg“-Rest
  await expect(lagerZeile(page, 'Möhren')).toHaveCount(0);

  // Gekochte Einträge zählen nicht mehr zum Einkaufsbedarf
  await gotoTab(page, 'einkauf');
  await expect(page.getByTestId('stock-banner')).toContainText('1 bereits gekochtes Gericht');
  await expect(page.getByTestId('shopping-item')).toHaveCount(0);

  // Rückgängig → Bestand wieder vollständig
  await gotoTab(page, 'wochenplan');
  await eintrag.getByRole('button', { name: 'Kartoffelsuppe' }).click();
  await page.getByTestId('entry-uncook').click();
  await expect(eintrag).toHaveAttribute('data-cooked', 'false');
  await gotoTab(page, 'lager');
  await expect(lagerZeile(page, 'Kartoffeln').getByTestId('stock-qty')).toHaveText('20 kg');

  // Neues Lebensmittel direkt beim Zugang anlegen (+ Neu) und einlagern
  await page.getByTestId('stock-add').click();
  await page.getByTestId('stock-new-food').click();
  await page.getByTestId('lebensmittel-sheet').getByRole('textbox').first().fill('Rote Linsen');
  await page.getByTestId('lebensmittel-sheet').getByRole('combobox').first().selectOption('Trockenware');
  await page.getByTestId('lebensmittel-save').click();
  await expect(page.getByTestId('lebensmittel-sheet')).toHaveCount(0);
  await expect(page.getByTestId('stock-booking').getByRole('heading')).toHaveText('Rote Linsen');
  await page.getByTestId('booking-amount').fill('2,5');
  await page.getByTestId('stock-booking-save').click();
  await expect(lagerZeile(page, 'Rote Linsen').getByTestId('stock-qty')).toHaveText('2,5 kg');

  // Inventur: Ist-Bestand 12 kg → Korrektur, Verlauf zeigt die Buchungen
  await lagerZeile(page, 'Kartoffeln').click();
  await page.getByTestId('stock-count').click();
  await page.getByTestId('booking-amount').fill('12');
  await page.getByTestId('stock-booking-save').click();
  await expect(lagerZeile(page, 'Kartoffeln').getByTestId('stock-qty')).toHaveText('12 kg');
  await lagerZeile(page, 'Kartoffeln').click();
  await expect(page.getByTestId('stock-history').locator('li')).toHaveCount(2);
  await expect(page.getByTestId('stock-history')).toContainText('Inventur');
});

test('Favoriten, Kochstatistik und Vorschläge', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('recipe-card')).toHaveCount(4);
  // Vorschläge „lange nicht gekocht“ sind sichtbar (noch nichts gekocht)
  await expect(page.getByTestId('suggestion-card')).toHaveCount(4);

  await page.getByTestId('recipe-card').filter({ hasText: 'Kartoffelsuppe' }).click();
  await expect(page.getByTestId('cook-stats')).toContainText('noch nie gekocht');
  await page.getByTestId('mark-cooked').click();
  await expect(page.getByTestId('cook-stats')).toContainText('1× gekocht · zuletzt heute');
  await page.getByTestId('mark-cooked').click();
  await expect(page.getByTestId('cook-stats')).toContainText('2× gekocht');

  const fav = page.getByTestId('favorite-toggle');
  await fav.click();
  await expect(fav).toHaveAttribute('aria-pressed', 'true');

  await gotoTab(page, 'rezepte');
  // Zuletzt gekochtes Rezept steht ganz hinten in den Vorschlägen
  await expect(page.getByTestId('suggestion-card').last()).toContainText('Kartoffelsuppe');
  await expect(page.getByTestId('suggestion-card').first()).not.toContainText('Kartoffelsuppe');
  await expect(page.getByTestId('recipe-card').filter({ hasText: 'Kartoffelsuppe' }).getByTestId('fav-badge')).toBeVisible();
  await expect(page.getByTestId('recipe-card').filter({ hasText: 'Kartoffelsuppe' })).toContainText('2× gekocht');

  await page.getByTestId('filter-favorites').click();
  await expect(page.getByTestId('recipe-card')).toHaveCount(1);
  await page.getByTestId('filter-favorites').click();

  await page.getByLabel('Sortierung').selectOption('haeufig');
  await expect(page.getByTestId('recipe-card').first()).toContainText('Kartoffelsuppe');
  await page.getByLabel('Sortierung').selectOption('lange');
  await expect(page.getByTestId('recipe-card').last()).toContainText('Kartoffelsuppe');

  // Rezeptauswahl im Wochenplan: Vorschläge + Favorit zuerst
  await gotoTab(page, 'wochenplan');
  await page.getByTestId('day-card').nth(0).getByTestId('add-entry').click();
  await expect(page.getByTestId('recipe-picker').getByTestId('suggestion-card').first()).toBeVisible();
  await expect(page.getByTestId('picker-item').first()).toContainText('Kartoffelsuppe');
  await page.getByTestId('recipe-picker').getByTestId('suggestion-card').first().click();
  await expect(page.getByTestId('day-card').nth(0).getByTestId('week-entry')).toHaveCount(1);
});

test('Einkaufsliste in Erinnerungen übernehmen (Text je Zeile, ohne Erledigtes)', async ({ page }) => {
  await page.goto('./');
  await gotoTab(page, 'wochenplan');
  await page.getByTestId('day-card').nth(0).getByTestId('add-entry').click();
  await page.getByTestId('recipe-picker').getByRole('searchbox').fill('Kartoffelsuppe');
  await page.getByTestId('picker-item').first().click();
  await gotoTab(page, 'einkauf');
  await einkauf(page, 'Möhren').click();
  await page.getByTestId('extra-input').fill('Servietten');
  await page.getByTestId('extra-input').press('Enter');
  await page.getByTestId('shopping-reminders').click();
  const text = page.getByTestId('reminders-text');
  await expect(text).toContainText('Kartoffeln 9,38 kg');
  await expect(text).toContainText('Servietten');
  await expect(text).not.toContainText('Möhren');
  const zeilen = (await text.textContent())!.split('\n');
  expect(zeilen.length).toBe((await page.getByTestId('shopping-item').count()) - 1 + 1);
  await page.getByTestId('reminders-copy').click();
  await expect(page.getByTestId('reminders-copy')).toContainText('Kopiert');
});

test('Zusätzliche Positionen: gekauft → ins Lager (vorhandenes und neues Lebensmittel)', async ({ page }) => {
  await page.goto('./');
  await gotoTab(page, 'wochenplan');
  await page.getByTestId('day-card').nth(0).getByTestId('add-entry').click();
  await page.getByTestId('recipe-picker').getByRole('searchbox').fill('Kartoffelsuppe');
  await page.getByTestId('picker-item').first().click();
  await gotoTab(page, 'einkauf');
  for (const t of ['2 Kisten Mineralwasser', '1,5 kg Zitronen']) {
    await page.getByTestId('extra-input').fill(t);
    await page.getByTestId('extra-input').press('Enter');
  }
  const extra = (t: string) => page.getByTestId('extra-item').filter({ hasText: t });
  await extra('Mineralwasser').click();
  await extra('Zitronen').click();
  await expect(page.getByTestId('store-checked')).toContainText('(2)');
  await page.getByTestId('store-checked').click();

  const zeilen = page.getByTestId('store-extra');
  await expect(zeilen.filter({ hasText: 'Mineralwasser' }).getByTestId('store-extra-hint')).toContainText('neues Lebensmittel');
  await expect(zeilen.filter({ hasText: 'Zitronen' }).getByTestId('store-extra-hint')).toContainText('→ Zitronen');
  await expect(zeilen.filter({ hasText: 'Zitronen' }).getByTestId('store-extra-unit')).toHaveValue('kg');
  await page.getByTestId('store-confirm-inline').click();
  await expect(page.getByTestId('store-sheet')).toHaveCount(0);
  await expect(extra('Mineralwasser').getByTestId('stored-note')).toBeVisible();
  await expect(page.getByTestId('store-checked')).toHaveCount(0);

  await gotoTab(page, 'lager');
  await expect(lagerZeile(page, 'Mineralwasser').getByTestId('stock-qty')).toHaveText('2 Stück');
  await expect(lagerZeile(page, 'Zitronen').getByTestId('stock-qty')).toContainText('1,5');
});
