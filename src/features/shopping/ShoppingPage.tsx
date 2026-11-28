import { useMemo, useState } from 'preact/hooks';
import { repos } from '../../data';
import { formatWoche } from '../../domain/dates';
import { uuid } from '../../domain/ids';
import { aggregateEinkauf, bedarfAbzueglichBestand, formatPosition, groupByKategorie, type EinkaufsKategorie } from '../../domain/shopping';
import { LEBENSMITTEL_KATEGORIEN, type Einkaufsstatus } from '../../domain/types';
import { EmptyState, Page, Spinner, Toggle } from '../../ui/components';
import { confirmDialog } from '../../ui/dialogs';
import { useQuery } from '../../ui/hooks';
import { IconCalendar, IconCart, IconCheck, IconDoc, IconPlus, IconTrash } from '../../ui/icons';
import { navigate } from '../../router';
import { useFileShare } from '../../ui/share';
import { WeekNav } from '../weekplan/WeekNav';

/** Lädt alles, was für die Einkaufsliste einer Woche nötig ist (auch für den PDF-Export). */
export async function ladeEinkaufsliste(montag: string) {
  const r = repos();
  const [settings, plan, rezepte, lebensmittel] = await Promise.all([
    r.einstellungen.get(),
    r.wochenplaene.getByStartdatum(montag),
    r.rezepte.list(),
    r.lebensmittel.list(),
  ]);
  const bedarf = plan
    ? aggregateEinkauf(plan, new Map(rezepte.map((x) => [x.id, x])), new Map(lebensmittel.map((x) => [x.id, x])))
    : [];
  // Hook für die Lagerverwaltung: vorerst Lagerbestand = 0 (leere Map)
  const positionen = bedarfAbzueglichBestand(bedarf);
  const gruppen: EinkaufsKategorie[] = groupByKategorie(positionen, LEBENSMITTEL_KATEGORIEN);
  const status: Einkaufsstatus = plan ? await r.einkaufsstatus.get(plan.id) : { wochenplanId: '', abgehakt: [], zusatzpositionen: [] };
  return { settings, plan, gruppen, status, anzahlPositionen: positionen.length };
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
    ['wochenplaene', 'rezepte', 'lebensmittel', 'einkaufsstatus', 'einstellungen'],
  );
  const [neu, setNeu] = useState('');
  const [hide, setHide] = useState(loadHide);
  const share = useFileShare();

  const abgehakt = useMemo(() => new Set(data?.status.abgehakt ?? []), [data]);

  if (loading && !data) return <Page title="Einkauf"><Spinner /></Page>;
  if (!data) return <Page title="Einkauf"><p>Fehler beim Laden.</p></Page>;
  const { settings, plan, gruppen, status } = data;

  const saveStatus = async (fn: (s: Einkaufsstatus) => Einkaufsstatus) => {
    const p = plan ?? (await repos().wochenplaene.getOrCreate(montag));
    const current = await repos().einkaufsstatus.get(p.id);
    await repos().einkaufsstatus.save(fn(current));
  };

  const toggle = (key: string) =>
    void saveStatus((s) => ({
      ...s,
      abgehakt: s.abgehakt.includes(key) ? s.abgehakt.filter((k) => k !== key) : [...s.abgehakt, key],
    }));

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
    await saveStatus((s) => ({ ...s, abgehakt: [], zusatzpositionen: s.zusatzpositionen.map((z) => ({ ...z, erledigt: false })) }));
  };

  const pdf = () =>
    share.run(async () => {
      const { createShoppingPdf } = await import('../../pdf/shoppingPdf');
      return createShoppingPdf({ montag, wochentage: settings.wochentage, gruppen, status });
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
          text="Für diese Woche sind noch keine Gerichte geplant. Die Einkaufsliste entsteht automatisch aus dem Wochenplan."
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
                      onClick={() => toggle(p.key)}
                      data-testid="shopping-item"
                    >
                      <span class="checkbox">{checked && <IconCheck />}</span>
                      <span class="row-main">
                        <span class="row-title">{p.name}</span>
                        <span class="row-sub" style={{ display: 'block' }}>
                          {p.rezepte.join(', ')}
                        </span>
                      </span>
                      <span class="qty" data-testid="shopping-qty">
                        {formatPosition(p)}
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
                    onClick={() =>
                      void saveStatus((s) => ({
                        ...s,
                        zusatzpositionen: s.zusatzpositionen.map((x) => (x.id === z.id ? { ...x, erledigt: !x.erledigt } : x)),
                      }))
                    }
                  >
                    <span class="checkbox">{z.erledigt && <IconCheck />}</span>
                    <span class="row-title">{z.text}</span>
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

      {erledigt > 0 && (
        <button type="button" class="btn btn-block" onClick={() => void zuruecksetzen()}>
          Alle Häkchen zurücksetzen
        </button>
      )}
      {share.sheet}
    </Page>
  );
}
