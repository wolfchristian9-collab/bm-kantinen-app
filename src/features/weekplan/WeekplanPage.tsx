import { useState } from 'preact/hooks';
import { repos } from '../../data';
import {
  addDays,
  formatDatum,
  formatDatumKurz,
  formatWoche,
  isoWeek,
  toISODate,
  WOCHENTAG_LANG,
  weekDays,
  weekdayIndex,
} from '../../domain/dates';
import { ALLE_SLOTS, type Einstellungen, type Kochprotokoll, type MahlzeitSlotId, type Rezept, type Wochenplan, type WochenplanEintrag } from '../../domain/types';
import { addEintrag, copyWeek, eintraegeFuer, moveEintrag, removeEintrag, setStandardPersonen, updateEintrag } from '../../domain/weekplan';
import { Page, Segmented, Sheet, Spinner, Stepper } from '../../ui/components';
import { confirmDialog, toast } from '../../ui/dialogs';
import { useQuery } from '../../ui/hooks';
import { IconCart, IconCheckCircle, IconCopy, IconDoc, IconPlus, IconTrash, IconUsers } from '../../ui/icons';
import { navigate } from '../../router';
import { useFileShare } from '../../ui/share';
import { RecipePicker } from './RecipePicker';
import { WeekNav } from './WeekNav';

export function slotName(id: MahlzeitSlotId): string {
  return ALLE_SLOTS.find((s) => s.id === id)?.name ?? id;
}

/** Aktive Slots plus Slots, in denen in dieser Woche Einträge liegen (damit nichts verborgen bleibt). */
export function sichtbareSlots(settings: Einstellungen, plan: Wochenplan | undefined): MahlzeitSlotId[] {
  const set = new Set<MahlzeitSlotId>(settings.slots);
  plan?.eintraege.forEach((e) => set.add(e.mahlzeitSlot));
  return ALLE_SLOTS.map((s) => s.id).filter((id) => set.has(id));
}

/** Sichtbare Tage: konfigurierte Wochentage plus Wochenendtage mit Einträgen. */
export function sichtbareTage(settings: Einstellungen, plan: Wochenplan | undefined, montag: string): string[] {
  const tage = weekDays(montag, settings.wochentage);
  if (settings.wochentage === 'mo-fr' && plan) {
    for (const d of [addDays(montag, 5), addDays(montag, 6)]) if (plan.eintraege.some((e) => e.datum === d)) tage.push(d);
  }
  return tage;
}

export function WeekplanPage({ montag }: { montag: string }) {
  const { data, loading } = useQuery(
    async () => {
      const r = repos();
      const [settings, plan, rezepte, protokoll] = await Promise.all([
        r.einstellungen.get(),
        r.wochenplaene.getByStartdatum(montag),
        r.rezepte.list(),
        r.kochen.list(),
      ]);
      const gekocht = new Map<string, Kochprotokoll>();
      for (const k of protokoll) if (k.wochenplanEintragId) gekocht.set(k.wochenplanEintragId, k);
      return { settings, plan, rezepte: new Map(rezepte.map((x) => [x.id, x])), gekocht };
    },
    [montag],
    ['wochenplaene', 'rezepte', 'einstellungen', 'kochprotokoll'],
  );
  const [picker, setPicker] = useState<{ datum: string; slot: MahlzeitSlotId } | null>(null);
  const [edit, setEdit] = useState<WochenplanEintrag | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const share = useFileShare();

  if (loading && !data) return <Page title="Wochenplan"><Spinner /></Page>;
  if (!data) return <Page title="Wochenplan"><p>Fehler beim Laden.</p></Page>;
  const { settings, plan, rezepte, gekocht } = data;
  const standardPersonen = plan?.standardPersonen ?? settings.standardPersonen;

  /** Plan holen/anlegen, ändern und speichern. */
  const mutate = async (fn: (p: Wochenplan) => Wochenplan) => {
    // immer frisch lesen, damit schnelle Folgeänderungen nichts überschreiben
    const current = await repos().wochenplaene.getOrCreate(montag);
    await repos().wochenplaene.save(fn(current));
  };

  const tage = sichtbareTage(settings, plan, montag);
  const slots = sichtbareSlots(settings, plan);
  const heute = toISODate(new Date());
  const anzahl = plan?.eintraege.length ?? 0;

  const pdf = () =>
    share.run(async () => {
      const { createWeekplanPdf } = await import('../../pdf/weekplanPdf');
      return createWeekplanPdf({ plan: plan ?? { id: '', startdatum: montag, standardPersonen, eintraege: [] }, rezepte, tage, slots });
    }, `Wochenplan ${formatWoche(montag, settings.wochentage)}`);

  return (
    <Page
      title="Wochenplan"
      class="week-grid-wide"
      actions={
        <>
          <button type="button" class="btn icon-btn" aria-label="Woche kopieren" onClick={() => setCopyOpen(true)} disabled={anzahl === 0}>
            <IconCopy />
          </button>
          <button type="button" class="btn icon-btn" aria-label="Wochenplan als PDF" onClick={pdf} disabled={share.busy} data-testid="weekplan-pdf">
            <IconDoc />
          </button>
          <button type="button" class="btn icon-btn" aria-label="Einkaufsliste dieser Woche" onClick={() => navigate(`/einkauf/${montag}`)}>
            <IconCart />
          </button>
        </>
      }
      extra={
        <>
          <WeekNav montag={montag} wochentage={settings.wochentage} onChange={(m) => navigate(`/wochenplan/${m}`, { replace: true })} />
          <div class="flex mt-2" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <span class="small muted">Standard-Personen dieser Woche</span>
            <Stepper
              small
              value={standardPersonen}
              label="Standard-Personen"
              testId="week-standard-persons"
              onChange={(v) => void mutate((p) => setStandardPersonen(p, v, true))}
            />
          </div>
        </>
      }
    >
      <div class="week-days" style={{ ['--days' as string]: String(tage.length) }} data-testid="week-days">
        {tage.map((datum) => (
          <div class={`day-card ${datum === heute ? 'today' : ''}`} key={datum} data-testid="day-card">
            <div class="day-head">
              <span>{WOCHENTAG_LANG[weekdayIndex(datum)]}</span>
              <span class="date">{formatDatumKurz(datum)}</span>
            </div>
            {slots.map((slot) => {
              const eintraege = plan ? eintraegeFuer(plan, datum, slot) : [];
              return (
                <div class="slot" key={slot}>
                  {slots.length > 1 && <div class="slot-name">{slotName(slot)}</div>}
                  {eintraege.map((e) => {
                    const r = rezepte.get(e.rezeptId);
                    const istGekocht = gekocht.has(e.id);
                    return (
                      <div class={`entry ${istGekocht ? 'cooked' : ''}`} key={e.id} data-testid="week-entry" data-cooked={istGekocht ? 'true' : 'false'}>
                        {istGekocht && (
                          <span class="cooked-mark" title="Gekocht" aria-label="Gekocht">
                            <IconCheckCircle />
                          </span>
                        )}
                        <button type="button" class="entry-title" onClick={() => setEdit(e)}>
                          {r?.titel ?? 'Gelöschtes Rezept'}
                        </button>
                        <button type="button" class="entry-persons" aria-label={`${e.personen} Personen, ändern`} onClick={() => setEdit(e)}>
                          <IconUsers /> {e.personen}
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    class="add-entry"
                    onClick={() => setPicker({ datum, slot })}
                    aria-label={`Rezept hinzufügen: ${WOCHENTAG_LANG[weekdayIndex(datum)]}, ${slotName(slot)}`}
                    data-testid="add-entry"
                  >
                    <IconPlus /> {eintraege.length ? 'Weiteres' : 'Rezept'}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {anzahl === 0 && (
        <p class="muted small mt-4" style={{ textAlign: 'center' }}>
          Tippe auf „+ Rezept“, um ein Gericht aus der Bibliothek einzuplanen.
        </p>
      )}

      {picker && (
        <RecipePicker
          title={`${WOCHENTAG_LANG[weekdayIndex(picker.datum)]}, ${formatDatum(picker.datum)} · ${slotName(picker.slot)}`}
          onClose={() => setPicker(null)}
          onPick={(r: Rezept) => {
            const ziel = picker;
            setPicker(null);
            void mutate((p) => addEintrag(p, ziel.datum, ziel.slot, r.id, p.standardPersonen)).then(() =>
              toast(`„${r.titel}“ eingeplant`),
            );
          }}
        />
      )}

      {edit && plan && (
        <EntrySheet
          eintrag={edit}
          rezept={rezepte.get(edit.rezeptId)}
          gekocht={gekocht.get(edit.id)}
          tage={weekDays(montag, 'mo-so')}
          slots={ALLE_SLOTS.map((s) => s.id)}
          onClose={() => setEdit(null)}
          onSave={(patch) => {
            setEdit(null);
            void mutate((p) => {
              let next = updateEintrag(p, edit.id, { personen: patch.personen });
              if (patch.datum !== edit.datum || patch.slot !== edit.mahlzeitSlot) next = moveEintrag(next, edit.id, patch.datum, patch.slot);
              return next;
            });
          }}
          onRemove={() => {
            setEdit(null);
            void mutate((p) => removeEintrag(p, edit.id)).then(() => toast('Eintrag entfernt'));
          }}
        />
      )}

      {copyOpen && plan && <CopyWeekSheet quelle={plan} wochentage={settings.wochentage} onClose={() => setCopyOpen(false)} />}
      {share.sheet}
    </Page>
  );
}

/** „Gekocht“ buchen bzw. rückgängig machen – mit Rückmeldung zum Lagerverbrauch. */
export async function alsGekochtBuchen(opts: { rezeptId: string; personen: number; datum: string; wochenplanEintragId?: string; titel: string }) {
  const { eintrag, abgebucht } = await repos().kochen.gekocht(opts);
  toast(
    abgebucht > 0
      ? `„${opts.titel}“ gekocht – ${abgebucht} ${abgebucht === 1 ? 'Zutat' : 'Zutaten'} aus dem Lager abgebucht`
      : `„${opts.titel}“ als gekocht gebucht`,
    { action: { label: 'Rückgängig', run: () => void repos().kochen.rueckgaengig(eintrag.id) } },
  );
}

function EntrySheet(props: {
  eintrag: WochenplanEintrag;
  rezept: Rezept | undefined;
  gekocht: Kochprotokoll | undefined;
  tage: string[];
  slots: MahlzeitSlotId[];
  onClose: () => void;
  onSave: (p: { personen: number; datum: string; slot: MahlzeitSlotId }) => void;
  onRemove: () => void;
}) {
  const [personen, setPersonen] = useState(props.eintrag.personen);
  const [datum, setDatum] = useState(props.eintrag.datum);
  const [slot, setSlot] = useState<MahlzeitSlotId>(props.eintrag.mahlzeitSlot);
  return (
    <Sheet
      title={props.rezept?.titel ?? 'Eintrag'}
      onClose={props.onClose}
      testId="entry-sheet"
      footer={
        <>
          <button type="button" class="btn btn-danger" onClick={props.onRemove} data-testid="entry-remove">
            <IconTrash /> Entfernen
          </button>
          <span class="grow" />
          <button type="button" class="btn btn-primary" onClick={() => props.onSave({ personen, datum, slot })} data-testid="entry-save">
            Übernehmen
          </button>
        </>
      }
    >
      <div class="field">
        <span class="field-label">Personen</span>
        <Stepper value={personen} onChange={setPersonen} label="Personen für diesen Eintrag" testId="entry-persons" />
      </div>
      <div class="form-grid">
        <label class="field">
          <span class="field-label">Tag (verschieben)</span>
          <select class="select" value={datum} onChange={(e) => setDatum((e.currentTarget as HTMLSelectElement).value)}>
            {props.tage.map((d) => (
              <option key={d} value={d}>
                {WOCHENTAG_LANG[weekdayIndex(d)]}, {formatDatumKurz(d)}
              </option>
            ))}
          </select>
        </label>
        <label class="field">
          <span class="field-label">Mahlzeit</span>
          <select class="select" value={slot} onChange={(e) => setSlot((e.currentTarget as HTMLSelectElement).value as MahlzeitSlotId)}>
            {props.slots.map((s) => (
              <option key={s} value={s}>
                {slotName(s)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {props.rezept &&
        (props.gekocht ? (
          <div class="stat-line" data-testid="entry-cooked-info">
            <IconCheckCircle />
            <span class="grow">
              Gekocht am {formatDatum(props.gekocht.datum)} für {props.gekocht.personen} Personen
            </span>
            <button
              type="button"
              class="btn btn-plain"
              data-testid="entry-uncook"
              onClick={() => {
                const id = props.gekocht?.id;
                props.onClose();
                if (id) void repos().kochen.rueckgaengig(id).then(() => toast('„Gekocht“ zurückgenommen, Lager korrigiert'));
              }}
            >
              Rückgängig
            </button>
          </div>
        ) : (
          <button
            type="button"
            class="btn btn-block mb-4"
            data-testid="entry-cook"
            onClick={() => {
              const r = props.rezept;
              if (!r) return;
              props.onClose();
              void alsGekochtBuchen({ rezeptId: r.id, personen, datum: props.eintrag.datum, wochenplanEintragId: props.eintrag.id, titel: r.titel });
            }}
          >
            <IconCheckCircle /> Als gekocht markieren
          </button>
        ))}
      {props.rezept && (
        <button type="button" class="btn btn-block" onClick={() => navigate(`/rezepte/${props.rezept?.id ?? ''}`)}>
          Rezept öffnen
        </button>
      )}
    </Sheet>
  );
}

function CopyWeekSheet(props: { quelle: Wochenplan; wochentage: Einstellungen['wochentage']; onClose: () => void }) {
  const [offset, setOffset] = useState(1);
  const [modus, setModus] = useState<'ersetzen' | 'ergaenzen'>('ersetzen');
  const ziel = addDays(props.quelle.startdatum, offset * 7);

  const kopieren = async () => {
    const r = repos();
    const zielPlan = await r.wochenplaene.getOrCreate(ziel);
    if (modus === 'ersetzen' && zielPlan.eintraege.length > 0) {
      const ok = await confirmDialog({
        title: 'Zielwoche überschreiben?',
        message: `In KW ${isoWeek(ziel).woche} sind bereits ${zielPlan.eintraege.length} Einträge geplant. Diese werden ersetzt.`,
        confirmLabel: 'Ersetzen',
        destructive: true,
      });
      if (!ok) return;
    }
    await r.wochenplaene.save(copyWeek(props.quelle, zielPlan, modus === 'ersetzen'));
    props.onClose();
    toast(`Woche kopiert nach KW ${isoWeek(ziel).woche}`, { action: { label: 'Anzeigen', run: () => navigate(`/wochenplan/${ziel}`) } });
  };

  return (
    <Sheet
      title="Woche kopieren"
      onClose={props.onClose}
      testId="copy-week"
      footer={
        <button type="button" class="btn btn-primary" onClick={() => void kopieren()} data-testid="copy-week-confirm">
          Kopieren
        </button>
      }
    >
      <div class="field">
        <span class="field-label">Zielwoche (Wochen ab dieser Woche)</span>
        <div class="flex" style={{ flexWrap: 'wrap' }}>
          <Stepper value={offset} min={1} max={52} onChange={setOffset} label="Wochen später" small />
          <strong>{formatWoche(ziel, props.wochentage)}</strong>
        </div>
      </div>
      <div class="field">
        <span class="field-label">Vorhandene Einträge in der Zielwoche</span>
        <Segmented
          label="Kopiermodus"
          value={modus}
          onChange={setModus}
          options={[
            { value: 'ersetzen', label: 'Ersetzen' },
            { value: 'ergaenzen', label: 'Ergänzen' },
          ]}
        />
      </div>
      <p class="small muted">{props.quelle.eintraege.length} Einträge werden mit ihren Personenzahlen übernommen.</p>
    </Sheet>
  );
}
