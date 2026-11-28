import { useMemo, useState } from 'preact/hooks';
import { repos } from '../../data';
import { toISODate } from '../../domain/dates';
import { uuid } from '../../domain/ids';
import { formatBasis, inventurDifferenz } from '../../domain/inventory';
import { positionKey, type Lagerbestand } from '../../domain/shopping';
import { EINHEITEN, type Einheit, type Lebensmittel } from '../../domain/types';
import { dimensionOf, formatMenge, toBase } from '../../domain/units';
import { DecimalInput, SearchField, Segmented, Sheet } from '../../ui/components';
import { toast } from '../../ui/dialogs';
import { IconPlus } from '../../ui/icons';
import { LebensmittelSheet } from '../settings/LebensmittelSheet';

export type BuchungsArt = 'zugang' | 'entnahme' | 'inventur';

const collator = new Intl.Collator('de', { sensitivity: 'base' });

/** Vorschlag für die Eingabeeinheit: vorhandener Bestand, sonst kg / l / Stück. */
export function standardEinheit(lm: Lebensmittel, bestand: Lagerbestand): Einheit {
  for (const e of ['kg', 'l', 'Stück'] as const) {
    if (Math.abs(bestand.get(positionKey(lm.id, dimensionOf(e))) ?? 0) > 1e-9) return e;
  }
  for (const [key, v] of bestand) {
    if (key.startsWith(`${lm.id}|einheit:`) && Math.abs(v) > 1e-9) return key.slice(key.indexOf(':') + 1) as Einheit;
  }
  return lm.basiseinheit === 'g' ? 'kg' : lm.basiseinheit === 'ml' ? 'l' : 'Stück';
}

/** Lagerbuchung: Zugang, Entnahme/Verdorben oder Inventur (Ist-Bestand). */
export function BuchungSheet(props: {
  lebensmittel?: Lebensmittel;
  art?: BuchungsArt;
  alleLebensmittel: readonly Lebensmittel[];
  bestand: Lagerbestand;
  onClose: () => void;
}) {
  const [lm, setLm] = useState<Lebensmittel | undefined>(props.lebensmittel);
  const [art, setArt] = useState<BuchungsArt>(props.art ?? 'zugang');
  const [menge, setMenge] = useState<number | undefined>(undefined);
  const [einheit, setEinheit] = useState<Einheit>(props.lebensmittel ? standardEinheit(props.lebensmittel, props.bestand) : 'kg');
  const [mhd, setMhd] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [neuesLm, setNeuesLm] = useState(false);

  const treffer = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('de');
    return props.alleLebensmittel
      .filter((l) => !s || l.name.toLocaleLowerCase('de').includes(s))
      .sort((a, b) => collator.compare(a.name, b.name))
      .slice(0, 40);
  }, [q, props.alleLebensmittel]);

  const waehlen = (l: Lebensmittel) => {
    setLm(l);
    setEinheit(standardEinheit(l, props.bestand));
  };


  const aktuell = lm ? props.bestand.get(positionKey(lm.id, dimensionOf(einheit))) ?? 0 : 0;
  const gueltig = !!lm && menge !== undefined && Number.isFinite(menge) && (art === 'inventur' ? menge >= 0 : menge > 0);

  const buchen = async () => {
    if (!lm || menge === undefined || !gueltig) return;
    setBusy(true);
    try {
      const datum = new Date().toISOString();
      if (art === 'zugang') {
        await repos().lager.buchen({ id: uuid(), lebensmittelId: lm.id, typ: 'einkauf', menge, einheit, datum, ...(mhd ? { mhd } : {}) });
        toast(`${formatMenge(menge, einheit)} ${lm.name} eingelagert`);
      } else if (art === 'entnahme') {
        const vorhanden = Math.max(0, aktuell);
        const ab = Math.min(vorhanden, toBase(menge, einheit).menge);
        if (ab <= 1e-9) {
          toast(`Kein Bestand von ${lm.name} in dieser Einheit`);
          return;
        }
        const base = toBase(1, einheit);
        await repos().lager.buchen({ id: uuid(), lebensmittelId: lm.id, typ: 'verdorben', menge: -ab / base.menge, einheit, datum });
        toast(`${formatMenge(ab / base.menge, einheit)} ${lm.name} ausgebucht`);
      } else {
        const diff = inventurDifferenz(props.bestand, lm.id, menge, einheit);
        if (!diff) {
          toast('Bestand unverändert');
        } else {
          await repos().lager.buchen({ id: uuid(), lebensmittelId: lm.id, typ: 'korrektur', menge: diff.menge, einheit: diff.einheit, datum });
          toast(`Bestand von ${lm.name} auf ${formatMenge(menge, einheit)} gesetzt`);
        }
      }
      props.onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={lm ? lm.name : 'Lebensmittel wählen'}
      onClose={props.onClose}
      testId="stock-booking"
      footer={
        lm && (
          <button type="button" class="btn btn-primary btn-block" disabled={!gueltig || busy} onClick={() => void buchen()} data-testid="stock-booking-save">
            {art === 'zugang' ? 'Einlagern' : art === 'entnahme' ? 'Ausbuchen' : 'Bestand setzen'}
          </button>
        )
      }
    >
      {!lm ? (
        <>
          <div class="flex mb-4">
            <div class="grow">
              <SearchField value={q} onInput={setQ} placeholder="Lebensmittel suchen" autoFocus />
            </div>
            <button
              type="button"
              class="btn btn-primary"
              aria-label="Neues Lebensmittel anlegen"
              onClick={() => setNeuesLm(true)}
              data-testid="stock-new-food"
            >
              <IconPlus /> Neu
            </button>
          </div>
          <ul class="list">
            {treffer.map((l) => (
              <li key={l.id}>
                <button type="button" class="row" onClick={() => waehlen(l)} data-testid="lm-option">
                  <span class="row-main">
                    <span class="row-title">{l.name}</span>
                    <span class="row-sub" style={{ display: 'block' }}>{l.kategorie}</span>
                  </span>
                </button>
              </li>
            ))}
            {q.trim() && !treffer.some((l) => l.name.toLocaleLowerCase('de') === q.trim().toLocaleLowerCase('de')) && (
              <li>
                <button type="button" class="row" onClick={() => setNeuesLm(true)}>
                  <IconPlus style={{ color: 'var(--tint)' }} />
                  <span class="row-main">„{q.trim()}“ als neues Lebensmittel anlegen</span>
                </button>
              </li>
            )}
          </ul>
        </>
      ) : (
        <>
          <div class="field">
            <Segmented
              label="Buchungsart"
              value={art}
              onChange={setArt}
              options={[
                { value: 'zugang', label: 'Zugang' },
                { value: 'entnahme', label: 'Entnahme' },
                { value: 'inventur', label: 'Inventur' },
              ]}
            />
          </div>
          <p class="small muted mb-4">
            {art === 'zugang' && 'Eingekaufte oder gelieferte Ware einlagern.'}
            {art === 'entnahme' && 'Verdorbene, weggeworfene oder anderweitig verbrauchte Ware ausbuchen.'}
            {art === 'inventur' && 'Gezählten Ist-Bestand eingeben – die Differenz wird als Korrektur gebucht.'}
            {' '}Aktuell: <strong data-testid="booking-current">{formatBasis(Math.max(0, aktuell), dimensionOf(einheit))}</strong>
          </p>
          <div class="form-grid">
            <label class="field">
              <span class="field-label">{art === 'inventur' ? 'Ist-Bestand' : 'Menge'}</span>
              <DecimalInput value={menge} onChange={setMenge} label="Menge" placeholder="0" testId="booking-amount" />
            </label>
            <label class="field">
              <span class="field-label">Einheit</span>
              <select class="select" value={einheit} data-testid="booking-unit" onChange={(e) => setEinheit((e.currentTarget as HTMLSelectElement).value as Einheit)}>
                {EINHEITEN.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {art === 'zugang' && (
            <label class="field">
              <span class="field-label">Mindesthaltbarkeit (optional)</span>
              <input class="input" type="date" value={mhd} min={toISODate(new Date())} onInput={(e) => setMhd((e.currentTarget as HTMLInputElement).value)} />
            </label>
          )}
          {!props.lebensmittel && (
            <button type="button" class="btn btn-plain" onClick={() => setLm(undefined)}>
              Anderes Lebensmittel wählen
            </button>
          )}
        </>
      )}
      {neuesLm && (
        <LebensmittelSheet
          initial={{ name: q.trim() }}
          onClose={() => setNeuesLm(false)}
          onSaved={(l) => {
            setQ('');
            waehlen(l);
          }}
        />
      )}
    </Sheet>
  );
}
