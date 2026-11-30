import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { repos } from '../../data';
import { uuid } from '../../domain/ids';
import {
  EINHEITEN,
  REZEPT_KATEGORIEN,
  type Basiseinheit,
  type Einheit,
  type Lebensmittel,
  type Rezept,
  type Schritt,
  type Zutat,
} from '../../domain/types';
import { DecimalInput, Page, Spinner, Stepper } from '../../ui/components';
import { toast } from '../../ui/dialogs';
import { useBlobUrl, useFotoUrl, useQuery } from '../../ui/hooks';
import { IconCamera, IconChevronDown, IconChevronUp, IconPlus, IconTrash } from '../../ui/icons';
import { goBack, navigate, useNavigationGuard } from '../../router';
import { LebensmittelSheet } from '../settings/LebensmittelSheet';
import { IngredientInput } from './IngredientInput';
import { prepareFoto } from './image';
import { useRezeptKategorien } from '../settings/KategorienPage';

interface DraftZutat {
  key: string;
  lebensmittelId?: string;
  name: string;
  menge?: number;
  einheit: Einheit;
  notiz: string;
}

interface DraftSchritt {
  key: string;
  text: string;
  dauer?: number;
}

type DraftFoto = { kind: 'existing'; id: string } | { kind: 'new'; blob: Blob; thumbnailBlob: Blob } | null;

interface Draft {
  titel: string;
  kategorie: string;
  tags: string;
  basisPortionen: number;
  zubereitungszeit?: number;
  zutaten: DraftZutat[];
  schritte: DraftSchritt[];
  foto: DraftFoto;
}

const emptyZutat = (): DraftZutat => ({ key: uuid(), name: '', einheit: 'g', notiz: '' });
const emptySchritt = (): DraftSchritt => ({ key: uuid(), text: '' });

function toDraft(r: Rezept | undefined, lm: Map<string, Lebensmittel>): Draft {
  if (!r)
    return {
      titel: '',
      kategorie: 'Hauptgericht',
      tags: '',
      basisPortionen: 10,
      zutaten: [emptyZutat()],
      schritte: [emptySchritt()],
      foto: null,
    };
  return {
    titel: r.titel,
    kategorie: r.kategorie,
    tags: r.tags.join(', '),
    basisPortionen: r.basisPortionen,
    zubereitungszeit: r.zubereitungszeit,
    zutaten: [...r.zutaten]
      .sort((a, b) => a.sortierung - b.sortierung)
      .map((z) => ({
        key: uuid(),
        lebensmittelId: z.lebensmittelId,
        name: lm.get(z.lebensmittelId)?.name ?? '',
        menge: z.menge,
        einheit: z.einheit,
        notiz: z.notiz ?? '',
      })),
    schritte: r.schritte.map((s) => ({ key: uuid(), text: s.text, dauer: s.dauerMinuten })),
    foto: r.fotoId ? { kind: 'existing', id: r.fotoId } : null,
  };
}

/** Vergleichsform ohne flüchtige Schlüssel. */
function signature(d: Draft): string {
  return JSON.stringify({
    ...d,
    zutaten: d.zutaten.map(({ key: _k, ...z }) => z),
    schritte: d.schritte.map(({ key: _k, ...s }) => s),
    foto: d.foto === null ? null : d.foto.kind === 'existing' ? d.foto.id : 'new',
  });
}

function basisFuer(einheit: Einheit): Basiseinheit {
  if (einheit === 'g' || einheit === 'kg') return 'g';
  if (einheit === 'ml' || einheit === 'l') return 'ml';
  return 'Stück';
}

export function RecipeEditPage({ id }: { id?: string }) {
  const { data, loading } = useQuery(
    async () => {
      const [rezept, lm] = await Promise.all([id ? repos().rezepte.get(id) : Promise.resolve(undefined), repos().lebensmittel.list()]);
      return { rezept, lebensmittel: lm };
    },
    [id],
    [],
  );
  if (loading || !data) return <Page title="Rezept"><Spinner /></Page>;
  return <RecipeForm rezept={data.rezept} lebensmittel={data.lebensmittel} isNew={!id} />;
}

function RecipeForm(props: { rezept: Rezept | undefined; lebensmittel: Lebensmittel[]; isNew: boolean }) {
  const [lebensmittel, setLebensmittel] = useState(props.lebensmittel);
  const lmMap = useMemo(() => new Map(lebensmittel.map((l) => [l.id, l])), [lebensmittel]);
  const initial = useMemo(() => toDraft(props.rezept, new Map(props.lebensmittel.map((l) => [l.id, l]))), [props.rezept, props.lebensmittel]);
  const [draft, setDraft] = useState<Draft>(initial);
  const [initialSig] = useState(() => signature(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [neuesLm, setNeuesLm] = useState<{ zutatKey: string; name: string; einheit: Einheit } | null>(null);
  const [fotoBusy, setFotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const { data: kat } = useRezeptKategorien();
  // Neues Rezept: erste Kategorie der eigenen Liste vorschlagen (falls die Standardkategorie gelöscht wurde)
  useEffect(() => {
    if (props.isNew && kat && kat.liste.length && !kat.liste.includes(draft.kategorie)) setDraft((d) => ({ ...d, kategorie: kat.liste[0]! }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kat]);
  const fileRef = useRef<HTMLInputElement>(null);

  const dirty = signature(draft) !== initialSig;
  useNavigationGuard(dirty && !saving);

  // Stammdaten aktuell halten (z. B. wenn ein neues Lebensmittel angelegt wurde)
  useEffect(() => repos().changes.subscribe((t) => {
    if (t.has('lebensmittel')) void repos().lebensmittel.list().then(setLebensmittel);
  }), []);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setZutat = (key: string, patch: Partial<DraftZutat>) =>
    setDraft((d) => ({ ...d, zutaten: d.zutaten.map((z) => (z.key === key ? { ...z, ...patch } : z)) }));
  const setSchritt = (key: string, patch: Partial<DraftSchritt>) =>
    setDraft((d) => ({ ...d, schritte: d.schritte.map((s) => (s.key === key ? { ...s, ...patch } : s)) }));
  const move = <T,>(list: T[], i: number, dir: -1 | 1): T[] => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return list;
    const copy = [...list];
    const a = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = a;
    return copy;
  };

  const existingFotoUrl = useFotoUrl(draft.foto?.kind === 'existing' ? draft.foto.id : undefined, 'thumb');
  const newFotoUrl = useBlobUrl(draft.foto?.kind === 'new' ? draft.foto.thumbnailBlob : undefined);
  const fotoUrl = draft.foto?.kind === 'new' ? newFotoUrl : existingFotoUrl;

  const onFoto = async (file: File | undefined) => {
    if (!file) return;
    setFotoBusy(true);
    try {
      const f = await prepareFoto(file);
      set('foto', { kind: 'new', ...f });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Foto konnte nicht verarbeitet werden', { timeout: 6000 });
    } finally {
      setFotoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!draft.titel.trim()) e.titel = 'Bitte einen Titel eingeben.';
    if (!(draft.basisPortionen >= 1)) e.basis = 'Mindestens 1 Portion.';
    for (const z of draft.zutaten) {
      const leer = !z.name.trim() && z.menge === undefined && !z.notiz.trim();
      if (leer) continue;
      if (!z.name.trim()) e[`z-name-${z.key}`] = 'Lebensmittel fehlt';
      if (z.menge === undefined || !(z.menge > 0)) e[`z-menge-${z.key}`] = 'Menge fehlt';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const speichern = async () => {
    if (!validate()) {
      toast('Bitte die markierten Felder prüfen.');
      return;
    }
    setSaving(true);
    try {
      const r = repos();
      // Zutaten auf Lebensmittel-IDs abbilden, unbekannte Namen als Stammdaten anlegen
      const zutaten: Zutat[] = [];
      let sort = 0;
      for (const z of draft.zutaten) {
        const name = z.name.trim();
        if (!name) continue;
        let lmId = z.lebensmittelId && lmMap.get(z.lebensmittelId)?.name === name ? z.lebensmittelId : undefined;
        if (!lmId) {
          const found = await r.lebensmittel.findByName(name);
          if (found) lmId = found.id;
          else {
            const lm: Lebensmittel = { id: uuid(), name, kategorie: 'Sonstiges', basiseinheit: basisFuer(z.einheit) };
            await r.lebensmittel.save(lm);
            lmId = lm.id;
          }
        }
        const zutat: Zutat = { lebensmittelId: lmId, menge: z.menge ?? 0, einheit: z.einheit, sortierung: sort++ };
        if (z.notiz.trim()) zutat.notiz = z.notiz.trim();
        zutaten.push(zutat);
      }
      const schritte: Schritt[] = draft.schritte
        .filter((s) => s.text.trim())
        .map((s, i) => {
          const st: Schritt = { nummer: i + 1, text: s.text.trim() };
          if (s.dauer && s.dauer > 0) st.dauerMinuten = Math.round(s.dauer);
          return st;
        });

      // Foto
      const alteFotoId = props.rezept?.fotoId;
      let fotoId: string | undefined;
      if (draft.foto?.kind === 'existing') fotoId = draft.foto.id;
      if (draft.foto?.kind === 'new') {
        fotoId = uuid();
        await r.fotos.save({ id: fotoId, blob: draft.foto.blob, thumbnailBlob: draft.foto.thumbnailBlob });
      }
      if (alteFotoId && alteFotoId !== fotoId) await r.fotos.delete(alteFotoId);

      const now = new Date().toISOString();
      const rezept: Rezept = {
        id: props.rezept?.id ?? uuid(),
        titel: draft.titel.trim(),
        kategorie: draft.kategorie,
        tags: draft.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        basisPortionen: Math.round(draft.basisPortionen),
        zutaten,
        schritte,
        erstelltAm: props.rezept?.erstelltAm ?? now,
        geaendertAm: now,
      };
      if (fotoId) rezept.fotoId = fotoId;
      if (draft.zubereitungszeit && draft.zubereitungszeit > 0) rezept.zubereitungszeit = Math.round(draft.zubereitungszeit);
      await r.rezepte.save(rezept);
      toast('Rezept gespeichert');
      navigate(`/rezepte/${rezept.id}`, { replace: true, force: true });
    } catch (e) {
      setSaving(false);
      toast(`Speichern fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}`, { timeout: 6000 });
    }
  };

  const abbrechen = () => goBack(props.rezept ? `/rezepte/${props.rezept.id}` : '/rezepte');

  const kategorien: string[] = [...(kat?.liste ?? REZEPT_KATEGORIEN)];
  if (draft.kategorie && !kategorien.includes(draft.kategorie)) kategorien.push(draft.kategorie);

  return (
    <Page
      title={props.isNew ? 'Neues Rezept' : 'Rezept bearbeiten'}
      narrow
      back={{ label: 'Abbrechen', onClick: abbrechen }}
      actions={
        <button type="button" class="btn btn-primary" onClick={() => void speichern()} disabled={saving || fotoBusy} data-testid="save-recipe">
          Sichern
        </button>
      }
    >
      <section class="section">
        <label class="field">
          <span class="field-label">Titel</span>
          <input
            class={`input ${errors.titel ? 'input-invalid' : ''}`}
            value={draft.titel}
            autoCapitalize="sentences"
            placeholder="z. B. Gulasch mit Spätzle"
            data-testid="recipe-title"
            onInput={(e) => set('titel', (e.currentTarget as HTMLInputElement).value)}
          />
          {errors.titel && <div class="field-error">{errors.titel}</div>}
        </label>

        <div class="form-grid">
          <label class="field">
            <span class="field-label">Kategorie</span>
            <select class="select" value={draft.kategorie} onChange={(e) => set('kategorie', (e.currentTarget as HTMLSelectElement).value)}>
              {kategorien.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label class="field">
            <span class="field-label">Zubereitungszeit (Min.)</span>
            <DecimalInput label="Zubereitungszeit in Minuten" value={draft.zubereitungszeit} onChange={(v) => set('zubereitungszeit', v)} />
          </label>
        </div>

        <label class="field">
          <span class="field-label">Tags (durch Komma getrennt)</span>
          <input
            class="input"
            value={draft.tags}
            placeholder="z. B. Vegetarisch, Schnell"
            onInput={(e) => set('tags', (e.currentTarget as HTMLInputElement).value)}
          />
        </label>

        <div class="field">
          <span class="field-label">Basis-Portionen (Mengen gelten für so viele Personen)</span>
          <Stepper value={draft.basisPortionen} onChange={(v) => set('basisPortionen', v)} label="Basis-Portionen" testId="basis-portionen" />
        </div>
      </section>

      <section class="section">
        <h2 class="section-title">Foto</h2>
        <div class="card" style={{ padding: 12 }}>
          <div class="photo-edit">
            {fotoUrl ? (
              <img class="row-thumb" src={fotoUrl} alt="Rezeptfoto" data-testid="photo-preview" />
            ) : (
              <div class="row-thumb">
                <IconCamera />
              </div>
            )}
            <div class="grow">
              <label class="btn" style={{ marginRight: 8, marginBottom: 6 }}>
                <IconCamera /> {fotoBusy ? 'Verarbeite …' : fotoUrl ? 'Ändern' : 'Foto wählen'}
                {/* ohne capture-Attribut bietet iOS Kamera, Mediathek und Dateien an */}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  class="visually-hidden"
                  data-testid="photo-input"
                  onChange={(e) => void onFoto((e.currentTarget as HTMLInputElement).files?.[0])}
                />
              </label>
              {draft.foto && (
                <button type="button" class="btn btn-danger" onClick={() => set('foto', null)}>
                  Entfernen
                </button>
              )}
              <div class="small muted mt-2">Kamera oder Mediathek. Wird verkleinert gespeichert.</div>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <h2 class="section-title">Zutaten für {draft.basisPortionen} Portionen</h2>
        <div class="card">
          {draft.zutaten.map((z, i) => (
            <div class="ing-edit" key={z.key} data-testid="ingredient-row">
              <IngredientInput
                name={z.name}
                lebensmittel={lebensmittel}
                invalid={!!errors[`z-name-${z.key}`]}
                testId={`ing-name-${i}`}
                onInput={(name) => setZutat(z.key, { name, lebensmittelId: undefined })}
                onPick={(lm) => setZutat(z.key, { name: lm.name, lebensmittelId: lm.id })}
                onCreate={(name) => setNeuesLm({ zutatKey: z.key, name, einheit: z.einheit })}
              />
              <DecimalInput
                label="Menge"
                placeholder="Menge"
                value={z.menge}
                invalid={!!errors[`z-menge-${z.key}`]}
                testId={`ing-menge-${i}`}
                onChange={(v) => setZutat(z.key, { menge: v })}
              />
              <select
                class="select"
                aria-label="Einheit"
                value={z.einheit}
                data-testid={`ing-einheit-${i}`}
                onChange={(e) => setZutat(z.key, { einheit: (e.currentTarget as HTMLSelectElement).value as Einheit })}
              >
                {EINHEITEN.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              <div class="ing-reorder">
                <button type="button" class="btn icon-btn" aria-label="Nach oben" onClick={() => set('zutaten', move(draft.zutaten, i, -1))} disabled={i === 0}>
                  <IconChevronUp />
                </button>
                <button
                  type="button"
                  class="btn icon-btn"
                  aria-label="Nach unten"
                  onClick={() => set('zutaten', move(draft.zutaten, i, 1))}
                  disabled={i === draft.zutaten.length - 1}
                >
                  <IconChevronDown />
                </button>
                <button
                  type="button"
                  class="btn icon-btn"
                  aria-label="Zutat entfernen"
                  style={{ color: 'var(--danger)' }}
                  onClick={() => set('zutaten', draft.zutaten.filter((x) => x.key !== z.key))}
                >
                  <IconTrash />
                </button>
              </div>
              <input
                class="input ing-note"
                value={z.notiz}
                placeholder="Notiz, z. B. gewürfelt"
                aria-label="Notiz zur Zutat"
                onInput={(e) => setZutat(z.key, { notiz: (e.currentTarget as HTMLInputElement).value })}
              />
            </div>
          ))}
        </div>
        <button type="button" class="btn btn-block mt-2" onClick={() => set('zutaten', [...draft.zutaten, emptyZutat()])} data-testid="add-ingredient">
          <IconPlus /> Zutat hinzufügen
        </button>
      </section>

      <section class="section">
        <h2 class="section-title">Arbeitsschritte</h2>
        <div class="card">
          {draft.schritte.map((s, i) => (
            <div class="step-edit" key={s.key}>
              <span class="step-num">{i + 1}</span>
              <div>
                <textarea
                  class="textarea"
                  value={s.text}
                  placeholder="Was ist zu tun?"
                  aria-label={`Schritt ${i + 1}`}
                  data-testid={`step-${i}`}
                  onInput={(e) => setSchritt(s.key, { text: (e.currentTarget as HTMLTextAreaElement).value })}
                />
                <div class="flex mt-2">
                  <span class="small muted">Dauer (Min.)</span>
                  <DecimalInput label="Dauer in Minuten" value={s.dauer} class="grow" onChange={(v) => setSchritt(s.key, { dauer: v })} />
                </div>
              </div>
              <div class="ing-reorder" style={{ display: 'flex', flexDirection: 'column' }}>
                <button type="button" class="btn icon-btn" aria-label="Nach oben" onClick={() => set('schritte', move(draft.schritte, i, -1))} disabled={i === 0}>
                  <IconChevronUp />
                </button>
                <button
                  type="button"
                  class="btn icon-btn"
                  aria-label="Nach unten"
                  onClick={() => set('schritte', move(draft.schritte, i, 1))}
                  disabled={i === draft.schritte.length - 1}
                >
                  <IconChevronDown />
                </button>
                <button
                  type="button"
                  class="btn icon-btn"
                  aria-label="Schritt entfernen"
                  style={{ color: 'var(--danger)' }}
                  onClick={() => set('schritte', draft.schritte.filter((x) => x.key !== s.key))}
                >
                  <IconTrash />
                </button>
              </div>
            </div>
          ))}
        </div>
        <button type="button" class="btn btn-block mt-2" onClick={() => set('schritte', [...draft.schritte, emptySchritt()])} data-testid="add-step">
          <IconPlus /> Schritt hinzufügen
        </button>
      </section>

      <button type="button" class="btn btn-primary btn-block btn-lg" onClick={() => void speichern()} disabled={saving || fotoBusy}>
        Rezept speichern
      </button>

      {neuesLm && (
        <LebensmittelSheet
          initial={{ name: neuesLm.name, basiseinheit: basisFuer(neuesLm.einheit), kategorie: 'Sonstiges' }}
          onClose={() => setNeuesLm(null)}
          onSaved={(lm) => {
            setLebensmittel((list) => [...list.filter((l) => l.id !== lm.id), lm]);
            setZutat(neuesLm.zutatKey, { name: lm.name, lebensmittelId: lm.id });
          }}
        />
      )}
    </Page>
  );
}
