import { expect, type Download, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

/** Testfoto (2400×1800 JPEG), damit die Verkleinerung greift. */
export async function testPhoto(): Promise<Buffer> {
  return sharp({ create: { width: 2400, height: 1800, channels: 3, background: { r: 230, g: 170, b: 60 } } })
    .composite([
      {
        input: Buffer.from(
          '<svg width="2400" height="1800"><circle cx="1200" cy="900" r="600" fill="#ffffff"/><rect x="200" y="200" width="400" height="300" fill="#1d6b4f"/></svg>',
        ),
      },
    ])
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** Text aller Seiten eines PDFs extrahieren. */
export async function pdfText(data: Uint8Array): Promise<string> {
  // Kopie übergeben: pdf.js überträgt (detacht) den Puffer
  const doc = await pdfjs.getDocument({ data: data.slice(), verbosity: 0 }).promise;
  const parts: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    parts.push(tc.items.map((it) => ('str' in it ? it.str : '')).join(' '));
  }
  return parts.join('\n').replace(/\s+/g, ' ');
}

export async function downloadBytes(download: Download): Promise<Uint8Array> {
  const path = await download.path();
  return new Uint8Array(await readFile(path));
}

/** Klickt einen Button, der einen Download auslöst, und liefert die Datei. */
export async function clickAndDownload(page: Page, click: () => Promise<void>): Promise<{ name: string; bytes: Uint8Array }> {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), click()]);
  return { name: download.suggestedFilename(), bytes: await downloadBytes(download) };
}

export async function gotoTab(page: Page, tab: 'rezepte' | 'wochenplan' | 'einkauf' | 'lager' | 'einstellungen') {
  // Tab-Leiste (iPhone/iPad hoch) bzw. Seitenleiste (iPad quer)
  const link = page.locator(`[data-testid="tab-${tab}"]:visible`).first();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`#/${tab}`));
}

export async function setStepper(page: Page, testId: string, value: number) {
  const input = page.getByTestId(testId);
  await input.fill(String(value));
  await input.press('Enter');
  await expect(input).toHaveValue(String(value));
}

declare global {
  interface Window {
    __shared?: { name: string; type: string; b64: string }[];
  }
}

/**
 * Ersetzt navigator.share durch eine Attrappe, die geteilte Dateien mitschneidet.
 * So wird der iOS-Pfad (Teilen-Menü mit Datei) geprüft, ohne dass ein System-Dialog erscheint.
 */
export async function captureShare(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.__shared = [];
    const toB64 = (buf: ArrayBuffer) => {
      const bytes = new Uint8Array(buf);
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s);
    };
    Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, value: (d: ShareData) => !!d.files?.length });
    Object.defineProperty(Navigator.prototype, 'share', {
      configurable: true,
      value: async (d: ShareData) => {
        for (const f of d.files ?? []) window.__shared!.push({ name: f.name, type: f.type, b64: toB64(await f.arrayBuffer()) });
      },
    });
  });
}

/** Entfernt die Web Share API, um den Download-Fallback zu testen. */
export async function disableShare(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'share', { configurable: true, value: undefined });
    Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, value: undefined });
  });
}

/** Klickt einen Teilen-Button und liefert die über navigator.share geteilte Datei. */
export async function clickAndShare(page: Page, click: () => Promise<void>): Promise<{ name: string; type: string; bytes: Uint8Array }> {
  const before = await page.evaluate(() => window.__shared?.length ?? 0);
  await click();
  await expect.poll(() => page.evaluate(() => window.__shared?.length ?? 0), { timeout: 30_000 }).toBeGreaterThan(before);
  const f = await page.evaluate(() => window.__shared![window.__shared!.length - 1]!);
  // Optional zum Ansehen ablegen: E2E_OUT=/pfad npx playwright test
  if (process.env.E2E_OUT) await writeFile(join(process.env.E2E_OUT, f.name), Buffer.from(f.b64, 'base64'));
  return { name: f.name, type: f.type, bytes: new Uint8Array(Buffer.from(f.b64, 'base64')) };
}
