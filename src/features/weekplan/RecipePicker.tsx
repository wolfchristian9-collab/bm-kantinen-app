import { useMemo, useState } from 'preact/hooks';
import { repos } from '../../data';
import type { Rezept } from '../../domain/types';
import { EmptyState, SearchField, Sheet, Spinner } from '../../ui/components';
import { useQuery } from '../../ui/hooks';
import { IconBook, IconPlus } from '../../ui/icons';
import { RecipeThumb } from '../recipes/RecipeListPage';
import { navigate } from '../../router';
import { langeNichtGekocht } from '../../domain/statistics';
import { useRezeptStatistik, VorschlagKarten, zuletztKurz } from '../recipes/stats';
import { IconStar } from '../../ui/icons';

const collator = new Intl.Collator('de', { sensitivity: 'base' });

/** Auswahl-Dialog mit Suche: Rezept aus der Bibliothek wählen. */
export function RecipePicker(props: { title: string; onPick: (r: Rezept) => void; onClose: () => void }) {
  const { data: rezepte } = useQuery(() => repos().rezepte.list(), [], ['rezepte']);
  const [q, setQ] = useState('');
  const { data: statData } = useRezeptStatistik();
  const vorschlaege = useMemo(() => (rezepte && statData ? langeNichtGekocht(rezepte, statData.stats, 6) : []), [rezepte, statData]);
  const list = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('de');
    return (rezepte ?? [])
      .filter(
        (r) =>
          !s ||
          r.titel.toLocaleLowerCase('de').includes(s) ||
          r.kategorie.toLocaleLowerCase('de').includes(s) ||
          r.tags.some((t) => t.toLocaleLowerCase('de').includes(s)),
      )
      // Favoriten zuerst, dann alphabetisch
      .sort((a, b) => Number(!!b.favorit) - Number(!!a.favorit) || collator.compare(a.titel, b.titel));
  }, [rezepte, q]);

  return (
    <Sheet title={props.title} onClose={props.onClose} testId="recipe-picker">
      <div class="mb-4">
        <SearchField value={q} onInput={setQ} placeholder="Rezept suchen" />
      </div>
      {!rezepte ? (
        <Spinner />
      ) : rezepte.length === 0 ? (
        <EmptyState
          icon={<IconBook />}
          title="Keine Rezepte vorhanden"
          action={
            <button type="button" class="btn btn-primary" onClick={() => navigate('/rezepte/neu')}>
              <IconPlus /> Rezept anlegen
            </button>
          }
        />
      ) : (
        <>
          {!q.trim() && vorschlaege.length > 0 && statData && (
            <section class="suggest">
              <h3 class="section-title" style={{ paddingLeft: 0 }}>Vorschläge: lange nicht gekocht</h3>
              <VorschlagKarten vorschlaege={vorschlaege} heute={statData.heute} onPick={props.onPick} />
            </section>
          )}
          {list.length === 0 ? (
        <p class="muted">Keine Treffer.</p>
      ) : (
        <ul class="list">
          {list.map((r) => (
            <li key={r.id}>
              <button type="button" class="row" onClick={() => props.onPick(r)} data-testid="picker-item">
                <RecipeThumb fotoId={r.fotoId} class="row-thumb" alt="" />
                <div class="row-main">
                  <div class="row-title">
                    {r.favorit && (
                      <span class="fav-star" aria-label="Favorit">
                        <IconStar width={15} height={15} />{' '}
                      </span>
                    )}
                    {r.titel}
                  </div>
                  <div class="row-sub">
                    {r.kategorie}
                    {r.zubereitungszeit ? ` · ${r.zubereitungszeit} Min.` : ''}
                    {statData ? ` · ${zuletztKurz(statData.stats.get(r.id), statData.heute)}` : ''}
                  </div>
                </div>
                <IconPlus class="chevron" style={{ color: 'var(--tint)' }} />
              </button>
            </li>
          ))}
        </ul>
          )}
        </>
      )}
    </Sheet>
  );
}
