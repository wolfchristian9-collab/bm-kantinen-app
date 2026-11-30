import { useMemo, useState } from 'preact/hooks';
import { repos } from '../../data';
import {
  kategorieEntfernen,
  kategorieUmbenennen,
  kategorieVerschieben,
  pruefeKategorieName,
  rezeptKategorien,
} from '../../domain/kategorien';
import { Page, Sheet, Spinner } from '../../ui/components';
import { confirmDialog, toast } from '../../ui/dialogs';
import { useQuery } from '../../ui/hooks';
import { IconChevronDown, IconChevronUp, IconPlus, IconTrash } from '../../ui/icons';
import { goBack } from '../../router';

/** Lädt die Kategorienliste und zählt, wie viele Rezepte jede Kategorie verwenden. */
export function useRezeptKategorien() {
  return useQuery(
    async () => {
      const r = repos();
      const [settings, rezepte] = await Promise.all([r.einstellungen.get(), r.rezepte.list()]);
      const anzahl = new Map<string, number>();
      for (const x of rezepte) anzahl.set(x.kategorie, (anzahl.get(x.kategorie) ?? 0) + 1);
      return { liste: rezeptKategorien(settings.rezeptKategorien, anzahl.keys()), anzahl };
    },
    [],
    ['einstellungen', 'rezepte'],
  );
}

const speichern = (liste: string[]) => repos().einstellungen.update({ rezeptKategorien: liste });

type Bearbeiten = { modus: 'neu' } | { modus: 'umbenennen'; name: string } | { modus: 'loeschen'; name: string };

/** Einstellungen → Rezeptkategorien: anlegen, umbenennen, sortieren, löschen. */
export function KategorienPage() {
  const { data } = useRezeptKategorien();
  const [edit, setEdit] = useState<Bearbeiten | null>(null);

  const loeschen = async (name: string) => {
    if (!data) return;
    if (data.liste.length <= 1) {
      toast('Mindestens eine Kategorie muss bestehen bleiben.');
      return;
    }
    const n = data.anzahl.get(name) ?? 0;
    if (n > 0) {
      setEdit({ modus: 'loeschen', name });
      return;
    }
    if (!(await confirmDialog({ title: `„${name}“ löschen?`, confirmLabel: 'Löschen', destructive: true }))) return;
    await speichern(kategorieEntfernen(data.liste, name));
    toast(`„${name}“ gelöscht`);
  };

  return (
    <Page
      title="Rezeptkategorien"
      narrow
      back={{ label: 'Einstellungen', onClick: () => goBack('/einstellungen') }}
      actions={
        <button type="button" class="btn btn-primary" onClick={() => setEdit({ modus: 'neu' })} aria-label="Kategorie anlegen" data-testid="category-add">
          <IconPlus />
        </button>
      }
    >
      {!data ? (
        <Spinner />
      ) : (
        <section class="section">
          <ul class="list" data-testid="category-list">
            {data.liste.map((k, i) => {
              const n = data.anzahl.get(k) ?? 0;
              return (
                <li key={k} class="flex" style={{ gap: 0 }} data-testid="category-item">
                  <button type="button" class="row" onClick={() => setEdit({ modus: 'umbenennen', name: k })}>
                    <span class="row-main row-title">{k}</span>
                    <span class="row-value">
                      {n} {n === 1 ? 'Rezept' : 'Rezepte'}
                    </span>
                  </button>
                  <button
                    type="button"
                    class="btn icon-btn"
                    aria-label={`${k} nach oben`}
                    disabled={i === 0}
                    onClick={() => void speichern(kategorieVerschieben(data.liste, k, -1))}
                  >
                    <IconChevronUp />
                  </button>
                  <button
                    type="button"
                    class="btn icon-btn"
                    aria-label={`${k} nach unten`}
                    disabled={i === data.liste.length - 1}
                    onClick={() => void speichern(kategorieVerschieben(data.liste, k, 1))}
                  >
                    <IconChevronDown />
                  </button>
                  <button
                    type="button"
                    class="btn icon-btn"
                    style={{ color: 'var(--danger)' }}
                    aria-label={`${k} löschen`}
                    data-testid="category-delete"
                    onClick={() => void loeschen(k)}
                  >
                    <IconTrash />
                  </button>
                </li>
              );
            })}
          </ul>
          <p class="section-footer">
            Antippen zum Umbenennen – betroffene Rezepte werden automatisch angepasst. Die Reihenfolge gilt für die Auswahl im Rezept-Editor.
          </p>
        </section>
      )}
      {edit && data && edit.modus !== 'loeschen' && (
        <NameSheet
          liste={data.liste}
          alt={edit.modus === 'umbenennen' ? edit.name : undefined}
          anzahl={edit.modus === 'umbenennen' ? data.anzahl.get(edit.name) ?? 0 : 0}
          onClose={() => setEdit(null)}
        />
      )}
      {edit && data && edit.modus === 'loeschen' && (
        <LoeschenSheet liste={data.liste} name={edit.name} anzahl={data.anzahl.get(edit.name) ?? 0} onClose={() => setEdit(null)} />
      )}
    </Page>
  );
}

function NameSheet(props: { liste: string[]; alt?: string; anzahl: number; onClose: () => void }) {
  const [name, setName] = useState(props.alt ?? '');
  const [fehler, setFehler] = useState('');

  const sichern = async () => {
    const f = pruefeKategorieName(name, props.liste, props.alt);
    if (f) {
      setFehler(f);
      return;
    }
    const neu = name.trim();
    if (props.alt) {
      if (neu !== props.alt) {
        const n = await repos().rezepte.kategorieUmbenennen(props.alt, neu);
        await speichern(kategorieUmbenennen(props.liste, props.alt, neu));
        toast(n ? `Umbenannt, ${n} ${n === 1 ? 'Rezept' : 'Rezepte'} angepasst` : 'Umbenannt');
      }
    } else {
      await speichern([...props.liste, neu]);
      toast(`„${neu}“ angelegt`);
    }
    props.onClose();
  };

  return (
    <Sheet
      title={props.alt ? 'Kategorie umbenennen' : 'Neue Kategorie'}
      onClose={props.onClose}
      testId="category-sheet"
      footer={
        <>
          <button type="button" class="btn" onClick={props.onClose}>
            Abbrechen
          </button>
          <button type="button" class="btn btn-primary" onClick={() => void sichern()} data-testid="category-save">
            Speichern
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sichern();
        }}
      >
        <label class="field">
          <span class="field-label">Name</span>
          <input
            class={`input ${fehler ? 'input-invalid' : ''}`}
            value={name}
            autoFocus
            autoCapitalize="sentences"
            enterKeyHint="done"
            placeholder="z. B. Vorspeise"
            data-testid="category-name"
            onInput={(e) => {
              setName((e.currentTarget as HTMLInputElement).value);
              setFehler('');
            }}
          />
          {fehler && <span class="field-error">{fehler}</span>}
        </label>
      </form>
      {props.alt && props.anzahl > 0 && (
        <p class="small muted">
          {props.anzahl} {props.anzahl === 1 ? 'Rezept wird' : 'Rezepte werden'} automatisch auf den neuen Namen umgestellt.
        </p>
      )}
    </Sheet>
  );
}

/** Löschen einer verwendeten Kategorie: Rezepte vorher in eine andere Kategorie verschieben. */
function LoeschenSheet(props: { liste: string[]; name: string; anzahl: number; onClose: () => void }) {
  const andere = useMemo(() => props.liste.filter((k) => k !== props.name), [props.liste, props.name]);
  const [ziel, setZiel] = useState(andere[0] ?? '');

  const loeschen = async () => {
    if (!ziel) return;
    const n = await repos().rezepte.kategorieUmbenennen(props.name, ziel);
    await speichern(kategorieEntfernen(props.liste, props.name));
    toast(`„${props.name}“ gelöscht, ${n} ${n === 1 ? 'Rezept' : 'Rezepte'} nach „${ziel}“ verschoben`);
    props.onClose();
  };

  return (
    <Sheet
      title={`„${props.name}“ löschen`}
      onClose={props.onClose}
      testId="category-delete-sheet"
      footer={
        <>
          <button type="button" class="btn" onClick={props.onClose}>
            Abbrechen
          </button>
          <button type="button" class="btn btn-danger" onClick={() => void loeschen()} data-testid="category-delete-confirm">
            Löschen
          </button>
        </>
      }
    >
      <p class="mb-4">
        {props.anzahl === 1 ? '1 Rezept gehört zu dieser Kategorie. Wohin soll es verschoben werden?' : `${props.anzahl} Rezepte gehören zu dieser Kategorie. Wohin sollen sie verschoben werden?`}
      </p>
      <label class="field">
        <span class="field-label">Neue Kategorie</span>
        <select class="select" value={ziel} data-testid="category-target" onChange={(e) => setZiel((e.currentTarget as HTMLSelectElement).value)}>
          {andere.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
    </Sheet>
  );
}
