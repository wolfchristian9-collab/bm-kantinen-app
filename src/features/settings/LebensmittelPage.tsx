import { useMemo, useState } from 'preact/hooks';
import { repos } from '../../data';
import { LEBENSMITTEL_KATEGORIEN, type Lebensmittel } from '../../domain/types';
import { EmptyState, Page, SearchField, Spinner } from '../../ui/components';
import { confirmDialog, toast } from '../../ui/dialogs';
import { useQuery } from '../../ui/hooks';
import { IconBox, IconPlus, IconTrash } from '../../ui/icons';
import { goBack } from '../../router';
import { LebensmittelSheet } from './LebensmittelSheet';

const collator = new Intl.Collator('de', { sensitivity: 'base' });

/** Stammdaten: Lebensmittel anzeigen, anlegen, bearbeiten, löschen. */
export function LebensmittelPage() {
  const { data } = useQuery(() => repos().lebensmittel.list(), [], ['lebensmittel']);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Partial<Lebensmittel> | null>(null);

  const gruppen = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('de');
    const map = new Map<string, Lebensmittel[]>();
    for (const l of data ?? []) {
      if (s && !l.name.toLocaleLowerCase('de').includes(s)) continue;
      const list = map.get(l.kategorie) ?? [];
      list.push(l);
      map.set(l.kategorie, list);
    }
    const order = LEBENSMITTEL_KATEGORIEN as readonly string[];
    const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : 999);
    return [...map.entries()].sort(([a], [b]) => rank(a) - rank(b) || collator.compare(a, b));
  }, [data, q]);

  const loeschen = async (l: Lebensmittel) => {
    const n = await repos().lebensmittel.usageCount(l.id);
    if (n > 0) {
      await confirmDialog({
        title: `„${l.name}“ wird verwendet`,
        message: `Das Lebensmittel kommt in ${n} Rezept${n === 1 ? '' : 'en'} vor und kann daher nicht gelöscht werden.`,
        confirmLabel: 'OK',
      });
      return;
    }
    if (!(await confirmDialog({ title: `„${l.name}“ löschen?`, confirmLabel: 'Löschen', destructive: true }))) return;
    await repos().lebensmittel.delete(l.id);
    toast('Lebensmittel gelöscht');
  };

  return (
    <Page
      title="Lebensmittel"
      narrow
      back={{ label: 'Einstellungen', onClick: () => goBack('/einstellungen') }}
      actions={
        <button type="button" class="btn btn-primary" onClick={() => setEdit({})} aria-label="Lebensmittel anlegen">
          <IconPlus />
        </button>
      }
      extra={<SearchField value={q} onInput={setQ} placeholder="Lebensmittel suchen" />}
    >
      {!data ? (
        <Spinner />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<IconBox />}
          title="Keine Lebensmittel"
          text="Lebensmittel sind die Grundlage für Zutaten, Einkaufsliste und später die Lagerverwaltung."
          action={
            <button type="button" class="btn btn-primary" onClick={() => setEdit({})}>
              <IconPlus /> Lebensmittel anlegen
            </button>
          }
        />
      ) : (
        gruppen.map(([kategorie, list]) => (
          <section class="section" key={kategorie}>
            <h2 class="section-title">{kategorie}</h2>
            <ul class="list">
              {list.map((l) => (
                <li key={l.id} class="flex" style={{ gap: 0 }}>
                  <button type="button" class="row" onClick={() => setEdit(l)}>
                    <span class="row-main">
                      <span class="row-title">{l.name}</span>
                      {l.notiz && <span class="row-sub" style={{ display: 'block' }}>{l.notiz}</span>}
                    </span>
                    <span class="row-value">{l.basiseinheit}</span>
                  </button>
                  <button
                    type="button"
                    class="btn icon-btn"
                    style={{ color: 'var(--danger)' }}
                    aria-label={`${l.name} löschen`}
                    onClick={() => void loeschen(l)}
                  >
                    <IconTrash />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {edit && <LebensmittelSheet initial={edit} onClose={() => setEdit(null)} />}
    </Page>
  );
}
