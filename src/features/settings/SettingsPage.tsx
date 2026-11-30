import { useEffect, useRef, useState } from 'preact/hooks';
import { repos, type BackupVorschau, type ImportModus } from '../../data';
import { daysBetween, formatZeitpunkt, toISODate } from '../../domain/dates';
import { ALLE_SLOTS, type MahlzeitSlotId } from '../../domain/types';
import { formatNumber } from '../../domain/units';
import { rezeptKategorien } from '../../domain/kategorien';
import { seedDemoDaten } from '../../data/seed';
import { Page, Segmented, Sheet, Spinner, Stepper, Toggle } from '../../ui/components';
import { confirmDialog, toast } from '../../ui/dialogs';
import { useQuery } from '../../ui/hooks';
import { IconChevronRight, IconDownload, IconUpload } from '../../ui/icons';
import { useFileShare } from '../../ui/share';
import { navigate } from '../../router';
import { isStandalone, requestPersistentStorage } from '../../pwa/pwa';
import { BACKUP_ERINNERUNG_TAGE } from './BackupReminder';

export function SettingsPage() {
  const { data, loading } = useQuery(
    async () => {
      const r = repos();
      const [settings, lm, rezepte] = await Promise.all([r.einstellungen.get(), r.lebensmittel.list(), r.rezepte.list()]);
      const anzahlKategorien = rezeptKategorien(settings.rezeptKategorien, rezepte.map((x) => x.kategorie)).length;
      return { settings, anzahlLebensmittel: lm.length, anzahlKategorien };
    },
    [],
    ['einstellungen', 'lebensmittel', 'rezepte'],
  );
  const share = useFileShare();
  const fileRef = useRef<HTMLInputElement>(null);
  const [importDatei, setImportDatei] = useState<{ json: string; name: string; vorschau: BackupVorschau } | null>(null);

  if (loading && !data) return <Page title="Einstellungen"><Spinner /></Page>;
  if (!data) return <Page title="Einstellungen"><p>Fehler beim Laden.</p></Page>;
  const { settings } = data;
  const update = (patch: Parameters<ReturnType<typeof repos>['einstellungen']['update']>[0]) => void repos().einstellungen.update(patch);

  const tageSeit = settings.letzteSicherung ? daysBetween(settings.letzteSicherung, new Date()) : Infinity;
  const ueberfaellig = tageSeit > BACKUP_ERINNERUNG_TAGE;

  const exportieren = () =>
    share.run(
      async () => {
        const json = await repos().backup.exportieren();
        const name = `kochapp-sicherung-${toISODate(new Date())}.json`;
        return new File([json], name, { type: 'application/json' });
      },
      'Datensicherung',
      () => {
        void repos().einstellungen.update({ letzteSicherung: new Date().toISOString() });
      },
    );

  const dateiGewaehlt = async (file: File | undefined) => {
    if (!file) return;
    try {
      const json = await file.text();
      const vorschau = repos().backup.vorschau(json);
      setImportDatei({ json, name: file.name, vorschau });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Datei konnte nicht gelesen werden', { timeout: 6000 });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const toggleSlot = (id: MahlzeitSlotId, on: boolean) => {
    const next = ALLE_SLOTS.map((s) => s.id).filter((s) => (s === id ? on : settings.slots.includes(s)));
    if (next.length === 0) {
      toast('Mindestens eine Mahlzeit muss aktiv sein.');
      return;
    }
    update({ slots: next });
  };

  return (
    <Page title="Einstellungen" narrow>
      <section class="section">
        <h2 class="section-title">Datensicherung</h2>
        <div class={`banner ${ueberfaellig ? '' : 'info'}`} data-testid="backup-status">
          <div class="banner-body">
            <strong>
              {settings.letzteSicherung ? `Letzte Sicherung: ${formatZeitpunkt(settings.letzteSicherung)}` : 'Noch keine Sicherung erstellt'}
            </strong>
            <span class="small">
              {ueberfaellig
                ? `Bitte regelmäßig sichern (spätestens alle ${BACKUP_ERINNERUNG_TAGE} Tage). Alle Daten liegen nur auf diesem Gerät.`
                : 'Die Sicherung enthält alle Rezepte, Fotos, Wochenpläne, Lagerbestände, Kochprotokoll und Einstellungen.'}
            </span>
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary grow" onClick={exportieren} disabled={share.busy} data-testid="backup-export">
            <IconDownload /> {share.busy ? 'Erstelle …' : 'Sicherung erstellen'}
          </button>
          <label class="btn grow">
            <IconUpload /> Sicherung importieren
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              class="visually-hidden"
              data-testid="backup-import-input"
              onChange={(e) => void dateiGewaehlt((e.currentTarget as HTMLInputElement).files?.[0])}
            />
          </label>
        </div>
        <p class="section-footer">
          „Sicherung erstellen“ öffnet das Teilen-Menü: „In Dateien sichern“, AirDrop (z. B. vom iPad aufs iPhone) oder Mail. Zum
          Übertragen auf ein anderes Gerät die Datei dort über „Sicherung importieren“ einlesen.
        </p>
      </section>

      <section class="section">
        <h2 class="section-title">Wochenplan</h2>
        <ul class="list">
          <li class="row">
            <span class="row-main">Wochentage</span>
            <div style={{ width: 200 }}>
              <Segmented
                label="Wochentage"
                value={settings.wochentage}
                onChange={(v) => update({ wochentage: v })}
                options={[
                  { value: 'mo-fr', label: 'Mo–Fr' },
                  { value: 'mo-so', label: 'Mo–So' },
                ]}
              />
            </div>
          </li>
          {ALLE_SLOTS.map((s) => (
            <li class="row" key={s.id}>
              <span class="row-main">{s.name}</span>
              <Toggle checked={settings.slots.includes(s.id)} onChange={(v) => toggleSlot(s.id, v)} label={s.name} />
            </li>
          ))}
          <li class="row" style={{ flexWrap: 'wrap' }}>
            <span class="row-main">Standard-Personenzahl</span>
            <Stepper value={settings.standardPersonen} onChange={(v) => update({ standardPersonen: v })} label="Standard-Personenzahl" small />
          </li>
        </ul>
        <p class="section-footer">Die Standard-Personenzahl gilt für neue Wochen und lässt sich pro Woche und Eintrag anpassen.</p>
      </section>

      <section class="section">
        <h2 class="section-title">Stammdaten</h2>
        <ul class="list">
          <li>
            <a class="row" href="#/einstellungen/lebensmittel" data-testid="link-lebensmittel">
              <span class="row-main">Lebensmittel</span>
              <span class="row-value">{data.anzahlLebensmittel}</span>
              <IconChevronRight class="chevron" />
            </a>
          </li>
          <li>
            <a class="row" href="#/einstellungen/kategorien" data-testid="link-kategorien">
              <span class="row-main">Rezeptkategorien</span>
              <span class="row-value">{data.anzahlKategorien}</span>
              <IconChevronRight class="chevron" />
            </a>
          </li>
          <li>
            <button
              type="button"
              class="row"
              onClick={async () => {
                const ok = await confirmDialog({
                  title: 'Beispielrezepte hinzufügen?',
                  message: 'Die 4 Demo-Rezepte werden (erneut) angelegt. Vorhandene Rezepte bleiben erhalten.',
                  confirmLabel: 'Hinzufügen',
                });
                if (!ok) return;
                await seedDemoDaten(repos());
                toast('Beispielrezepte hinzugefügt');
              }}
            >
              <span class="row-main" style={{ color: 'var(--tint)' }}>
                Beispielrezepte hinzufügen
              </span>
            </button>
          </li>
        </ul>
      </section>

      <StorageInfo />

      <section class="section">
        <h2 class="section-title">Über die App</h2>
        <ul class="list">
          <li class="row">
            <span class="row-main">Version</span>
            <span class="row-value">
              {__APP_VERSION__} ({formatZeitpunkt(__BUILD_TIME__)})
            </span>
          </li>
          <li class="row">
            <span class="row-main">Modus</span>
            <span class="row-value">{isStandalone() ? 'Installierte Web-App' : 'Browser-Tab'}</span>
          </li>
          {!isStandalone() && (
            <li>
              <button type="button" class="row" onClick={() => update({ installHinweisAusgeblendet: false })}>
                <span class="row-main" style={{ color: 'var(--tint)' }}>
                  Installationshinweis wieder anzeigen
                </span>
              </button>
            </li>
          )}
        </ul>
        <p class="section-footer">
          Keine Konten, keine Tracker, kein Server: Alle Daten bleiben auf diesem Gerät. Updates werden automatisch geladen; bei
          einer neuen Version erscheint unten der Hinweis „Jetzt neu laden“.
        </p>
      </section>

      {importDatei && <ImportSheet datei={importDatei} onClose={() => setImportDatei(null)} />}
      {share.sheet}
    </Page>
  );
}

function StorageInfo() {
  const [info, setInfo] = useState<{ persisted?: boolean; usage?: number; quota?: number }>({});
  useEffect(() => {
    void (async () => {
      const s = navigator.storage;
      const res: { persisted?: boolean; usage?: number; quota?: number } = {};
      try {
        if (s && typeof s.persisted === 'function') res.persisted = await s.persisted();
        if (s && typeof s.estimate === 'function') {
          const e = await s.estimate();
          res.usage = e.usage;
          res.quota = e.quota;
        }
      } catch {
        /* nicht verfügbar */
      }
      setInfo(res);
    })();
  }, []);
  const mb = (b: number) => `${formatNumber(b / 1024 / 1024, 1)} MB`;
  return (
    <section class="section">
      <h2 class="section-title">Speicher</h2>
      <ul class="list">
        <li class="row">
          <span class="row-main">Dauerhafter Speicher</span>
          <span class="row-value">{info.persisted === undefined ? 'nicht abfragbar' : info.persisted ? 'aktiv' : 'nicht gewährt'}</span>
        </li>
        {info.usage !== undefined && (
          <li class="row">
            <span class="row-main">Belegt</span>
            <span class="row-value">
              {mb(info.usage)}
              {info.quota ? ` von ${mb(info.quota)}` : ''}
            </span>
          </li>
        )}
        {info.persisted === false && (
          <li>
            <button
              type="button"
              class="row"
              onClick={async () => {
                const ok = await requestPersistentStorage();
                setInfo((i) => ({ ...i, persisted: ok }));
                toast(ok ? 'Dauerhafter Speicher aktiv' : 'Nicht gewährt – App über den Home-Bildschirm nutzen und regelmäßig sichern.');
              }}
            >
              <span class="row-main" style={{ color: 'var(--tint)' }}>
                Dauerhaften Speicher anfordern
              </span>
            </button>
          </li>
        )}
      </ul>
      <p class="section-footer">
        Safari kann Daten von Websites löschen, die länger nicht genutzt wurden. Als Home-Bildschirm-App ist das Risiko gering –
        trotzdem regelmäßig sichern.
      </p>
    </section>
  );
}

function ImportSheet(props: { datei: { json: string; name: string; vorschau: BackupVorschau }; onClose: () => void }) {
  const [modus, setModus] = useState<ImportModus>('zusammenfuehren');
  const [busy, setBusy] = useState(false);
  const v = props.datei.vorschau;

  const importieren = async () => {
    if (modus === 'ersetzen') {
      const ok = await confirmDialog({
        title: 'Alle Daten ersetzen?',
        message: 'Alle Rezepte, Fotos, Wochenpläne, Lagerbestände und Einstellungen auf diesem Gerät werden durch die Sicherung ersetzt.',
        confirmLabel: 'Ersetzen',
        destructive: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await repos().backup.importieren(props.datei.json, modus);
      toast('Sicherung importiert');
      props.onClose();
      navigate('/rezepte');
    } catch (e) {
      toast(`Import fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}`, { timeout: 8000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title="Sicherung importieren"
      onClose={props.onClose}
      testId="import-sheet"
      footer={
        <>
          <button type="button" class="btn" onClick={props.onClose}>
            Abbrechen
          </button>
          <button type="button" class="btn btn-primary" onClick={() => void importieren()} disabled={busy} data-testid="import-confirm">
            {busy ? 'Importiere …' : 'Importieren'}
          </button>
        </>
      }
    >
      <p class="muted small" style={{ marginTop: 0 }}>
        {props.datei.name}
      </p>
      <ul class="list mb-4" data-testid="import-preview">
        <li class="row">
          <span class="row-main">Erstellt am</span>
          <span class="row-value">{v.exportiertAm ? formatZeitpunkt(v.exportiertAm) : 'unbekannt'}</span>
        </li>
        <li class="row">
          <span class="row-main">Rezepte</span>
          <span class="row-value">{v.anzahl.rezepte}</span>
        </li>
        <li class="row">
          <span class="row-main">Fotos</span>
          <span class="row-value">{v.anzahl.fotos}</span>
        </li>
        <li class="row">
          <span class="row-main">Lebensmittel</span>
          <span class="row-value">{v.anzahl.lebensmittel}</span>
        </li>
        <li class="row">
          <span class="row-main">Wochenpläne</span>
          <span class="row-value">{v.anzahl.wochenplaene}</span>
        </li>
        <li class="row">
          <span class="row-main">Lagerbuchungen</span>
          <span class="row-value">{v.anzahl.lagerbewegungen}</span>
        </li>
        <li class="row">
          <span class="row-main">Kochprotokoll</span>
          <span class="row-value">{v.anzahl.kochprotokoll}</span>
        </li>
      </ul>
      <div class="field">
        <span class="field-label">Vorgehen</span>
        <Segmented
          label="Importmodus"
          value={modus}
          onChange={setModus}
          options={[
            { value: 'zusammenfuehren', label: 'Zusammenführen' },
            { value: 'ersetzen', label: 'Ersetzen' },
          ]}
        />
      </div>
      <p class="small muted">
        {modus === 'zusammenfuehren'
          ? 'Neue Rezepte und Wochen werden ergänzt. Bei gleichen Rezepten gewinnt die neuere Änderung. Gleichnamige Lebensmittel werden zusammengelegt. Eigene Einstellungen bleiben.'
          : 'Alle vorhandenen Daten auf diesem Gerät werden gelöscht und durch die Sicherung ersetzt.'}
      </p>
    </Sheet>
  );
}
