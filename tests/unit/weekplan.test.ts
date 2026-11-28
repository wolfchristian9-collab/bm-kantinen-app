import { describe, expect, it } from 'vitest';
import { addEintrag, copyWeek, eintraegeFuer, moveEintrag, removeEintrag } from '../../src/domain/weekplan';
import type { Wochenplan } from '../../src/domain/types';

const leer = (id: string, startdatum: string): Wochenplan => ({ id, startdatum, standardPersonen: 80, eintraege: [] });

describe('Wochenplan', () => {
  it('fügt mehrere Rezepte pro Slot hinzu', () => {
    let p = addEintrag(leer('a', '2026-11-23'), '2026-11-23', 'mittagessen', 'r1');
    p = addEintrag(p, '2026-11-23', 'mittagessen', 'r2', 20);
    const e = eintraegeFuer(p, '2026-11-23', 'mittagessen');
    expect(e.map((x) => x.rezeptId)).toEqual(['r1', 'r2']);
    expect(e[0]?.personen).toBe(80);
    expect(e[1]?.personen).toBe(20);
  });

  it('verschiebt und entfernt', () => {
    let p = addEintrag(leer('a', '2026-11-23'), '2026-11-23', 'mittagessen', 'r1');
    const id = p.eintraege[0]!.id;
    p = moveEintrag(p, id, '2026-11-25', 'abendessen');
    expect(p.eintraege[0]).toMatchObject({ datum: '2026-11-25', mahlzeitSlot: 'abendessen' });
    p = removeEintrag(p, id);
    expect(p.eintraege).toHaveLength(0);
  });

  it('kopiert eine Woche in die Folgewoche', () => {
    let q = addEintrag(leer('a', '2026-11-23'), '2026-11-23', 'mittagessen', 'r1', 50);
    q = addEintrag(q, '2026-11-27', 'mittagessen', 'r2');
    const z = copyWeek(q, leer('b', '2026-11-30'), true);
    expect(z.eintraege.map((e) => e.datum)).toEqual(['2026-11-30', '2026-12-04']);
    expect(z.eintraege[0]?.personen).toBe(50);
    expect(z.eintraege[0]?.id).not.toBe(q.eintraege[0]?.id);
    expect(z.id).toBe('b');
  });
});
