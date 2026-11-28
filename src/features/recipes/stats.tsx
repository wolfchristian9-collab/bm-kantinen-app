import { repos } from '../../data';
import { toISODate } from '../../domain/dates';
import { formatSeit, rezeptStatistik, type RezeptStatistik } from '../../domain/statistics';
import type { Rezept } from '../../domain/types';
import { useQuery } from '../../ui/hooks';
import { IconStar } from '../../ui/icons';
import { RecipeThumb } from './RecipeListPage';

/** Statistik aller Rezepte (Kochprotokoll + Wochenpläne), reagiert auf Änderungen. */
export function useRezeptStatistik() {
  return useQuery(
    async () => {
      const [protokoll, plaene] = await Promise.all([repos().kochen.list(), repos().wochenplaene.list()]);
      const heute = toISODate(new Date());
      return { stats: rezeptStatistik(protokoll, plaene, heute), heute };
    },
    [],
    ['kochprotokoll', 'wochenplaene'],
  );
}

/** „3× gekocht · zuletzt vor 2 Wochen“ bzw. „noch nie gekocht“ */
export function statistikText(s: RezeptStatistik | undefined, heute: string): string {
  if (!s || s.anzahlGekocht === 0) {
    return s?.zuletztVerwendet ? `noch nie als gekocht gebucht · zuletzt geplant ${formatSeit(s.zuletztVerwendet, heute)}` : 'noch nie gekocht';
  }
  return `${s.anzahlGekocht}× gekocht · zuletzt ${formatSeit(s.zuletztGekocht, heute)}`;
}

/** Kurzform für Karten: „nie verwendet“ / „vor 5 Wochen“ */
export function zuletztKurz(s: RezeptStatistik | undefined, heute: string): string {
  return s?.zuletztVerwendet ? formatSeit(s.zuletztVerwendet, heute) : 'noch nie gekocht';
}

/** Horizontale Vorschlagsleiste „Lange nicht gekocht“. */
export function VorschlagKarten(props: {
  vorschlaege: { rezept: Rezept; statistik: RezeptStatistik }[];
  heute: string;
  onPick?: (r: Rezept) => void;
}) {
  return (
    <div class="suggest-row" data-testid="suggestions">
      {props.vorschlaege.map(({ rezept, statistik }) => {
        const inhalt = (
          <>
            <RecipeThumb fotoId={rezept.fotoId} class="thumb" alt="" />
            <div class="suggest-card-body">
              <div class="suggest-card-title">
                {rezept.favorit && (
                  <span class="fav-star" aria-label="Favorit">
                    <IconStar width={13} height={13} />{' '}
                  </span>
                )}
                {rezept.titel}
              </div>
              <div class="suggest-card-meta">{zuletztKurz(statistik, props.heute)}</div>
            </div>
          </>
        );
        return props.onPick ? (
          <button type="button" class="suggest-card" key={rezept.id} onClick={() => props.onPick?.(rezept)} data-testid="suggestion-card" style={{ border: 0, padding: 0, textAlign: 'left', cursor: 'pointer' }}>
            {inhalt}
          </button>
        ) : (
          <a class="suggest-card" key={rezept.id} href={`#/rezepte/${rezept.id}`} data-testid="suggestion-card">
            {inhalt}
          </a>
        );
      })}
    </div>
  );
}
