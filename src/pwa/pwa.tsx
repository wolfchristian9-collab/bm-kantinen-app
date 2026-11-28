import { useEffect, useState } from 'preact/hooks';
import { useRegisterSW } from 'virtual:pwa-register/preact';
import { repos } from '../data';
import { IconClose, IconShare } from '../ui/icons';

/** Läuft die App als installierte Web-App (Home-Bildschirm)? */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

/** Hinweis „Neue Version – jetzt neu laden“, sobald ein neuer Service Worker wartet. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // Installierte iOS-Web-Apps bleiben lange im Speicher: regelmäßig und beim Zurückkehren prüfen
      const check = () => {
        if (navigator.onLine) void registration.update().catch(() => undefined);
      };
      setInterval(check, 60 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });

  if (!needRefresh) return null;
  return (
    <div class="toast-host" style={{ zIndex: 300 }}>
      <div class="toast" role="alert" data-testid="update-prompt">
        <span>Neue Version verfügbar</span>
        <button type="button" onClick={() => void updateServiceWorker(true)}>
          Jetzt neu laden
        </button>
        <button type="button" aria-label="Später" onClick={() => setNeedRefresh(false)} style={{ color: '#aaa' }}>
          <IconClose width={18} height={18} />
        </button>
      </div>
    </div>
  );
}

/** Anleitungs-Banner „Zum Home-Bildschirm hinzufügen“ – nur im normalen Browser-Tab. */
export function InstallHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (isStandalone()) return;
    void repos()
      .einstellungen.get()
      .then((s) => setShow(!s.installHinweisAusgeblendet));
  }, []);
  if (!show) return null;
  const dismiss = () => {
    setShow(false);
    void repos().einstellungen.update({ installHinweisAusgeblendet: true });
  };
  return (
    <div class="banner info" role="note" data-testid="install-hint">
      <IconShare />
      <div class="banner-body">
        <strong>Als App installieren</strong>
        In Safari unten (iPad: oben) auf <b>Teilen</b> tippen und <b>„Zum Home-Bildschirm“</b> wählen. Danach startet die App im
        Vollbild und funktioniert auch ohne Internet.
      </div>
      <button type="button" class="btn icon-btn" aria-label="Hinweis ausblenden" onClick={dismiss}>
        <IconClose />
      </button>
    </div>
  );
}

/** Dauerhaften Speicher anfordern (schützt vor automatischem Löschen durch Safari). */
export async function requestPersistentStorage(): Promise<boolean | undefined> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      if (typeof navigator.storage.persisted === 'function' && (await navigator.storage.persisted())) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // nicht verfügbar – still ignorieren
  }
  return undefined;
}
