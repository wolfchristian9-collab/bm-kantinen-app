import { autoTable } from 'jspdf-autotable';
import { formatWoche, isoWeek } from '../domain/dates';
import { formatPosition, type EinkaufsKategorie } from '../domain/shopping';
import type { Einkaufsstatus, Wochentage } from '../domain/types';
import { addFooters, COLORS, MARGIN, newDoc, pdfText, toFile } from './common';

/** Einkaufslisten-PDF (A4 hoch): nach Kategorie gruppiert, mit Checkboxen. */
export function createShoppingPdf(input: {
  montag: string;
  wochentage: Wochentage;
  gruppen: EinkaufsKategorie[];
  status: Einkaufsstatus;
}): File {
  const { montag, wochentage, gruppen, status } = input;
  const doc = newDoc('portrait');
  const pageH = doc.internal.pageSize.getHeight();
  const kw = isoWeek(montag);
  const abgehakt = new Set(status.abgehakt);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.tint);
  doc.text('Einkaufsliste', MARGIN, MARGIN + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(...COLORS.muted);
  doc.text(pdfText(formatWoche(montag, wochentage)), MARGIN, MARGIN + 13);
  doc.setTextColor(...COLORS.text);
  let y = MARGIN + 20;

  type Row = { checked: boolean; cells: string[] };
  const section = (titel: string, rows: Row[]) => {
    if (rows.length === 0) return;
    if (y > pageH - 40) {
      doc.addPage();
      y = MARGIN + 4;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...COLORS.tint);
    doc.text(pdfText(titel), MARGIN, y + 4);
    doc.setTextColor(...COLORS.text);
    autoTable(doc, {
      startY: y + 6,
      margin: { left: MARGIN, right: MARGIN, bottom: 16 },
      body: rows.map((r) => ['', ...r.cells]),
      theme: 'plain',
      styles: { font: 'helvetica', fontSize: 11, cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 }, textColor: COLORS.text, valign: 'middle' },
      columnStyles: {
        0: { cellWidth: 9 },
        1: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
        2: { cellWidth: 60 },
        3: { textColor: COLORS.muted, fontSize: 8.5 },
      },
      didParseCell: (d) => {
        const row = rows[d.row.index];
        if (d.section === 'body' && row?.checked && d.column.index > 0) d.cell.styles.textColor = COLORS.muted;
      },
      didDrawCell: (d) => {
        if (d.section !== 'body') return;
        // feine Trennlinie
        doc.setDrawColor(...COLORS.line);
        doc.setLineWidth(0.1);
        doc.line(d.cell.x, d.cell.y + d.cell.height, d.cell.x + d.cell.width, d.cell.y + d.cell.height);
        if (d.column.index !== 0) return;
        const size = 4.6;
        const x = d.cell.x + 2;
        const cy = d.cell.y + d.cell.height / 2 - size / 2;
        doc.setDrawColor(...COLORS.text);
        doc.setLineWidth(0.35);
        doc.roundedRect(x, cy, size, size, 0.8, 0.8, 'S');
        if (rows[d.row.index]?.checked) {
          doc.setDrawColor(...COLORS.tint);
          doc.setLineWidth(0.7);
          doc.line(x + 0.9, cy + 2.4, x + 1.9, cy + 3.6);
          doc.line(x + 1.9, cy + 3.6, x + 3.8, cy + 1.0);
        }
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  };

  for (const g of gruppen) {
    section(
      g.kategorie,
      g.positionen.map((p) => ({
        checked: abgehakt.has(p.key),
        cells: [pdfText(formatPosition(p)), pdfText(p.name), pdfText(p.rezepte.join(', '))],
      })),
    );
  }
  section(
    'Zusätzlich',
    status.zusatzpositionen.map((z) => ({ checked: z.erledigt, cells: ['', pdfText(z.text), ''] })),
  );

  if (gruppen.length === 0 && status.zusatzpositionen.length === 0) {
    doc.setFontSize(12);
    doc.text('Keine Positionen für diese Woche.', MARGIN, y + 6);
  }

  addFooters(doc, `Einkaufsliste KW ${kw.woche}/${kw.jahr}`);
  return toFile(doc, `Einkaufsliste_KW${String(kw.woche).padStart(2, '0')}_${kw.jahr}.pdf`);
}
