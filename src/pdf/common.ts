import { jsPDF } from 'jspdf';
import { formatZeitpunkt } from '../domain/dates';

/**
 * Gemeinsame PDF-Hilfen. Es wird die eingebaute Schrift Helvetica (WinAnsi/CP1252) verwendet:
 * Sie enthält ä ö ü Ä Ö Ü ß € „ “ – · und wird von PDF-Readern korrekt als Text erkannt.
 * Zeichen außerhalb von CP1252 werden vorher ersetzt (siehe `pdfText`), damit nie „Zeichensalat“ entsteht.
 */

export const COLORS = {
  tint: [51, 153, 255] as [number, number, number],
  tintLight: [234, 244, 255] as [number, number, number],
  text: [20, 20, 20] as [number, number, number],
  muted: [110, 110, 115] as [number, number, number],
  line: [210, 210, 215] as [number, number, number],
};

// CP1252-Zeichen im Bereich 0x80–0x9F (Unicode-Codepunkte)
const CP1252_EXTRA = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019,
  0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

const ERSATZ: Record<string, string> = {
  '→': '->',
  '←': '<-',
  '≈': 'ca.',
  '≤': '<=',
  '≥': '>=',
  '×': 'x',
  '⅓': '1/3',
  '⅔': '2/3',
  ' ': ' ',
  ' ': ' ',
  ' ': ' ',
  '−': '-',
};

/** Macht beliebigen Text für die PDF-Standardschrift sicher. */
export function pdfText(s: string): string {
  let out = '';
  for (const ch of s.normalize('NFC')) {
    const cp = ch.codePointAt(0) ?? 63;
    if (ch === '\n' || ch === '\t' || (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || CP1252_EXTRA.has(cp)) {
      out += ERSATZ[ch] ?? ch;
    } else if (ERSATZ[ch]) out += ERSATZ[ch];
    else if (cp > 0xffff) out += ''; // Emoji u. ä. weglassen
    else out += '?';
  }
  return out;
}

export function newDoc(orientation: 'portrait' | 'landscape'): jsPDF {
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4', compress: true });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLORS.text);
  doc.setProperties({ creator: 'BM Kantinen App', author: 'BM Kantinen App' });
  doc.setLanguage('de-DE');
  return doc;
}

export const MARGIN = 14;

/** Fußzeile mit Seitenzahl und Erstellungsdatum auf allen Seiten. */
export function addFooters(doc: jsPDF, label: string): void {
  const pages = doc.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text(pdfText(`${label} · erstellt ${formatZeitpunkt(new Date().toISOString())}`), MARGIN, h - 8);
    doc.text(`Seite ${i} von ${pages}`, w - MARGIN, h - 8, { align: 'right' });
  }
  doc.setTextColor(...COLORS.text);
}

export function toFile(doc: jsPDF, name: string): File {
  const buf = doc.output('arraybuffer');
  return new File([buf], name, { type: 'application/pdf' });
}

/** Dateiname ohne problematische Zeichen: „Kartoffelsuppe_80-Personen.pdf“ */
export function safeFileName(s: string): string {
  return (
    s
      .normalize('NFC')
      .replace(/[\\/:*?"<>|]+/g, '')
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'export'
  );
}

export async function blobToUint8(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer());
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(new Uint8Array(fr.result as ArrayBuffer));
    fr.onerror = () => reject(fr.error ?? new Error('Lesefehler'));
    fr.readAsArrayBuffer(blob);
  });
}
