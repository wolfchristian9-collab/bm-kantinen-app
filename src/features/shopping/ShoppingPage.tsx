import { useMemo, useState } from 'preact/hooks';
import { repos } from '../../data';
import { formatWoche, toISODate } from '../../domain/dates';
import { uuid } from '../../domain/ids';
import { berechneBestand, bestandAbzueglich, buchungsEinheit, formatBasis, verrechneLager } from '../../domain/inventory';
import {
  aggregateEinkauf,
  formatPosition,
  groupByKategorie,
  type EinkaufsKategorie,
  type EinkaufsPosition,
} from '../../domain/shopping';
import { EINHEITEN, LEBENSMITTEL_KATEGORIEN, type Einheit, type Einkaufsstatus, type Lagerbewegung, type Lebensmittel, type Zusatzposition } from '../../domain/types';
import { basiseinheitFuer, parseZusatz } from '../../domain/zusatz';
import { DecimalInput, EmptyState, Page, Sheet, Spinner, Toggle } from '../../ui/components';
import { confirmDialog, toast } from '../../ui/dialogs';
import { useQuery } from '../../ui/hooks';
import { IconBox, IconCalendar, IconCart, IconCheck, IconChecklist, IconDoc, IconPlus, IconTrash } from '../../ui/icons';
import { einkaufAlsZeilen, RemindersSheet } from './RemindersSheet';
import { navigate } from '../../router';
import { useFileShare } from '../../ui/share';
import { WeekNav } from '../weekplan/WeekNav';

/**
 * Lädt alles, was für die Einkaufsliste einer Woche nötig ist (auch für den PDF-Export).
 *
 * Mit Lager:
 * - bereits als gekocht gebuchte Einträge fehlen im Bedarf (ihr Verbrauch ist schon abgebucht),
 * - Einträge früherer Wochen, die ab heute noch gekocht werden, reservieren ihren Anteil am Bestand,
 * - der verbleibende Bestand wird vom Bedarf dieser Woche abgezogen.
 */
export async function ladeEinkaufsliste(montag: string) {
  const r = repos();
  const [settings, plan, rezepte, lebensmittel, plaene, protokoll, bewegungen] = await Promise.all([
    r.einstellungen.get(),
    r.wochenplaene.getByStartdatum(montag),
    r.rezepte.list(),
    r.lebensmittel.list(),
    r.wochenplaene.list(),
    r.kochen.list(),
    r.lager.listBewegungen(),
  ]);
  const rezeptMap = new Map(rezepte.map((x) => [x.id, x]));
  const lmMap = new Map(lebensmittel.map((x) => [x.id, x]));
  const gekocht = new Set(protokoll.flatMap((k) => (k.wochenplanEintragId ? [k.wochenplanEintragId] : [])));
  const lagerAn = settings.lagerBeruecksichtigen !== false;

  const eintraege = plan?.eintraege ?? [];
  const offeneEintraege = lagerAn ? eintraege.filter((e) => !gekocht.has(e.id)) : eintraege;
  const bedarf = aggregateEinkauf({ eintraege: offeneEintraege }, rezeptMap, lmMap);

  const status: Einkaufsstatus = plan ? await r.einkaufsstatus.get(plan.id) : { wochenplanId: '', abgehakt: [], zusatzpositionen: [] };
  const eingelagert = new Set(status.eingelagert ?? []);

  let positionen: EinkaufsPosition[];
  let gedeckt: EinkaufsPosition[] = [];
  if (lagerAn) {
    const heute = toISODate(new Date());
    const frueher = plaene
      .filter((p) => p.startdatum < montag)
      .flatMap((p) => p.eintraege)
      .filter((e) => e.datum >= heute && !gekocht.has(e.id));
    const verfuegbar = bestandAbzueglich(berechneBestand(bewegungen), aggregateEinkauf({ eintraege: frueher }, rezeptMap, lmMap));
    const v = verrechneLager(bedarf, verfuegbar);
    // Über die Liste eingekaufte und eingelagerte Ware bleibt als „erledigt“ in der Liste stehen
    // (statt unter „Aus dem Lager gedeckt“ zu verschwinden).
    positionen = [...v.offen, ...v.gedeckt.filter((p) => eingelagert.has(p.key)).map((p) => ({ ...p, eingelagert: true }))];
    gedeckt = v.gedeckt.filter((p) => !eingelagert.has(p.key));
  } else {
    positionen = bedarf.map((p) => (eingelagert.has(p.key) ? { ...p, eingelagert: true } : p));
  }
  const gruppen: EinkaufsKategorie[] = groupByKategorie(positionen, LEBENSMITTEL_KATEGORIEN);
  return {
    settings,
    plan,
    gruppen,
    gedeckt: groupByKategorie(gedeckt, LEBENSMITTEL_KATEGORIEN).flatMap((g) => g.positionen),
    status,
    lagerAn,
    anzahlGekocht: eintraege.length - offeneEintraege.length,
    anzahlPositionen: positionen.length,
  };
}

function loadHide(): boolean {
  try {
    return localStorage.getItem('einkauf.erledigteAusblenden') === '1';
  } catch {
    return false;
  }
}

export function ShoppingPage({ montag }: { montag: string }) {
  const { data, loading } = useQuery(
    () => ladeEinkaufsliste(montag),
    [montag],
    ['wochenplaene', 'rezepte', 'lebensmittel', 'einkaufsstatus', 'einstellungen', 'lagerbewegungen', 'kochprotokoll'],
  );
  const [neu, setNeu] = useState('');
  const [hide, setHide] = useState(loadHide);
  const [einlagern, setEinlagern] = useState<{ positionen: EinkaufsPosition[]; zusatz: Zusatzposition[] } | null>(null);
  const [erinnerungen, setErinnerungen] = useState(false);
  const share = useFileShare();

  const abgehakt = useMemo(() => {
    const set = new Set(data?.status.abgehakt ?? []);
    for (const g of data?.gruppen ?? []) for (const p of g.positionen) if (p.eingelagert) set.add(p.key);
    return set;
  }, [data]);

  if (loading && !data) return <Page title="Einkauf"><Spinner /></Page>;
  if (!data) return <Page title="Einkauf"><p>Fehler beim Laden.</p></Page>;
  const { settings, plan, gruppen, status, gedeckt, lagerAn } = data;
  const abgehaktePositionen = gruppen.flatMap((g) => g.positionen).filter((p) => abgehakt.has(p.key) && !p.eingelagert);
  const abgehakteZusatz = status.zusatzpositionen.filter((z) => z.erledigt && !z.eingelagert);
  const anzahlEinlagerbar = abgehaktePositionen.length + abgehakteZusatz.length;

  const saveStatus = async (fn: (s: Einkaufsstatus) => Einkaufsstatus) => {
    const p = plan ?? (await repos().wochenplaene.getOrCreate(montag));
    const current = await repos().einkaufsstatus.get(p.id);
    await repos().einkaufsstatus.save(fn(current));
  };

  const toggle = (p: EinkaufsPosition) => {
    if (p.eingelagert) {
      toast(`${p.name} ist bereits eingekauft und eingelagert. Korrekturen bitte im Lager buchen.`);
      return;
    }
    const key = p.key;
    void saveStatus((s) => ({
      ...s,
      abgehakt: s.abgehakt.includes(key) ? s.abgehakt.filter((k) => k !== key) : [...s.abgehakt, key],
    }));
  };

  const addZusatz = () => {
    const text = neu.trim();
    if (!text) return;
    setNeu('');
    void saveStatus((s) => ({ ...s, zusatzpositionen: [...s.zusatzpositionen, { id: uuid(), text, erledigt: false }] }));
  };

  const gesamt = data.anzahlPositionen + status.zusatzpositionen.length;
  const erledigt =
    gruppen.reduce((n, g) => n + g.positionen.filter((p) => abgehakt.has(p.key)).length, 0) +
    status.zusatzpositionen.filter((z) => z.erledigt).length;

  const zuruecksetzen = async () => {
    if (!(await confirmDialog({ title: 'Alle Häkchen entfernen?', confirmLabel: 'Zurücksetzen' }))) return;
    await saveStatus((s) => ({ ...s, abgehakt: [], zusatzpositionen: s.zusatzpositionen.map((z) => (z.eingelagert ? z : { ...z, erledigt: false })) }));
  };

  const pdf = () =>
    share.run(async () => {
      const { createShoppingPdf } = await import('../../pdf/shoppingPdf');
      return createShoppingPdf({ montag, wochentage: settings.wochentage, gruppen, status: { ...status, abgehakt: [...abgehakt] } });
    }, `Einkaufsliste ${formatWoche(montag, settings.wochentage)}`);

  const setHideP = (v: boolean) => {
    setHide(v);
    try {
      localStorage.setItem('einkauf.erledigteAusblenden', v ? '1' : '0');
    } catch {
      /* egal */
    }
  };

  return (
    <Page
      title="Einkauf"
      narrow
      actions={
        <>
          <button type="button" class="btn icon-btn" aria-label="Wochenplan öffnen" onClick={() => navigate(`/wochenplan/${montag}`)}>
            <IconCalendar />
          </button>
          <button
            type="button"
            class="btn icon-btn"
            aria-label="In Erinnerungen übernehmen"
            onClick={() => setErinnerungen(true)}
            disabled={gesamt === 0}
            data-testid="shopping-reminders"
          >
            <IconChecklist />
          </button>
          <button type="button" class="btn icon-btn" aria-label="Einkaufsliste als PDF" onClick={pdf} disabled={share.busy || gesamt === 0} data-testid="shopping-pdf">
            <IconDoc />
          </button>
        </>
      }
      extra={<WeekNav montag={montag} wochentage={settings.wochentage} onChange={(m) => navigate(`/einkauf/${m}`, { replace: true })} />}
    >
      {gesamt === 0 && (
        <EmptyState
          icon={<IconCart />}
          title="Nichts einzukaufen"
          text={
            (plan?.eintraege.length ?? 0) > 0
              ? 'Alle geplanten Gerichte dieser Woche sind bereits gekocht oder vollständig durch das Lager gedeckt.'
              : 'Für diese Woche sind noch keine Gerichte geplant. Die Einkaufsliste entsteht automatisch aus dem Wochenplan.'
          }
          action={
            <button type="button" class="btn btn-primary btn-lg" onClick={() => navigate(`/wochenplan/${montag}`)}>
              <IconCalendar /> Zum Wochenplan
            </button>
          }
        />
      )}

      {gesamt > 0 && (
        <div class="flex mb-4" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <span class="progress-line" style={{ margin: 0 }} data-testid="shopping-progress">
            {erledigt} von {gesamt} erledigt
          </span>
          <span class="flex">
            <span class="small muted">Erledigte ausblenden</span>
            <Toggle checked={hide} onChange={setHideP} label="Erledigte ausblenden" />
          </span>
        </div>
      )}

      {(gesamt > 0 || gedeckt.length > 0 || data.anzahlGekocht > 0) && (
        <div class="banner info" data-testid="stock-banner">
          <IconBox />
          <div class="banner-body">
            <strong>Lagerbestand {lagerAn ? 'wird abgezogen' : 'wird nicht berücksichtigt'}</strong>
            <span class="small">
              {lagerAn
                ? (gedeckt.length === 0
                    ? 'Vorhandene Bestände werden abgezogen'
                    : `${gedeckt.length} ${gedeckt.length === 1 ? 'Position ist' : 'Positionen sind'} bereits vorrätig`) +
                  (data.anzahlGekocht ? `, ${data.anzahlGekocht} bereits gekochte${data.anzahlGekocht === 1 ? 's Gericht' : ' Gerichte'} nicht mehr enthalten.` : '.')
                : 'Die Liste zeigt den vollen Bedarf der Woche.'}
            </span>
          </div>
          <Toggle
            checked={lagerAn}
            label="Lagerbestand berücksichtigen"
            onChange={(v) => void repos().einstellungen.update({ lagerBeruecksichtigen: v })}
          />
        </div>
      )}

      {gruppen.map((g) => {
        const sichtbar = g.positionen.filter((p) => !hide || !abgehakt.has(p.key));
        if (sichtbar.length === 0) return null;
        return (
          <section class="section" key={g.kategorie}>
            <h2 class="section-title">{g.kategorie}</h2>
            <ul class="list">
              {sichtbar.map((p) => {
                const checked = abgehakt.has(p.key);
                return (
                  <li key={p.key}>
                    <button
                      type="button"
                      class={`check-row ${checked ? 'checked' : ''}`}
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggle(p)}
                      data-testid="shopping-item"
                    >
                      <span class="checkbox">{checked && <IconCheck />}</span>
                      <span class="row-main">
                        <span class="row-title">{p.name}</span>
                        <span class="row-sub" style={{ display: 'block' }}>
                          {p.eingelagert && (
                            <span class="stored-note" data-testid="stored-note">
                              Eingekauft &amp; eingelagert ·{' '}
                            </span>
                          )}
                          {p.rezepte.join(', ')}
                        </span>
                      </span>
                      <span class="qty">
                        <span data-testid="shopping-qty">{formatPosition(p)}</span>
                        {p.lagerBasis ? (
                          <span class="qty-sub" data-testid="shopping-stock-note">
                            {formatBasis(p.lagerBasis, p.dimension)} aus Lager
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {(plan || gesamt > 0) && (
        <section class="section">
          <h2 class="section-title">Zusätzlich</h2>
          <div class="list">
            {status.zusatzpositionen
              .filter((z) => !hide || !z.erledigt)
              .map((z) => (
                <div class="flex" key={z.id} style={{ borderBottom: '0.5px solid var(--separator)' }}>
                  <button
                    type="button"
                    class={`check-row ${z.erledigt ? 'checked' : ''}`}
                    role="checkbox"
                    aria-checked={z.erledigt}
                    data-testid="extra-item"
                    onClick={() => {
                      if (z.eingelagert) {
                        toast(`${z.text} ist bereits eingekauft und eingelagert. Korrekturen bitte im Lager buchen.`);
                        return;
                      }
                      void saveStatus((s) => ({
                        ...s,
                        zusatzpositionen: s.zusatzpositionen.map((x) => (x.id === z.id ? { ...x, erledigt: !x.erledigt } : x)),
                      }));
                    }}
                  >
                    <span class="checkbox">{z.erledigt && <IconCheck />}</span>
                    <span class="row-main">
                      <span class="row-title">{z.text}</span>
                      {z.eingelagert && (
                        <span class="row-sub stored-note" style={{ display: 'block' }} data-testid="stored-note">
                          Eingekauft &amp; eingelagert
                        </span>
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    class="btn icon-btn"
                    aria-label={`„${z.text}“ entfernen`}
                    style={{ color: 'var(--danger)' }}
                    onClick={() => void saveStatus((s) => ({ ...s, zusatzpositionen: s.zusatzpositionen.filter((x) => x.id !== z.id) }))}
                  >
                    <IconTrash />
                  </button>
                </div>
              ))}
            <form
              class="add-row"
              onSubmit={(e) => {
                e.preventDefault();
                addZusatz();
              }}
            >
              <input
                class="input"
                value={neu}
                placeholder="z. B. Servietten, 2 Kisten Wasser"
                aria-label="Zusätzliche Position"
                enterKeyHint="done"
                data-testid="extra-input"
                onInput={(e) => setNeu((e.currentTarget as HTMLInputElement).value)}
              />
              <button type="submit" class="btn btn-primary" aria-label="Position hinzufügen" disabled={!neu.trim()}>
                <IconPlus />
              </button>
            </form>
          </div>
        </section>
      )}

      {gedeckt.length > 0 && (
        <section class="section">
          <h2 class="section-title">Schon vorrätig – nicht kaufen</h2>
          <ul class="list" data-testid="covered-list">
            {gedeckt.map((p) => (
              <li key={p.key} class="row" data-testid="covered-item">
                <IconBox width={20} height={20} style={{ color: 'var(--tint)', flexShrink: 0 }} />
                <span class="row-main">
                  <span class="row-title">{p.name}</span>
                  <span class="row-sub" style={{ display: 'block' }}>
                    {p.rezepte.join(', ')}
                  </span>
                </span>
                <span class="qty muted">{formatPosition(p)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {anzahlEinlagerbar > 0 && (
        <button
          type="button"
          class="btn btn-primary btn-block mb-4"
          onClick={() => setEinlagern({ positionen: abgehaktePositionen, zusatz: abgehakteZusatz })}
          data-testid="store-checked"
        >
          <IconBox /> Abgehakte einlagern ({anzahlEinlagerbar})
        </button>
      )}
      {(abgehaktePositionen.length > 0 || status.zusatzpositionen.some((z) => z.erledigt && !z.eingelagert)) && (
        <button type="button" class="btn btn-block" onClick={() => void zuruecksetzen()}>
          Alle Häkchen zurücksetzen
        </button>
      )}
      {einlagern && (
        <EinlagernSheet
          positionen={einlagern.positionen}
          zusatz={einlagern.zusatz}
          onClose={() => setEinlagern(null)}
          onDone={(keys, zusatzIds) => {
            setEinlagern(null);
            void saveStatus((s) => ({
              ...s,
              abgehakt: s.abgehakt.filter((k) => !keys.includes(k)),
              eingelagert: [...new Set([...(s.eingelagert ?? []), ...keys])],
              zusatzpositionen: s.zusatzpositionen.map((z) => (zusatzIds.includes(z.id) ? { ...z, erledigt: true, eingelagert: true } : z)),
            }));
          }}
        />
      )}
      {erinnerungen && (
        <RemindersSheet
          zeilen={einkaufAlsZeilen(gruppen, abgehakt, status.zusatzpositionen)}
          titel={`Einkaufsliste ${formatWoche(montag, settings.wochentage)}`}
          onClose={() => setErinnerungen(false)}
        />
      )}
      {share.sheet}
    </Page>
  );
}

interface ZusatzZeile {
  id: string;
  text: string;
  aktiv: boolean;
  name: string;
  menge: number | undefined;
  einheit: Einheit;
}

const gleicherName = (a: string, b: string) => a.trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de');

/**
 * Abgehakte (eingekaufte) Positionen als Zugang ins Lager buchen; Mengen sind änderbar.
 * Zusätzliche Freitext-Positionen werden einem Lebensmittel zugeordnet („2 Kisten Wasser“ → Wasser, 2 Stück);
 * gibt es das Lebensmittel noch nicht, wird es beim Einlagern angelegt.
 */
function EinlagernSheet(props: {
  positionen: EinkaufsPosition[];
  zusatz: Zusatzposition[];
  onClose: () => void;
  onDone: (keys: string[], zusatzIds: string[]) => void;
}) {
  const { data: lebensmittel } = useQuery(() => repos().lebensmittel.list(), [], ['lebensmittel']);
  const [mengen, setMengen] = useState<Record<string, number | undefined>>(() =>
    Object.fromEntries(props.positionen.map((p) => [p.key, p.anzeigeMenge])),
  );
  const [aktiv, setAktiv] = useState<Record<string, boolean>>(() => Object.fromEntries(props.positionen.map((p) => [p.key, true])));
  const [zusatz, setZusatz] = useState<ZusatzZeile[]>(() =>
    props.zusatz.map((z) => {
      const a = parseZusatz(z.text);
      return { id: z.id, text: z.text, aktiv: true, name: a.name, menge: a.menge ?? 1, einheit: a.einheit ?? 'Stück' };
    }),
  );
  const [busy, setBusy] = useState(false);
  const auswahl = props.positionen.filter((p) => aktiv[p.key] && (mengen[p.key] ?? 0) > 0);
  const zusatzAuswahl = zusatz.filter((z) => z.aktiv && z.name.trim() && (z.menge ?? 0) > 0);
  const anzahl = auswahl.length + zusatzAuswahl.length;
  const vorhanden = (name: string): Lebensmittel | undefined => lebensmittel?.find((l) => gleicherName(l.name, name));
  const setZeile = (id: string, patch: Partial<ZusatzZeile>) => setZusatz((zs) => zs.map((z) => (z.id === id ? { ...z, ...patch } : z)));

  const buchen = async () => {
    if (busy || anzahl === 0) return;
    setBusy(true);
    try {
      const datum = new Date().toISOString();
      const list: Lagerbewegung[] = auswahl.map((p) => {
        const unveraendert = mengen[p.key] === p.anzeigeMenge;
        return {
          id: uuid(),
          lebensmittelId: p.lebensmittelId,
          typ: 'einkauf',
          // unveränderte Menge exakt (ungerundet) buchen, damit nach dem Kochen kein Rundungsrest bleibt
          menge: unveraendert ? p.mengeBasis : mengen[p.key] ?? 0,
          einheit: unveraendert ? buchungsEinheit(p.dimension) : ((p.anzeigeEinheit || buchungsEinheit(p.dimension)) as Einheit),
          datum,
          notiz: 'Einkaufsliste',
        };
      });
      let neuAngelegt = 0;
      for (const z of zusatzAuswahl) {
        const name = z.name.trim();
        let lm = await repos().lebensmittel.findByName(name);
        if (!lm) {
          lm = { id: uuid(), name, kategorie: 'Sonstiges', basiseinheit: basiseinheitFuer(z.einheit) };
          await repos().lebensmittel.save(lm);
          neuAngelegt++;
        }
        list.push({
          id: uuid(),
          lebensmittelId: lm.id,
          typ: 'einkauf',
          menge: z.menge ?? 0,
          einheit: z.einheit,
          datum,
          notiz: gleicherName(z.text, name) ? 'Einkaufsliste' : `Einkaufsliste: ${z.text}`,
        });
      }
      await repos().lager.buchenMehrere(list);
      toast(
        `${list.length} ${list.length === 1 ? 'Position' : 'Positionen'} eingelagert` +
          (neuAngelegt ? ` (${neuAngelegt} ${neuAngelegt === 1 ? 'Lebensmittel' : 'Lebensmittel'} neu angelegt)` : ''),
      );
      props.onDone(
        auswahl.map((p) => p.key),
        zusatzAuswahl.map((z) => z.id),
      );
    } finally {
      setBusy(false);
    }
  };

  const knopf = (testId: string, label: string, extraClass = '') => (
    <button
      type="button"
      class={`btn btn-primary btn-block ${extraClass}`}
      disabled={anzahl === 0 || busy}
      onClick={() => void buchen()}
      data-testid={testId}
    >
      {label}
    </button>
  );

  return (
    <Sheet
      title="Ins Lager buchen"
      onClose={props.onClose}
      testId="store-sheet"
      footer={knopf('store-confirm', `${anzahl} ${anzahl === 1 ? 'Position' : 'Positionen'} einlagern`)}
    >
      <p class="small muted mb-4">Gekaufte Mengen prüfen und bei Bedarf anpassen. Die Positionen bleiben danach als „eingekauft &amp; eingelagert“ abgehakt in der Liste.</p>
      {props.positionen.length > 0 && (
        <ul class="list">
          {props.positionen.map((p) => (
            <li key={p.key} class="row">
              <Toggle checked={!!aktiv[p.key]} label={`${p.name} einlagern`} onChange={(v) => setAktiv({ ...aktiv, [p.key]: v })} />
              <span class="row-main row-title">{p.name}</span>
              <DecimalInput class="qty-input" value={mengen[p.key]} label={`Menge ${p.name}`} onChange={(v) => setMengen({ ...mengen, [p.key]: v })} />
              <span class="muted" style={{ minWidth: '2.5em' }}>{p.anzeigeEinheit}</span>
            </li>
          ))}
        </ul>
      )}
      {zusatz.length > 0 && (
        <>
          <h3 class="section-title" style={{ paddingLeft: 0 }}>Zusätzlich gekauft</h3>
          <datalist id="einlagern-lm-namen">
            {(lebensmittel ?? []).map((l) => (
              <option key={l.id} value={l.name} />
            ))}
          </datalist>
          <ul class="list">
            {zusatz.map((z) => {
              const lm = vorhanden(z.name);
              return (
                <li key={z.id} class="extra-store-row" data-testid="store-extra">
                  <div class="row">
                    <Toggle checked={z.aktiv} label={`${z.text} einlagern`} onChange={(v) => setZeile(z.id, { aktiv: v })} />
                    <span class="row-main">
                      <span class="row-title">{z.text}</span>
                      <span class="row-sub" style={{ display: 'block' }} data-testid="store-extra-hint">
                        {!z.name.trim()
                          ? 'Bitte Lebensmittel angeben'
                          : lm
                            ? `→ ${lm.name} (${lm.kategorie})`
                            : `→ „${z.name.trim()}“ wird als neues Lebensmittel angelegt`}
                      </span>
                    </span>
                  </div>
                  {z.aktiv && (
                    <div class="extra-store-fields">
                      <input
                        class="input"
                        list="einlagern-lm-namen"
                        value={z.name}
                        aria-label={`Lebensmittel für ${z.text}`}
                        placeholder="Lebensmittel"
                        data-testid="store-extra-name"
                        onInput={(e) => setZeile(z.id, { name: (e.currentTarget as HTMLInputElement).value })}
                      />
                      <DecimalInput class="qty-input" value={z.menge} label={`Menge ${z.text}`} onChange={(v) => setZeile(z.id, { menge: v })} />
                      <select
                        class="select"
                        value={z.einheit}
                        aria-label={`Einheit ${z.text}`}
                        data-testid="store-extra-unit"
                        onChange={(e) => setZeile(z.id, { einheit: (e.currentTarget as HTMLSelectElement).value as Einheit })}
                      >
                        {EINHEITEN.map((e) => (
                          <option key={e} value={e}>
                            {e}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {/* zusätzlich am Listenende – auf dem iPhone ohne Scrollen zur Fußleiste erreichbar */}
      {knopf('store-confirm-inline', 'Einlagern', 'mt-4')}
    </Sheet>
  );
}
