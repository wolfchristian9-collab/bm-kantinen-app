import { addDays, formatWoche, mondayOf, toISODate } from '../../domain/dates';
import type { Wochentage } from '../../domain/types';
import { IconChevronLeft, IconChevronRight } from '../../ui/icons';

export const heuteMontag = () => mondayOf(toISODate(new Date()));

/** Wochenumschalter mit Kalenderwoche: ‹ KW 48 · 23.11.–27.11.2026 › */
export function WeekNav(props: { montag: string; wochentage: Wochentage; onChange: (montag: string) => void }) {
  const isCurrent = props.montag === heuteMontag();
  return (
    <div class="week-nav">
      <button type="button" class="btn icon-btn" aria-label="Vorherige Woche" onClick={() => props.onChange(addDays(props.montag, -7))}>
        <IconChevronLeft />
      </button>
      <div class="week-title" data-testid="week-title">
        {formatWoche(props.montag, props.wochentage)}
      </div>
      {!isCurrent && (
        <button type="button" class="btn btn-plain" onClick={() => props.onChange(heuteMontag())}>
          Heute
        </button>
      )}
      <button type="button" class="btn icon-btn" aria-label="Nächste Woche" onClick={() => props.onChange(addDays(props.montag, 7))}>
        <IconChevronRight />
      </button>
    </div>
  );
}

/** Liest den Montag aus dem Routenparameter, sonst aktuelle Woche. */
export function montagAusParam(p: string | undefined): string {
  if (p && /^\d{4}-\d{2}-\d{2}$/.test(p)) return mondayOf(p);
  return heuteMontag();
}
