import { useMemo, useState } from 'preact/hooks';
import { repos } from '../../data';
import type { ID, Rezept } from '../../domain/types';
import { langeNichtGekocht, type RezeptStatistik } from '../../domain/statistics';
import { EmptyState, Page, SearchField, Spinner } from '../../ui/components';
import { useFotoUrl, useQuery } from '../../ui/hooks';
import { IconBook, IconChevronRight, IconClock, IconDish, IconGrid, IconList, IconPlus, IconStar, IconUsers } from '../../ui/icons';
import { navigate } from '../../router';
import { InstallHint } from '../../pwa/pwa';
import { BackupReminder } from '../settings/BackupReminder';
import { useRezeptStatistik, VorschlagKarten } from './stats';

type Sortierung = 'titel' | 'geaendert' | 'zeit' | 'haeufig' | 'lange';
const FAVORITEN = '__favoriten__';
const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

function loadView(): 'grid' | 'list' {
  try {
    return localStorage.getItem('rezepte.ansicht') === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

export function RecipeListPage() {
  const { data: rezepte, loading } = useQuery(() => repos().rezepte.list(), [], ['rezepte']);
  const [suche, setSuche] = useState('');
  const [filter, setFilter] = useState<string | null>(null);
  const [sort, setSort] = useState<Sortierung>('titel');
  const [view, setView] = useState<'grid' | 'list'>(loadView);
  const { data: statData } = useRezeptStatistik();
  const stats: ReadonlyMap<ID, RezeptStatistik> = useMemo(() => statData?.stats ?? new Map(), [statData]);
  const anzahlFavoriten = (rezepte ?? []).filter((r) => r.favorit).length;

  const filterOptionen = useMemo(() => {
    const set = new Set<string>();
    for (const r of rezepte ?? []) {
      if (r.kategorie) set.add(r.kategorie);
      r.tags.forEach((t) => set.add(t));
    }
    return [...set].sort(collator.compare);
  }, [rezepte]);

  const sichtbar = useMemo(() => {
    const q = suche.trim().toLocaleLowerCase('de');
    const list = (rezepte ?? []).filter((r) => {
      if (filter === FAVORITEN) {
        if (!r.favorit) return false;
      } else if (filter && r.kategorie !== filter && !r.tags.includes(filter)) return false;
      if (!q) return true;
      return (
        r.titel.toLocaleLowerCase('de').includes(q) ||
        r.kategorie.toLocaleLowerCase('de').includes(q) ||
        r.tags.some((t) => t.toLocaleLowerCase('de').includes(q))
      );
    });
    return list.sort((a, b) => {
      if (sort === 'haeufig') {
        return (stats.get(b.id)?.anzahlGekocht ?? 0) - (stats.get(a.id)?.anzahlGekocht ?? 0) || collator.compare(a.titel, b.titel);
      }
      if (sort === 'lange') {
        const da = stats.get(a.id)?.zuletztVerwendet ?? '';
        const db = stats.get(b.id)?.zuletztVerwendet ?? '';
        return da.localeCompare(db) || collator.compare(a.titel, b.titel);
      }
      if (sort === 'geaendert') return b.geaendertAm.localeCompare(a.geaendertAm);
      if (sort === 'zeit') return (a.zubereitungszeit ?? 9999) - (b.zubereitungszeit ?? 9999) || collator.compare(a.titel, b.titel);
      return collator.compare(a.titel, b.titel);
    });
  }, [rezepte, suche, filter, sort, stats]);

  const vorschlaege = useMemo(() => (rezepte && statData ? langeNichtGekocht(rezepte, statData.stats, 8) : []), [rezepte, statData]);

  const toggleView = () => {
    const v = view === 'grid' ? 'list' : 'grid';
    setView(v);
    try {
      localStorage.setItem('rezepte.ansicht', v);
    } catch {
      /* egal */
    }
  };

  return (
    <Page
      title="Rezepte"
      actions={
        <>
          <button type="button" class="btn icon-btn" onClick={toggleView} aria-label={view === 'grid' ? 'Als Liste anzeigen' : 'Als Raster anzeigen'}>
            {view === 'grid' ? <IconList /> : <IconGrid />}
          </button>
          <button type="button" class="btn btn-primary" onClick={() => navigate('/rezepte/neu')} data-testid="new-recipe">
            <IconPlus /> Neu
          </button>
        </>
      }
      extra={
        (rezepte?.length ?? 0) > 0 && (
          <>
            <div class="flex">
              <div class="grow">
                <SearchField value={suche} onInput={setSuche} placeholder="Rezepte suchen" />
              </div>
              <select
                class="select"
                style={{ width: 'auto', flex: '0 0 auto', maxWidth: '9.5em', background: 'var(--fill)', borderColor: 'transparent' }}
                value={sort}
                aria-label="Sortierung"
                onChange={(e) => setSort((e.currentTarget as HTMLSelectElement).value as Sortierung)}
              >
                <option value="titel">A–Z</option>
                <option value="geaendert">Zuletzt geändert</option>
                <option value="zeit">Zubereitungszeit</option>
                <option value="haeufig">Am häufigsten gekocht</option>
                <option value="lange">Lange nicht gekocht</option>
              </select>
            </div>
            {filterOptionen.length > 0 && (
              <div class="chips" role="group" aria-label="Filter nach Kategorie oder Tag">
                <button type="button" class="chip" aria-pressed={filter === null} onClick={() => setFilter(null)}>
                  Alle
                </button>
                <button
                  type="button"
                  class="chip"
                  aria-pressed={filter === FAVORITEN}
                  onClick={() => setFilter(filter === FAVORITEN ? null : FAVORITEN)}
                  data-testid="filter-favorites"
                >
                  ★ Favoriten{anzahlFavoriten ? ` (${anzahlFavoriten})` : ''}
                </button>
                {filterOptionen.map((f) => (
                  <button type="button" class="chip" key={f} aria-pressed={filter === f} onClick={() => setFilter(filter === f ? null : f)}>
                    {f}
                  </button>
                ))}
              </div>
            )}
          </>
        )
      }
    >
      <InstallHint />
      <BackupReminder />
      {!suche.trim() && !filter && vorschlaege.length > 0 && (rezepte?.length ?? 0) >= 3 && statData && (
        <section class="suggest">
          <h2 class="section-title" style={{ paddingLeft: 0 }}>Lange nicht gekocht – wie wäre es mal wieder mit …</h2>
          <VorschlagKarten vorschlaege={vorschlaege} heute={statData.heute} />
        </section>
      )}
      {loading && !rezepte ? (
        <Spinner />
      ) : (rezepte?.length ?? 0) === 0 ? (
        <EmptyState
          icon={<IconBook />}
          title="Noch keine Rezepte"
          text="Lege dein erstes Rezept an – mit Zutaten, Arbeitsschritten und Foto."
          action={
            <button type="button" class="btn btn-primary btn-lg" onClick={() => navigate('/rezepte/neu')}>
              <IconPlus /> Rezept anlegen
            </button>
          }
        />
      ) : sichtbar.length === 0 ? (
        <EmptyState icon={<IconBook />} title="Keine Treffer" text="Suche oder Filter anpassen." />
      ) : view === 'grid' ? (
        <div class="recipe-grid" data-testid="recipe-list">
          {sichtbar.map((r) => (
            <RecipeCard key={r.id} rezept={r} statistik={stats.get(r.id)} />
          ))}
        </div>
      ) : (
        <ul class="list" data-testid="recipe-list">
          {sichtbar.map((r) => (
            <li key={r.id}>
              <RecipeRow rezept={r} statistik={stats.get(r.id)} />
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

export function RecipeThumb(props: { fotoId: string | undefined; class: string; alt: string }) {
  const url = useFotoUrl(props.fotoId, 'thumb');
  if (!url)
    return (
      <div class={props.class} aria-hidden="true">
        <IconDish />
      </div>
    );
  return <img class={props.class} src={url} alt={props.alt} loading="lazy" />;
}

function meta(r: Rezept, s?: RezeptStatistik): string {
  const parts = [r.kategorie];
  if (r.zubereitungszeit) parts.push(`${r.zubereitungszeit} Min.`);
  if (s?.anzahlGekocht) parts.push(`${s.anzahlGekocht}× gekocht`);
  return parts.filter(Boolean).join(' · ');
}

function RecipeCard({ rezept, statistik }: { rezept: Rezept; statistik?: RezeptStatistik }) {
  return (
    <a class="recipe-card" href={`#/rezepte/${rezept.id}`} data-testid="recipe-card">
      {rezept.favorit && (
        <span class="fav-star" aria-label="Favorit" data-testid="fav-badge">
          <IconStar />
        </span>
      )}
      <RecipeThumb fotoId={rezept.fotoId} class="thumb" alt="" />
      <div class="recipe-card-body">
        <div class="recipe-card-title">{rezept.titel}</div>
        <div class="recipe-card-meta">{meta(rezept, statistik)}</div>
      </div>
    </a>
  );
}

function RecipeRow({ rezept, statistik }: { rezept: Rezept; statistik?: RezeptStatistik }) {
  return (
    <a class="row" href={`#/rezepte/${rezept.id}`} data-testid="recipe-card">
      <RecipeThumb fotoId={rezept.fotoId} class="row-thumb" alt="" />
      <div class="row-main">
        <div class="row-title">
          {rezept.favorit && (
            <span class="fav-star" aria-label="Favorit">
              <IconStar width={15} height={15} />{' '}
            </span>
          )}
          {rezept.titel}
        </div>
        <div class="row-sub flex" style={{ gap: 10 }}>
          <span>{rezept.kategorie}</span>
          {rezept.zubereitungszeit ? (
            <span class="flex" style={{ gap: 3 }}>
              <IconClock width={14} height={14} /> {rezept.zubereitungszeit} Min.
            </span>
          ) : null}
          <span class="flex" style={{ gap: 3 }}>
            <IconUsers width={14} height={14} /> {rezept.basisPortionen}
          </span>
          {statistik?.anzahlGekocht ? <span>{statistik.anzahlGekocht}× gekocht</span> : null}
        </div>
      </div>
      <IconChevronRight class="chevron" />
    </a>
  );
}
