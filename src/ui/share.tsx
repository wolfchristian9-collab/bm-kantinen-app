import { useState } from 'preact/hooks';
import { Sheet } from './components';
import { toast } from './dialogs';
import { IconDownload, IconShare } from './icons';

/**
 * Teilen einer erzeugten Datei über das iOS-Teilen-Menü (In Dateien sichern, AirDrop, Drucken).
 * `navigator.share` mit Dateien: Safari/iOS 15+. Fallback: Download bzw. neuer Tab.
 */

export type ShareResult = 'shared' | 'cancelled' | 'downloaded' | 'needs-gesture';

export function canShareFile(file: File): boolean {
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function shareFile(file: File, title: string): Promise<ShareResult> {
  if (canShareFile(file)) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      const name = e instanceof Error ? e.name : '';
      if (name === 'AbortError') return 'cancelled';
      // NotAllowedError: Nutzergeste ist nach längerer Berechnung abgelaufen → erneut tippen lassen
      if (name === 'NotAllowedError') return 'needs-gesture';
      // andere Fehler: auf Download zurückfallen
    }
  }
  downloadFile(file);
  return 'downloaded';
}

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  // Safari ohne download-Unterstützung (ältere iOS-Web-Apps): in neuem Tab öffnen
  if (!('download' in a)) {
    window.open(url, '_blank');
  } else {
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function openFileInNewTab(file: File): void {
  const url = URL.createObjectURL(file);
  const w = window.open(url, '_blank');
  if (!w) window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
}

/**
 * Hook für „Datei erzeugen und teilen“. Ist die Nutzergeste abgelaufen (iOS),
 * erscheint ein Sheet mit „Teilen“-Knopf, der sofort teilt.
 */
export function useFileShare() {
  const [pending, setPending] = useState<{ file: File; title: string; onDone?: () => void } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (create: () => Promise<File>, title: string, onDone?: () => void) => {
    if (busy) return;
    setBusy(true);
    try {
      const file = await create();
      const res = await shareFile(file, title);
      if (res === 'needs-gesture') setPending({ file, title, onDone });
      else if (res === 'shared' || res === 'downloaded') {
        onDone?.();
        if (res === 'downloaded') toast(`„${file.name}“ wurde gespeichert`);
      }
    } catch (e) {
      toast(`Fehler: ${e instanceof Error ? e.message : String(e)}`, { timeout: 6000 });
    } finally {
      setBusy(false);
    }
  };

  const sheet = pending && (
    <Sheet title={pending.title} onClose={() => setPending(null)} testId="share-ready">
      <p class="muted" style={{ marginTop: 0 }}>
        „{pending.file.name}“ ist fertig.
      </p>
      <div class="btn-row">
        <button
          type="button"
          class="btn btn-primary btn-lg grow"
          onClick={() => {
            const p = pending;
            void shareFile(p.file, p.title).then((r) => {
              if (r === 'shared' || r === 'downloaded') p.onDone?.();
              if (r !== 'needs-gesture') setPending(null);
            });
          }}
        >
          <IconShare /> Teilen / Sichern
        </button>
        <button
          type="button"
          class="btn btn-lg grow"
          onClick={() => {
            openFileInNewTab(pending.file);
            pending.onDone?.();
            setPending(null);
          }}
        >
          <IconDownload /> Öffnen
        </button>
      </div>
    </Sheet>
  );

  return { run, busy, sheet };
}
