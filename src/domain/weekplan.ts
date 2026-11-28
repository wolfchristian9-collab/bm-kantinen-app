import { addDays } from './dates';
import { uuid } from './ids';
import type { ID, ISODate, MahlzeitSlotId, Wochenplan, WochenplanEintrag } from './types';

/** Reine Funktionen für Wochenplan-Operationen (immutable). */

export function eintraegeFuer(plan: Wochenplan, datum: ISODate, slot: MahlzeitSlotId): WochenplanEintrag[] {
  return plan.eintraege
    .filter((e) => e.datum === datum && e.mahlzeitSlot === slot)
    .sort((a, b) => a.sortierung - b.sortierung);
}

function nextSortierung(plan: Wochenplan, datum: ISODate, slot: MahlzeitSlotId): number {
  return eintraegeFuer(plan, datum, slot).reduce((m, e) => Math.max(m, e.sortierung + 1), 0);
}

export function addEintrag(
  plan: Wochenplan,
  datum: ISODate,
  slot: MahlzeitSlotId,
  rezeptId: ID,
  personen: number = plan.standardPersonen,
): Wochenplan {
  const eintrag: WochenplanEintrag = {
    id: uuid(),
    datum,
    mahlzeitSlot: slot,
    rezeptId,
    personen,
    sortierung: nextSortierung(plan, datum, slot),
  };
  return { ...plan, eintraege: [...plan.eintraege, eintrag] };
}

export function updateEintrag(plan: Wochenplan, id: ID, patch: Partial<Omit<WochenplanEintrag, 'id'>>): Wochenplan {
  return { ...plan, eintraege: plan.eintraege.map((e) => (e.id === id ? { ...e, ...patch } : e)) };
}

export function removeEintrag(plan: Wochenplan, id: ID): Wochenplan {
  return { ...plan, eintraege: plan.eintraege.filter((e) => e.id !== id) };
}

export function moveEintrag(plan: Wochenplan, id: ID, datum: ISODate, slot: MahlzeitSlotId): Wochenplan {
  const sortierung = nextSortierung(plan, datum, slot);
  return updateEintrag(plan, id, { datum, mahlzeitSlot: slot, sortierung });
}

/**
 * Kopiert alle Einträge von `quelle` in `ziel` (Datum wird um die Wochendifferenz verschoben).
 * `ersetzen` = true leert das Ziel vorher, sonst werden die Einträge ergänzt.
 */
export function copyWeek(quelle: Wochenplan, ziel: Wochenplan, ersetzen: boolean): Wochenplan {
  const diffDays = Math.round(
    (Date.parse(`${ziel.startdatum}T12:00:00`) - Date.parse(`${quelle.startdatum}T12:00:00`)) / 86400000,
  );
  let result: Wochenplan = ersetzen ? { ...ziel, eintraege: [] } : { ...ziel, eintraege: [...ziel.eintraege] };
  const sorted = [...quelle.eintraege].sort((a, b) => a.datum.localeCompare(b.datum) || a.sortierung - b.sortierung);
  for (const e of sorted) {
    result = addEintrag(result, addDays(e.datum, diffDays), e.mahlzeitSlot, e.rezeptId, e.personen);
  }
  return result;
}

/** Setzt die Standard-Personenzahl; optional auch für alle Einträge, die bisher den alten Standard hatten. */
export function setStandardPersonen(plan: Wochenplan, personen: number, eintraegeMitziehen: boolean): Wochenplan {
  const alt = plan.standardPersonen;
  return {
    ...plan,
    standardPersonen: personen,
    eintraege: eintraegeMitziehen
      ? plan.eintraege.map((e) => (e.personen === alt ? { ...e, personen } : e))
      : plan.eintraege,
  };
}
