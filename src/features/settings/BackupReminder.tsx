import { repos } from '../../data';
import { daysBetween, formatZeitpunkt } from '../../domain/dates';
import { useQuery } from '../../ui/hooks';
import { IconWarning } from '../../ui/icons';
import { navigate } from '../../router';

export const BACKUP_ERINNERUNG_TAGE = 14;

/** Erinnerung, wenn seit über 14 Tagen (oder noch nie) gesichert wurde. */
export function BackupReminder() {
  const { data } = useQuery(
    async () => {
      const [s, rezepte] = await Promise.all([repos().einstellungen.get(), repos().rezepte.list()]);
      return { letzte: s.letzteSicherung, hatDaten: rezepte.length > 0 };
    },
    [],
    ['einstellungen', 'rezepte'],
  );
  if (!data || !data.hatDaten) return null;
  const tage = data.letzte ? daysBetween(data.letzte, new Date()) : Infinity;
  if (tage <= BACKUP_ERINNERUNG_TAGE) return null;
  return (
    <div class="banner" role="note" data-testid="backup-reminder">
      <IconWarning />
      <div class="banner-body">
        <strong>{data.letzte ? `Letzte Sicherung vor ${tage} Tagen` : 'Noch keine Datensicherung'}</strong>
        <span class="small">
          {data.letzte ? `Zuletzt am ${formatZeitpunkt(data.letzte)}. ` : ''}Die Daten liegen nur auf diesem Gerät.
        </span>
      </div>
      <button type="button" class="btn btn-plain" onClick={() => navigate('/einstellungen')}>
        Sichern
      </button>
    </div>
  );
}
