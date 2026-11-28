import { useMemo, useState } from 'preact/hooks';
import { repos } from '../../data';
import { formatDatumKurz, formatZeitpunkt, toISODate } from '../../domain/dates';
import { berechneBestand, formatBasis, istLeer, parseBestandKey } from '../../domain/inventory';
import type { Lagerbestand } from '../../domain/shopping';
import { LAGERBEWEGUNG_TYP_NAME, LEBENSMITTEL_KATEGORIEN, type Lagerbewegung, type Lebensmittel } from '../../domain/types';
import { formatMenge, type Dimension } from '../../domain/units';
import { EmptyState, Page, SearchField, Sheet, Spinner } from '../../ui/components';
import { confirmDialog, toast } from '../../ui/dialogs';
import { useQuery } from '../../ui/hooks';
import { IconBox, IconPlus, IconTrash, IconWarning } from '../../ui/icons';
import { BuchungSheet, type BuchungsArt } from './BuchungSheet';

const collator = new Intl.Collator('de', { sensitivity: 'base' });

interface Bestandszeile {
  dimension: Dimension;
  menge: number;
}

/** Bestände eines Lebensmittels (je Einheiten-Dimension), nur Werte ≠ 0. */
function bestaendeVon(bestand: Lagerbestand, id: string): Bestandszeile[] {
  const out: Bestandszeile[] = [];
  for (const [key, menge] of bestand) {
    const k = parseBestandKey(key);
    if (k.lebensmittelId === id && !istLeer(menge, k.dimension)) out.push({ dimension: k.dimension, menge });
  }
  return out;
}

/** Nächstes MHD aus den Zugängen (nur solange Bestand vorhanden). */
function naechstesMhd(bewegungen: readonly Lagerbewegung[], id: string): string | undefined {
  let min: string | undefined;
  for (const b of bewegungen) if (b.lebensmittelId === id && b.typ === 'einkauf' && b.mhd && (!min || b.mhd < min)) min = b.mhd;
  return min;
}

export function InventoryPage() {
  const { data } = useQuery(
    async () => {
      const r = repos();
      const [lebensmittel, bewegungen] = await Promise.all([r.lebensmittel.list(), r.lager.listBewegungen()]);
      return { lebensmittel, bewegungen, bestand: berechneBestand(bewegungen) };
    },
    [],
    ['lebensmittel', 'lagerbewegungen'],
  );
  const [q, setQ] = useState('');
  const [buchung, setBuchung] = useState<{ lebensmittel?: Lebensmittel; art?: BuchungsArt } | null>(null);
  const [detail, setDetail] = useState<Lebensmittel | null>(null);
  const heute = toISODate(new Date());

  const gruppen = useMemo(() => {
    if (!data) return [];
    const s = q.trim().toLocaleLowerCase('de');
    const map = new Map<string, { lm: Lebensmittel; zeilen: Bestandszeile[]; mhd?: string }[]>();
    for (const lm of data.lebensmittel) {
      const zeilen = bestaendeVon(data.bestand, lm.id);
      if (s ? !lm.name.toLocaleLowerCase('de').includes(s) : zeilen.length === 0) continue;
      const list = map.get(lm.kategorie) ?? [];
      list.push({ lm, zeilen, mhd: zeilen.length ? naechstesMhd(data.bewegungen, lm.id) : undefined });
      map.set(lm.kategorie, list);
    }
    const order = LEBENSMITTEL_KATEGORIEN as readonly string[];
    const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : 999);
    return [...map.entries()]
      .sort(([a], [b]) => rank(a) - rank(b) || collator.compare(a, b))
      .map(([kategorie, list]) => ({ kategorie, list: list.sort((a, b) => collator.compare(a.lm.name, b.lm.name)) }));
  }, [data, q]);

  const anzahlMitBestand = useMemo(
    () => (data ? data.lebensmittel.filter((l) => bestaendeVon(data.bestand, l.id).some((z) => z.menge > 0)).length : 0),
    [data],
  );

  return (
    <Page
      title="Lager"
      narrow
      actions={
        <button type="button" class="btn btn-primary" onClick={() => setBuchung({})} data-testid="stock-add">
          <IconPlus /> Zugang
        </button>
      }
      extra={<SearchField value={q} onInput={setQ} placeholder="Lebensmittel suchen" />}
    >
      {!data ? (
        <Spinner />
      ) : gruppen.length === 0 && !q.trim() ? (
        <EmptyState
          icon={<IconBox />}
          title="Das Lager ist leer"
          text="Buche Ware über „Zugang“ ein oder in der Einkaufsliste über „Abgehakte einlagern“. Wird ein Gericht als gekocht markiert, bucht die App die Zutaten automatisch ab, und die Einkaufsliste zieht vorhandene Bestände ab."
          action={
            <button type="button" class="btn btn-primary btn-lg" onClick={() => setBuchung({})}>
              <IconPlus /> Ersten Zugang buchen
            </button>
          }
        />
      ) : (
        <>
          {!q.trim() && (
            <p class="small muted mb-4" data-testid="stock-summary">
              {anzahlMitBestand} {anzahlMitBestand === 1 ? 'Lebensmittel' : 'Lebensmittel'} auf Lager · Tippen für Verlauf, Entnahme oder Inventur
            </p>
          )}
          {gruppen.length === 0 && <p class="muted">Keine Treffer.</p>}
          {gruppen.map((g) => (
            <section class="section" key={g.kategorie}>
              <h2 class="section-title">{g.kategorie}</h2>
              <ul class="list">
                {g.list.map(({ lm, zeilen, mhd }) => (
                  <li key={lm.id}>
                    <button type="button" class="row" onClick={() => setDetail(lm)} data-testid="stock-item">
                      <span class="row-main">
                        <span class="row-title">{lm.name}</span>
                        {mhd && (
                          <span class={`row-sub ${mhd < heute ? 'text-danger' : ''}`} style={{ display: 'block' }}>
                            {mhd < heute && <IconWarning width={13} height={13} />} MHD ab {formatDatumKurz(mhd)}
                          </span>
                        )}
                      </span>
                      <span class={`qty ${zeilen.some((z) => z.menge < 0) ? 'text-danger' : ''}`} data-testid="stock-qty">
                        {zeilen.length ? zeilen.map((z) => formatBasis(z.menge, z.dimension)).join(' · ') : '–'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {detail && data && (
        <LagerDetailSheet
          lebensmittel={detail}
          bewegungen={data.bewegungen.filter((b) => b.lebensmittelId === detail.id)}
          zeilen={bestaendeVon(data.bestand, detail.id)}
          onClose={() => setDetail(null)}
          onBuchen={(art) => {
            setDetail(null);
            setBuchung({ lebensmittel: detail, art });
          }}
        />
      )}
      {buchung && data && (
        <BuchungSheet
          lebensmittel={buchung.lebensmittel}
          art={buchung.art}
          alleLebensmittel={data.lebensmittel}
          bestand={data.bestand}
          onClose={() => setBuchung(null)}
        />
      )}
    </Page>
  );
}

function vorzeichenMenge(b: Lagerbewegung): string {
  return `${b.menge >= 0 ? '+' : '−'}${formatMenge(Math.abs(b.menge), b.einheit)}`;
}

function LagerDetailSheet(props: {
  lebensmittel: Lebensmittel;
  bewegungen: Lagerbewegung[];
  zeilen: Bestandszeile[];
  onClose: () => void;
  onBuchen: (art: BuchungsArt) => void;
}) {
  const verlauf = [...props.bewegungen].sort((a, b) => b.datum.localeCompare(a.datum)).slice(0, 50);

  const stornieren = async (b: Lagerbewegung) => {
    const ok = await confirmDialog({
      title: 'Buchung löschen?',
      message: `${LAGERBEWEGUNG_TYP_NAME[b.typ]} ${vorzeichenMenge(b)} vom ${formatZeitpunkt(b.datum)} wird entfernt und der Bestand entsprechend korrigiert.`,
      confirmLabel: 'Löschen',
      destructive: true,
    });
    if (!ok) return;
    await repos().lager.loeschen(b.id);
    toast('Buchung gelöscht');
  };

  return (
    <Sheet title={props.lebensmittel.name} onClose={props.onClose} testId="stock-detail">
      <div class="stock-total mb-4">
        <span class="muted small">Bestand</span>
        <strong data-testid="stock-detail-qty">
          {props.zeilen.length ? props.zeilen.map((z) => formatBasis(z.menge, z.dimension)).join(' · ') : '0'}
        </strong>
      </div>
      <div class="btn-row mb-4">
        <button type="button" class="btn btn-primary grow" onClick={() => props.onBuchen('zugang')}>
          Zugang
        </button>
        <button type="button" class="btn grow" onClick={() => props.onBuchen('entnahme')} data-testid="stock-withdraw">
          Entnahme
        </button>
        <button type="button" class="btn grow" onClick={() => props.onBuchen('inventur')} data-testid="stock-count">
          Inventur
        </button>
      </div>
      <h3 class="section-title" style={{ paddingLeft: 0 }}>Verlauf</h3>
      {verlauf.length === 0 ? (
        <p class="muted">Noch keine Buchungen.</p>
      ) : (
        <ul class="list" data-testid="stock-history">
          {verlauf.map((b) => (
            <li key={b.id} class="flex" style={{ gap: 0 }}>
              <div class="row">
                <span class="row-main">
                  <span class="row-title">
                    {LAGERBEWEGUNG_TYP_NAME[b.typ]}
                    {b.notiz ? ` · ${b.notiz}` : ''}
                  </span>
                  <span class="row-sub" style={{ display: 'block' }}>
                    {formatZeitpunkt(b.datum)}
                    {b.mhd ? ` · MHD ${formatDatumKurz(b.mhd)}` : ''}
                  </span>
                </span>
                <span class={`qty ${b.menge < 0 ? 'text-danger' : 'text-ok'}`}>{vorzeichenMenge(b)}</span>
              </div>
              <button type="button" class="btn icon-btn" style={{ color: 'var(--danger)' }} aria-label="Buchung löschen" onClick={() => void stornieren(b)}>
                <IconTrash />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
