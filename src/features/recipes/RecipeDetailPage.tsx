import { useEffect, useState } from 'preact/hooks';
import { repos } from '../../data';
import type { Lebensmittel } from '../../domain/types';
import { scaleZutaten } from '../../domain/scaling';
import { formatMenge } from '../../domain/units';
import { EmptyState, Page, Spinner, Stepper } from '../../ui/components';
import { confirmDialog, toast } from '../../ui/dialogs';
import { useFotoUrl, useQuery } from '../../ui/hooks';
import { IconCheckCircle, IconClock, IconCopy, IconDish, IconDoc, IconEdit, IconHistory, IconPlay, IconStar, IconTrash, IconUsers } from '../../ui/icons';
import { goBack, navigate } from '../../router';
import { useFileShare } from '../../ui/share';
import { toISODate } from '../../domain/dates';
import { alsGekochtBuchen } from '../weekplan/WeekplanPage';
import { statistikText, useRezeptStatistik } from './stats';

export function useRezeptMitLebensmitteln(id: string) {
  return useQuery(
    async () => {
      const [rezept, lm] = await Promise.all([repos().rezepte.get(id), repos().lebensmittel.list()]);
      return { rezept, lebensmittel: new Map(lm.map((l) => [l.id, l])) };
    },
    [id],
    ['rezepte', 'lebensmittel'],
  );
}

export function zutatName(lm: ReadonlyMap<string, Lebensmittel>, id: string): string {
  return lm.get(id)?.name ?? 'Unbekanntes Lebensmittel';
}

export function RecipeDetailPage({ id }: { id: string }) {
  const { data, loading } = useRezeptMitLebensmitteln(id);
  const rezept = data?.rezept;
  const [personen, setPersonen] = useState<number | null>(null);
  const fotoUrl = useFotoUrl(rezept?.fotoId, 'full');
  const share = useFileShare();
  const { data: statData } = useRezeptStatistik();

  useEffect(() => {
    if (rezept && personen === null) setPersonen(rezept.basisPortionen);
  }, [rezept, personen]);

  if (loading && !data) return <Page title="Rezept" back={{ label: 'Rezepte', onClick: () => goBack('/rezepte') }}><Spinner /></Page>;
  if (!rezept || !data)
    return (
      <Page title="Rezept" back={{ label: 'Rezepte', onClick: () => goBack('/rezepte') }}>
        <EmptyState icon={<IconDish />} title="Rezept nicht gefunden" text="Es wurde möglicherweise gelöscht." />
      </Page>
    );

  const p = personen ?? rezept.basisPortionen;
  const zutaten = scaleZutaten(rezept, p);

  const loeschen = async () => {
    const verwendet = await repos().rezepte.usageCount(rezept.id);
    const ok = await confirmDialog({
      title: `„${rezept.titel}“ löschen?`,
      message:
        verwendet > 0
          ? `Das Rezept ist ${verwendet}× im Wochenplan eingeplant. Diese Einträge werden ebenfalls entfernt. Das kann nicht rückgängig gemacht werden.`
          : 'Das kann nicht rückgängig gemacht werden.',
      confirmLabel: 'Löschen',
      destructive: true,
    });
    if (!ok) return;
    await repos().rezepte.delete(rezept.id);
    toast('Rezept gelöscht');
    navigate('/rezepte', { replace: true });
  };

  const duplizieren = async () => {
    const kopie = await repos().rezepte.duplicate(rezept.id);
    toast('Rezept dupliziert');
    navigate(`/rezepte/${kopie.id}/bearbeiten`);
  };

  const pdf = () =>
    share.run(
      async () => {
        const [{ createRecipePdf }, foto] = await Promise.all([
          import('../../pdf/recipePdf'),
          rezept.fotoId ? repos().fotos.get(rezept.fotoId) : Promise.resolve(undefined),
        ]);
        return createRecipePdf(rezept, p, data.lebensmittel, foto?.blob);
      },
      'Rezept als PDF',
    );

  return (
    <Page
      title={rezept.titel}
      back={{ label: 'Rezepte', onClick: () => goBack('/rezepte') }}
      actions={
        <>
          <button
            type="button"
            class={`btn btn-plain ${rezept.favorit ? 'fav-on' : ''}`}
            aria-pressed={!!rezept.favorit}
            aria-label={rezept.favorit ? 'Aus Favoriten entfernen' : 'Als Favorit markieren'}
            data-testid="favorite-toggle"
            onClick={() => {
              const neu = !rezept.favorit;
              void repos()
                .rezepte.setFavorit(rezept.id, neu)
                .then(() => toast(neu ? 'Zu Favoriten hinzugefügt' : 'Aus Favoriten entfernt'));
            }}
          >
            <IconStar />
          </button>
          <button type="button" class="btn btn-plain" onClick={() => navigate(`/rezepte/${rezept.id}/bearbeiten`)} data-testid="edit-recipe" aria-label="Bearbeiten">
            <IconEdit /> <span class="hide-narrow">Bearbeiten</span>
          </button>
        </>
      }
    >
      <div class="detail-layout">
        <div>
          {fotoUrl ? (
            <img class="hero" src={fotoUrl} alt={`Foto: ${rezept.titel}`} data-testid="recipe-photo" />
          ) : null}
          <h2 class="large-title">{rezept.titel}</h2>
          <div class="meta-line">
            <span class="badge">{rezept.kategorie}</span>
            {rezept.tags.map((t) => (
              <span class="badge" key={t}>
                {t}
              </span>
            ))}
            {rezept.zubereitungszeit ? (
              <span class="flex" style={{ gap: 4 }}>
                <IconClock width={16} height={16} /> {rezept.zubereitungszeit} Min.
              </span>
            ) : null}
            <span class="flex" style={{ gap: 4 }}>
              <IconUsers width={16} height={16} /> Basis: {rezept.basisPortionen} Portionen
            </span>
          </div>
          {statData && (
            <div class="stat-line" data-testid="cook-stats">
              <IconHistory />
              <span class="grow">{statistikText(statData.stats.get(rezept.id), statData.heute)}</span>
              <button
                type="button"
                class="btn btn-plain"
                data-testid="mark-cooked"
                onClick={() =>
                  void alsGekochtBuchen({ rezeptId: rezept.id, personen: p, datum: toISODate(new Date()), titel: rezept.titel })
                }
              >
                <IconCheckCircle /> Heute gekocht
              </button>
            </div>
          )}
          <div class="btn-row mb-4">
            <button
              type="button"
              class="btn btn-primary grow"
              disabled={rezept.schritte.length === 0}
              onClick={() => navigate(`/rezepte/${rezept.id}/kochen?p=${p}`)}
              data-testid="cook-mode"
            >
              <IconPlay /> Kochmodus
            </button>
            <button type="button" class="btn grow" onClick={pdf} disabled={share.busy} data-testid="recipe-pdf">
              <IconDoc /> {share.busy ? 'Erzeuge PDF …' : 'PDF'}
            </button>
          </div>
          <div class="btn-row mb-4">
            <button type="button" class="btn grow" onClick={duplizieren}>
              <IconCopy /> Duplizieren
            </button>
            <button type="button" class="btn btn-danger grow" onClick={loeschen} data-testid="delete-recipe">
              <IconTrash /> Löschen
            </button>
          </div>
        </div>

        <div>
          <section class="section ingredients">
            <div class="portion-box">
              <strong>Personen</strong>
              <Stepper value={p} onChange={setPersonen} label="Personen" testId="portion-input" />
            </div>
            <h2 class="section-title">Zutaten für {p} {p === 1 ? 'Person' : 'Personen'}</h2>
            {zutaten.length === 0 ? (
              <p class="muted">Keine Zutaten erfasst.</p>
            ) : (
              <ul class="list" data-testid="ingredient-list">
                {zutaten.map((z, i) => (
                  <li key={i} class="row">
                    <div class="row-main">
                      <div>{zutatName(data.lebensmittel, z.lebensmittelId)}</div>
                      {z.notiz && <div class="row-sub">{z.notiz}</div>}
                    </div>
                    <div class="row-value">{formatMenge(z.menge, z.einheit)}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section class="section">
            <h2 class="section-title">Zubereitung</h2>
            {rezept.schritte.length === 0 ? (
              <p class="muted">Keine Arbeitsschritte erfasst.</p>
            ) : (
              <ol class="steps">
                {rezept.schritte.map((s) => (
                  <li key={s.nummer}>
                    <span class="step-num">{s.nummer}</span>
                    <div>
                      <div>{s.text}</div>
                      {s.dauerMinuten ? <div class="row-sub">ca. {s.dauerMinuten} Min.</div> : null}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
      {share.sheet}
    </Page>
  );
}

