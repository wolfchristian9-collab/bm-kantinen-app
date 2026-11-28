import { autoTable, type CellInput } from 'jspdf-autotable';
import { formatDatum, formatDatumKurz, isoWeek, WOCHENTAG_LANG, weekdayIndex } from '../domain/dates';
import { ALLE_SLOTS, type MahlzeitSlotId, type Rezept, type Wochenplan } from '../domain/types';
import { eintraegeFuer } from '../domain/weekplan';
import { formatNumber } from '../domain/units';
import { addFooters, COLORS, MARGIN, newDoc, pdfText, toFile } from './common';

/** Wochenplan-PDF im A4-Querformat zum Aushängen: Tage als Spalten, Mahlzeiten als Zeilen. */
export function createWeekplanPdf(input: {
  plan: Wochenplan;
  rezepte: ReadonlyMap<string, Rezept>;
  tage: string[];
  slots: MahlzeitSlotId[];
}): File {
  const { plan, rezepte, tage, slots } = input;
  const doc = newDoc('landscape');
  const pageW = doc.internal.pageSize.getWidth();
  const kw = isoWeek(plan.startdatum);
  const letzterTag = tage[tage.length - 1] ?? plan.startdatum;

  // Kopf
  doc.setFillColor(...COLORS.tint);
  doc.rect(0, 0, pageW, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.text(pdfText(`Speiseplan · KW ${kw.woche}`), MARGIN, 16.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.text(pdfText(`${formatDatum(plan.startdatum)} – ${formatDatum(letzterTag)}`), pageW - MARGIN, 16.5, { align: 'right' });
  doc.setTextColor(...COLORS.text);

  const slotName = (id: MahlzeitSlotId) => ALLE_SLOTS.find((s) => s.id === id)?.name ?? id;
  const showSlotColumn = slots.length > 1;

  const head: CellInput[] = [
    ...(showSlotColumn ? [''] : []),
    ...tage.map((d) => pdfText(`${WOCHENTAG_LANG[weekdayIndex(d)]}\n${formatDatumKurz(d)}`)),
  ];
  const body: CellInput[][] = slots.map((slot) => [
    ...(showSlotColumn ? [{ content: pdfText(slotName(slot)), styles: { fontStyle: 'bold' as const, fillColor: COLORS.tintLight } }] : []),
    ...tage.map((d) => {
      const eintraege = eintraegeFuer(plan, d, slot);
      if (eintraege.length === 0) return { content: '–', styles: { textColor: COLORS.muted, halign: 'center' as const } };
      return pdfText(
        eintraege
          .map((e) => `${rezepte.get(e.rezeptId)?.titel ?? 'Gelöschtes Rezept'}\n(${formatNumber(e.personen, 0)} Pers.)`)
          .join('\n\n'),
      );
    }),
  ]);

  const usableW = pageW - 2 * MARGIN;
  const slotColW = showSlotColumn ? 30 : 0;
  const dayW = (usableW - slotColW) / Math.max(1, tage.length);
  const columnStyles: Record<number, { cellWidth: number }> = {};
  if (showSlotColumn) columnStyles[0] = { cellWidth: slotColW };
  tage.forEach((_, i) => (columnStyles[i + (showSlotColumn ? 1 : 0)] = { cellWidth: dayW }));

  autoTable(doc, {
    startY: 34,
    margin: { left: MARGIN, right: MARGIN, bottom: 16 },
    head: [head],
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: tage.length > 5 ? 11 : 13,
      cellPadding: 3.5,
      valign: 'top',
      textColor: COLORS.text,
      lineColor: COLORS.line,
      lineWidth: 0.3,
      minCellHeight: slots.length === 1 ? 60 : 28,
      overflow: 'linebreak',
    },
    headStyles: { fillColor: COLORS.tint, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center', valign: 'middle', minCellHeight: 14 },
    columnStyles,
  });

  addFooters(doc, `Wochenplan KW ${kw.woche}/${kw.jahr}`);
  return toFile(doc, `Wochenplan_KW${String(kw.woche).padStart(2, '0')}_${kw.jahr}.pdf`);
}
