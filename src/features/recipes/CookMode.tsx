import { useEffect, useRef, useState } from 'preact/hooks';
import { scaleZutaten } from '../../domain/scaling';
import { formatMenge } from '../../domain/units';
import { Spinner } from '../../ui/components';
import { IconChevronLeft, IconChevronRight, IconClose } from '../../ui/icons';
import { goBack } from '../../router';
import { useRezeptMitLebensmitteln, zutatName } from './RecipeDetailPage';

/** Bildschirm wach halten: Screen Wake Lock API (Safari 16.4+), sonst stiller Verzicht. */
function useWakeLock() {
  useEffect(() => {
    type Sentinel = { release: () => Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } };
    let sentinel: Sentinel | undefined;
    let cancelled = false;
    const request = async () => {
      try {
        if (nav.wakeLock && document.visibilityState === 'visible') {
          sentinel = await nav.wakeLock.request('screen');
          if (cancelled) void sentinel.release();
        }
      } catch {
        // nicht unterstützt oder abgelehnt – still ignorieren
      }
    };
    void request();
    // Wake Lock wird beim Verlassen der Seite freigegeben → bei Rückkehr erneut anfordern
    const onVis = () => document.visibilityState === 'visible' && void request();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release().catch(() => undefined);
    };
  }, []);
}

export function CookMode({ id, personen }: { id: string; personen?: number }) {
  const { data } = useRezeptMitLebensmitteln(id);
  const [index, setIndex] = useState(0); // 0 = Zutatenübersicht, 1..n = Schritte
  const touch = useRef<{ x: number; y: number } | null>(null);
  useWakeLock();

  const rezept = data?.rezept;
  const total = (rezept?.schritte.length ?? 0) + 1;
  const go = (d: 1 | -1) => setIndex((i) => Math.min(total - 1, Math.max(0, i + d)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') go(1);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'Escape') goBack(`/rezepte/${id}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!rezept || !data)
    return (
      <div class="cook">
        <Spinner />
      </div>
    );

  const p = personen && personen > 0 ? personen : rezept.basisPortionen;
  const schritt = index > 0 ? rezept.schritte[index - 1] : undefined;

  return (
    <div
      class="cook"
      data-testid="cook-view"
      onTouchStart={(e) => {
        const t = e.touches[0];
        if (t) touch.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        const start = touch.current;
        const t = e.changedTouches[0];
        touch.current = null;
        if (!start || !t) return;
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
      }}
    >
      <div class="cook-top">
        <button type="button" class="btn icon-btn" aria-label="Kochmodus beenden" onClick={() => goBack(`/rezepte/${id}`)}>
          <IconClose />
        </button>
        <div class="title">{rezept.titel}</div>
        <span class="badge">{p} Pers.</span>
      </div>
      <div class="cook-progress" aria-hidden="true">
        <div style={{ width: `${(index / Math.max(1, total - 1)) * 100}%` }} />
      </div>
      <div class="cook-stage" aria-live="polite">
        {index === 0 ? (
          <>
            <div class="cook-label">Zutaten für {p} Personen</div>
            <ul class="list cook-ing">
              {scaleZutaten(rezept, p).map((z, i) => (
                <li key={i} class="row">
                  <span class="row-main">
                    {zutatName(data.lebensmittel, z.lebensmittelId)}
                    {z.notiz ? <span class="muted">, {z.notiz}</span> : null}
                  </span>
                  <strong>{formatMenge(z.menge, z.einheit)}</strong>
                </li>
              ))}
            </ul>
          </>
        ) : (
          schritt && (
            <>
              <div class="cook-label">
                Schritt {schritt.nummer} von {rezept.schritte.length}
                {schritt.dauerMinuten ? ` · ca. ${schritt.dauerMinuten} Min.` : ''}
              </div>
              <div class="cook-text" data-testid="cook-step-text">
                {schritt.text}
              </div>
            </>
          )
        )}
      </div>
      <div class="cook-nav">
        <button type="button" class="btn" onClick={() => go(-1)} disabled={index === 0}>
          <IconChevronLeft /> Zurück
        </button>
        {index < total - 1 ? (
          <button type="button" class="btn btn-primary" onClick={() => go(1)} data-testid="cook-next">
            Weiter <IconChevronRight />
          </button>
        ) : (
          <button type="button" class="btn btn-primary" onClick={() => goBack(`/rezepte/${id}`)}>
            Fertig
          </button>
        )}
      </div>
    </div>
  );
}
