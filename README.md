# KochApp

Offline-fähige Web-App (PWA) „KochApp“: Rezepte mit Fotos und Kochmodus, Wochenplan, automatische Einkaufsliste und PDF-Export. Läuft auf iPhone und iPad (ab iOS 15) als Home-Bildschirm-App, ohne Backend, ohne Konto, ohne Tracker. Alle Daten bleiben auf dem Gerät (IndexedDB).

- **Rezepte:** Zutaten aus Lebensmittel-Stammdaten, Schritte, Foto, Tags, Suche/Filter, Portionsregler, Kochmodus (Bildschirm bleibt an, Wischen zwischen Schritten), Rezept-PDF
- **Wochenplan:** Mo–Fr (optional Wochenende), Rezepte je Tag mit Personenzahl, Einträge verschieben, Woche kopieren, Speiseplan-PDF (A4 quer)
- **Einkaufsliste:** aus dem Wochenplan summiert, Einheiten zusammengeführt (g/kg, ml/l), nach Kategorie gruppiert, abhaken, Extra-Positionen, PDF; zieht den Lagerbestand ab
- **Lager:** Bestände je Lebensmittel, Zugang/Entnahme/Inventur mit Verlauf; „Gekocht“ (im Wochenplan oder am Rezept) bucht die Zutaten automatisch ab
- **Favoriten & Statistik:** Lieblingsrezepte, „wie oft gekocht“, Vorschläge für lange nicht gekochte Rezepte
- **Einstellungen:** Lebensmittel und Rezeptkategorien verwalten (anlegen, umbenennen, sortieren, löschen), Standard-Personenzahl, Sicherung exportieren/importieren (mit Erinnerung nach 14 Tagen)

Technik und Begründungen: [DECISIONS.md](DECISIONS.md). Mögliche Erweiterungen (Mindestbestand, Sync): [ROADMAP.md](ROADMAP.md).

### Lager im Alltag

1. **Einlagern:** Tab *Lager* → *Zugang*, oder in der Einkaufsliste gekaufte Positionen abhaken → *Abgehakte einlagern*. Auch zusätzliche Positionen („2 Kisten Wasser“) lassen sich so einlagern: Menge und Einheit werden aus dem Text erkannt, unbekannte Lebensmittel werden dabei angelegt (Kategorie „Sonstiges“).
2. **Planen:** Die Einkaufsliste zieht vorhandene Bestände automatisch ab (Schalter oben in der Liste). Vollständig gedeckte Zutaten stehen unter „Aus dem Lager gedeckt“.
3. **Kochen:** Im Wochenplan auf das Gericht tippen → *Als gekocht markieren* (oder am Rezept *Heute gekocht*). Die Zutaten werden für die eingetragene Personenzahl aus dem Lager abgebucht. Versehen? *Rückgängig*.
4. **Inventur:** Im Lager auf ein Lebensmittel tippen → *Inventur* → gezählten Bestand eingeben.

### Einkaufsliste in Apples „Erinnerungen“ übernehmen

In der Einkaufsliste oben auf das Listen-Symbol tippen. Übernommen werden nur die offenen Positionen.
- **Kopieren & einfügen:** *Liste kopieren* → in Erinnerungen die (gemeinsame) Liste öffnen → *Neue Erinnerung* → *Einfügen*. Jede Zeile wird eine eigene Erinnerung.
- **Kurzbefehl (ein Tipp):** einmalig einen Kurzbefehl anlegen (Anleitung direkt im Dialog: *Text aufteilen* bei neuen Zeilen → *Mit jedem wiederholen* → *Neue Erinnerung hinzufügen* in eure Liste). Danach überträgt *Mit Kurzbefehl übertragen* alles direkt.
- **Als Text teilen:** z. B. per Nachrichten.

---

## 1. Lokal starten

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
npm run dev
```

Die App läuft unter <http://localhost:5173>. Der Dev-Server lauscht auch im WLAN (`--host`), siehe Abschnitt 3.

Weitere Befehle:

| Befehl | Zweck |
|---|---|
| `npm run build` | Typecheck + Produktions-Build nach `dist/` |
| `npm run preview` | Build lokal ausliefern (Port 4173), inkl. Service Worker |
| `npm run lint` | ESLint (keine Warnungen erlaubt) |
| `npm run typecheck` | TypeScript strict |
| `npm test` | Unit-Tests (Vitest) |
| `npm run test:e2e` | E2E-Tests (Playwright, WebKit iPhone/iPad + Chromium für PWA-Kriterien) |
| `npm run icons` | App-Icons aus `public/logo.svg` neu erzeugen |

Vor dem ersten E2E-Lauf einmalig die Browser installieren:

```bash
npx playwright install webkit chromium
```

> Offline-Funktion und Update-Hinweis gibt es nur im Build (`npm run build && npm run preview`), nicht im Dev-Server.

## 2. Im iOS-Simulator testen

Voraussetzung: Xcode mit iOS-Simulator.

```bash
npm run build
npm run preview
```

Dann den Simulator öffnen (Xcode → *Open Developer Tool → Simulator*), Safari starten und <http://localhost:4173> aufrufen. Der Simulator erreicht `localhost` des Macs direkt.

Alternativ per Terminal:

```bash
xcrun simctl openurl booted http://localhost:4173
```

Zum Testen der Home-Bildschirm-App im Simulator: Teilen-Symbol → *Zum Home-Bildschirm*.

## 3. Auf echten Geräten im WLAN testen

1. Mac und iPhone/iPad im selben WLAN.
2. `npm run build && npm run preview` (oder `npm run dev`).
3. In der Terminal-Ausgabe steht die Netzwerk-Adresse, z. B. `http://192.168.178.23:4173`. Diese Adresse in Safari auf dem Gerät öffnen.

Einschränkung: Über eine reine `http://`-IP-Adresse registriert iOS keinen Service Worker (dafür braucht es HTTPS). Oberfläche und Funktionen lassen sich so testen, **Offline-Betrieb und die Installation als App aber nur über GitHub Pages** (HTTPS, Abschnitt 4).

## 4. Veröffentlichen auf GitHub Pages

Die App ist eine rein statische Seite. Der Workflow [.github/workflows/deploy.yml](.github/workflows/deploy.yml) baut, testet und veröffentlicht sie bei jedem Push auf `main`.

Einmalig einrichten:

1. Neues Repository auf GitHub anlegen (z. B. `bm-kantinen-app`) und den Code hochladen:
   ```bash
   git remote add origin https://github.com/<benutzer>/bm-kantinen-app.git
   git push -u origin main
   ```
2. Auf GitHub: *Settings → Pages → Build and deployment → Source: **GitHub Actions***.
3. Unter *Actions* läuft der Workflow „Deploy“ (Lint, Typecheck, Unit-Tests, Build, E2E-Tests, Veröffentlichung).
4. Danach ist die App erreichbar unter `https://<benutzer>.github.io/bm-kantinen-app/`.

Der Basis-Pfad wird automatisch aus dem Repository-Namen gesetzt (`BASE_PATH=/<repo>/`). Für einen Build mit eigenem Pfad lokal:

```bash
BASE_PATH=/bm-kantinen-app/ npm run build
```

## 5. Auf dem Home-Bildschirm installieren

1. Die GitHub-Pages-Adresse in **Safari** öffnen (andere Browser können unter iOS 15 keine Web-Apps installieren).
2. Teilen-Symbol (Quadrat mit Pfeil) → **Zum Home-Bildschirm** → *Hinzufügen*.
3. Die App startet nun im Vollbild mit eigenem Symbol und funktioniert **komplett offline**.

Die App zeigt beim ersten Besuch in Safari selbst einen kurzen Hinweis dazu. Beim ersten Start fragt sie den Browser nach dauerhaftem Speicher (`navigator.storage.persist`), damit iOS die Daten nicht automatisch löscht.

## 6. Updates

- Nach einem neuen Deployment erkennt die App die neue Version beim nächsten Öffnen mit Internetverbindung und zeigt **„Neue Version verfügbar“** mit dem Knopf **„Jetzt neu laden“**. Erst mit dem Tippen darauf wird aktualisiert, damit keine laufende Eingabe verloren geht.
- Die Daten bleiben bei Updates erhalten. Änderungen am Datenmodell werden per versionierter Datenbank-Migration (Dexie) übernommen.
- Die installierte Version steht unter *Einstellungen → Über die App*.

## 7. Sicherung (Backup)

Da alle Daten nur auf dem Gerät liegen, regelmäßig sichern:

- **Exportieren:** *Einstellungen → Sicherung erstellen*. Es entsteht eine Datei `kochapp-sicherung-JJJJ-MM-TT.json` mit allen Rezepten (inkl. Fotos und Favoriten), Lebensmitteln, Wochenplänen, Einkaufsliste, Lagerbuchungen und Kochprotokoll. Über das Teilen-Menü in *Dateien*, iCloud Drive, per AirDrop oder Mail ablegen.
- **Erinnerung:** Ist die letzte Sicherung älter als 14 Tage, erinnert die App daran.
- **Importieren:** *Einstellungen → Sicherung importieren*, Datei auswählen, Vorschau prüfen, dann
  - **Ersetzen:** alle Daten auf dem Gerät werden durch die Sicherung ersetzt (z. B. neues Gerät)
  - **Zusammenführen:** Datensätze der Sicherung werden ergänzt bzw. aktualisiert, vorhandene bleiben erhalten (z. B. Rezepte vom iPad aufs iPhone übertragen)

> Wichtig: Wird die Home-Bildschirm-App gelöscht, löscht iOS auch ihre Daten. Vorher sichern!

---

## Projektstruktur

```
src/
  domain/      reine Logik ohne UI/DB: Einheiten, Skalierung, Einkaufsliste, Lager, Statistik, Datumsfunktionen
  data/        Dexie-Datenbank (versioniertes Schema), Repository-Interfaces + Implementierung, Backup, Demo-Daten
  features/    Module (Rezepte, Wochenplan, Einkauf, Lager, Einstellungen), registriert in features/registry.ts
  pdf/         PDF-Erzeugung (jsPDF)
  ui/          gemeinsame Komponenten, Styles, Hooks, Teilen
  pwa/         Update-Hinweis, Installationshinweis, persistenter Speicher
tests/unit/    Vitest
e2e/           Playwright (Hauptablauf, Lager & Favoriten, iPad-Layout, Offline, PWA-Kriterien)
```

## Lizenz der Abhängigkeiten

Alle Laufzeit-Abhängigkeiten stehen unter MIT- bzw. Apache-2.0-Lizenz (Preact, Dexie, jsPDF, jspdf-autotable, Workbox). Es werden keine externen CDNs oder Schriften geladen.
