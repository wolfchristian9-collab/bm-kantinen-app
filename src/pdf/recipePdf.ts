import { autoTable } from 'jspdf-autotable';
import type { Lebensmittel, Rezept } from '../domain/types';
import { scaleZutaten } from '../domain/scaling';
import { formatMenge } from '../domain/units';
import { addFooters, blobToUint8, COLORS, MARGIN, newDoc, pdfText, safeFileName, toFile } from './common';

/** Rezept-PDF (A4 hoch): Foto, auf Personenzahl skalierte Zutaten, nummerierte Schritte. */
export async function createRecipePdf(
  rezept: Rezept,
  personen: number,
  lebensmittel: ReadonlyMap<string, Lebensmittel>,
  foto?: Blob,
): Promise<File> {
  const doc = newDoc('portrait');
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const contentW = pageW - 2 * MARGIN;
  let y = MARGIN + 4;

  // Titel
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.tint);
  const titel = doc.splitTextToSize(pdfText(rezept.titel), contentW) as string[];
  doc.text(titel, MARGIN, y + 4);
  y += titel.length * 9 + 2;

  // Metazeile
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.muted);
  const meta = [
    rezept.kategorie,
    rezept.zubereitungszeit ? `${rezept.zubereitungszeit} Min.` : '',
    `für ${personen} ${personen === 1 ? 'Person' : 'Personen'}`,
    personen !== rezept.basisPortionen ? `(Grundrezept: ${rezept.basisPortionen})` : '',
    rezept.tags.length ? rezept.tags.join(', ') : '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(pdfText(meta), MARGIN, y);
  y += 6;
  doc.setTextColor(...COLORS.text);

  // Foto
  if (foto) {
    try {
      const data = await blobToUint8(foto);
      const props = doc.getImageProperties(data);
      const maxH = 85;
      let w = contentW;
      let h = (props.height / props.width) * w;
      if (h > maxH) {
        h = maxH;
        w = (props.width / props.height) * h;
      }
      doc.addImage(data, 'JPEG', MARGIN, y, w, h, undefined, 'MEDIUM');
      y += h + 6;
    } catch (e) {
      // Foto nicht lesbar – PDF ohne Foto erzeugen
      console.warn('Foto konnte nicht ins PDF übernommen werden', e);
    }
  }

  // Zutaten
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(pdfText(`Zutaten für ${personen} ${personen === 1 ? 'Person' : 'Personen'}`), MARGIN, y + 4);
  y += 7;
  const zutaten = scaleZutaten(rezept, personen);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN },
    head: [['Menge', 'Zutat', 'Hinweis']],
    body: zutaten.map((z) => [
      pdfText(formatMenge(z.menge, z.einheit)),
      pdfText(lebensmittel.get(z.lebensmittelId)?.name ?? 'Unbekanntes Lebensmittel'),
      pdfText(z.notiz ?? ''),
    ]),
    styles: { font: 'helvetica', fontSize: 11, cellPadding: 2, textColor: COLORS.text, lineColor: COLORS.line, lineWidth: 0.1 },
    headStyles: { fillColor: COLORS.tint, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: COLORS.tintLight },
    columnStyles: { 0: { cellWidth: 32, halign: 'right', fontStyle: 'bold' }, 2: { textColor: COLORS.muted } },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

  // Schritte
  if (rezept.schritte.length) {
    if (y > pageH - 40) {
      doc.addPage();
      y = MARGIN + 4;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('Zubereitung', MARGIN, y);
    y += 7;
    doc.setFontSize(11);
    const textX = MARGIN + 10;
    const textW = contentW - 10;
    for (const s of rezept.schritte) {
      const lines = doc.splitTextToSize(pdfText(s.text + (s.dauerMinuten ? ` (ca. ${s.dauerMinuten} Min.)` : '')), textW) as string[];
      const blockH = lines.length * 5.2 + 3;
      if (y + blockH > pageH - 16) {
        doc.addPage();
        y = MARGIN + 4;
      }
      // Nummer im Kreis
      doc.setFillColor(...COLORS.tint);
      doc.circle(MARGIN + 3.2, y - 1.3, 3.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(9);
      doc.text(String(s.nummer), MARGIN + 3.2, y + 0.1, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...COLORS.text);
      doc.setFontSize(11);
      doc.text(lines, textX, y);
      y += blockH;
    }
  }

  addFooters(doc, `Rezept: ${rezept.titel}`);
  return toFile(doc, `${safeFileName(rezept.titel)}_${personen}-Personen.pdf`);
}
