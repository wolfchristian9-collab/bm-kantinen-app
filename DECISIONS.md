# Entscheidungen (DECISIONS.md)

Hier sind alle Architektur- und Technikentscheidungen mit Begründung festgehalten.

## 1. UI-Bibliothek: Preact (statt Svelte)

- **Klein:** ca. 4 KB Laufzeit. Das Offline-Paket bleibt klein (gesamter Precache ≈ 670 KB, davon ≈ 430 KB jsPDF, das erst beim ersten PDF geladen wird).
- **TypeScript strict ohne Zusatzwerkzeuge:** JSX/TSX wird direkt von `tsc` geprüft. Svelte bräuchte `svelte-check` und eine eigene Template-Sprache.
- **Kompatibel mit iOS 15:** Preact nutzt keine neueren Laufzeit-APIs. Svelte 5 setzt Proxies und neuere Syntax voraus, das ist bei Safari 15 eher riskant.
- **Bekanntes Komponentenmodell (Hooks):** Leicht zu warten und zu erweitern.
- Kein globaler State-Store: Daten kommen über Repositories plus einen kleinen Änderungs-Bus (`useQuery` lädt bei Änderungen neu). Ein Sync-Backend kann dieselben Ereignisse auslösen.

## 2. Mindestversion iOS/iPadOS 15 – Build-Target und APIs

`vite.config.ts`: `build.target = ['es2020', 'safari15', 'ios15']`, `cssTarget = ['safari15', 'ios15']`.
Der Build wurde auf Syntax geprüft, die Safari 15 nicht kennt (z. B. `static {}`-Blöcke): keine gefunden.

| API / Feature | Mindestversion Safari/iOS | Verwendung | Fallback |
|---|---|---|---|
| IndexedDB (über Dexie 4) | 10 (stabil ab 14) | Alle Daten | – (Pflicht) |
| Service Worker + Cache Storage | 11.3 | Offline, Precache | – (Pflicht) |
| Web-App-Manifest / `apple-mobile-web-app-capable` | 11.3 | Home-Bildschirm, Vollbild | Meta-Tags für ältere iOS |
| `env(safe-area-inset-*)`, `viewport-fit=cover` | 11 | Notch, Dynamic Island, Home-Indicator | – |
| `navigator.share` mit Dateien (`files`) | **15.0** | PDF und Backup teilen (In Dateien sichern, AirDrop, Drucken) | Download per `<a download>` bzw. neuer Tab |
| `navigator.canShare` | 14 | Prüfung vor dem Teilen | Download |
| `navigator.storage.persist()` | 15.2 | Dauerhaften Speicher anfordern | wird übersprungen, wenn nicht vorhanden |
| `navigator.storage.estimate()` | 15.2 | Speicheranzeige | ausgeblendet |
| Screen Wake Lock API | **16.4** | Kochmodus: Bildschirm bleibt an | stiller Verzicht |
| `crypto.randomUUID()` | 15.4 | UUIDs | `crypto.getRandomValues` (Safari 7+) in `src/domain/ids.ts` |
| `Array.prototype.at`, `Object.hasOwn` | 15.4 | (in Abhängigkeiten) | Polyfill in `src/polyfills.ts` |
| `<dialog>` | 15.4 | **nicht verwendet** | eigene Overlays (`Sheet`, `confirmDialog`) |
| CSS `:has()`, `dvh`, `overscroll-behavior` | 15.4/16 | nicht vorausgesetzt | `overscroll-behavior` nur als Ergänzung; Layout mit `position: fixed` |
| CSS `aspect-ratio` | 15.0 | Thumbnails | – |
| CSS `gap` bei Flexbox, `inset` | 14.1 | Layout | – |
| `Blob.arrayBuffer()`, `Blob.text()`, `File.text()` | 14.0 | Fotos, Import | `FileReader` (Fotos) |
| `canvas.toBlob` | 11 | Fotos verkleinern | `toDataURL` |
| EXIF-Drehung beim Dekodieren von `<img>` | 13.4 | Fotos richtig gedreht | – |
| `Intl.NumberFormat('de-DE')`, `Intl.Collator('de')` | 10 | Zahlen, Sortierung | – |
| `matchMedia(...).addEventListener` | 14 | Layoutabfragen | `addListener` |
| `font: -apple-system-body` (Dynamic Type) | 7 | Systemschriftgröße | `font-size: max(17px, 1em)` |

Getestet: Playwright mit WebKit (iPhone- und iPad-Profil) und manuell im iOS-Simulator (Xcode, iOS 27.2: iPhone 17 und iPad Air 11"). Ältere Simulator-Laufzeiten (iOS 15–17) sind auf diesem Mac nicht installiert. Die Kompatibilität zu iOS 15 ist deshalb über das Build-Target, die Tabelle oben und Fallbacks abgesichert, nicht durch einen Lauf auf einem iOS-15-Gerät. Eine iOS-15-Laufzeit lässt sich in Xcode unter *Settings → Components* nachinstallieren.

## 3. Fotos als ArrayBuffer statt Blob in IndexedDB

WebKit hatte in mehreren iOS-Versionen Fehler mit Blobs in IndexedDB (z. B. „WebKitBlobResource error 1“ nach Neustart der App). Darum speichert `fotos` intern `ArrayBuffer` plus MIME-Typ. Das Repository (`FotoRepository`) gibt nach außen echte `Blob`s zurück. Für die UI gilt also weiter „Foto = Blob + Thumbnail-Blob“, nur die Speicherung ist robuster.

Verkleinerung: `<img>` + `<canvas>`, Original max. 1600 px (JPEG 0,8), Thumbnail 400 px im Format 4:3 (JPEG 0,75). `createImageBitmap` wird nicht verwendet, weil es erst ab Safari 15 vollständig ist und EXIF uneinheitlich behandelt.

## 4. PDF: jsPDF + jspdf-autotable, eingebaute Schrift

- jsPDF (MIT) und jspdf-autotable (MIT) erzeugen die PDFs komplett im Browser.
- **Umlaute:** Die eingebaute Helvetica nutzt WinAnsi (CP1252). Darin sind ä ö ü Ä Ö Ü ß € „ “ – · enthalten, und der Text lässt sich aus dem PDF extrahieren (geprüft mit pdf.js im E2E-Test). Eine eingebettete TTF-Schrift (> 700 KB) ist daher nicht nötig. Zeichen außerhalb von CP1252 (Emoji, Pfeile …) ersetzt `pdfText()` vorher durch sichere Ersatzzeichen, damit kein Zeichensalat entsteht.
- Die optionalen jsPDF-Abhängigkeiten `html2canvas`, `canvg` und `dompurify` (für `doc.html()`/SVG) werden auf einen Stub umgeleitet. Das spart ca. 380 KB im Offline-Paket.
- Das PDF-Modul wird per `import()` erst bei Bedarf geladen, der Service Worker hält es trotzdem offline vor.
- Ausgabe: `navigator.share({ files })`. Hat Safari die Nutzergeste nach der Berechnung schon verworfen (`NotAllowedError`), erscheint ein Sheet „PDF ist fertig → Teilen / Öffnen“, das beim nächsten Tippen sofort teilt.

## 5. Datenhaltung: Dexie mit versioniertem Schema

- `src/data/db.ts`: Version 1 (Stammdaten, Rezepte, Fotos, Wochenpläne, Einstellungen, Einkaufsstatus), Version 2 (`lagerbewegungen` und eine Migration: `tags` sicherstellen, Namen trimmen). Neue Versionen werden nur **angehängt**.
- Repositories hinter Interfaces (`src/data/repositories/interfaces.ts`). Die UI importiert nur `repos()` und kennt nur die Interfaces.
- `ChangeNotifier`: Schreibvorgänge melden Themen (`'rezepte'`, …). Ein späterer Sync kann dieselben Ereignisse auslösen.
- Lebensmittel-Stammdaten: Rezepte verweisen per `lebensmittelId`. Unbekannte Namen im Rezept-Editor werden beim Speichern automatisch als Lebensmittel angelegt (Kategorie „Sonstiges“, Basiseinheit aus der Einheit). Mit „neu anlegen“ in der Autovervollständigung lassen sich Kategorie und Einheit sofort festlegen.

## 6. Einheiten

- Dimensionen: Masse (g, kg → Basis g), Volumen (ml, l → Basis ml). Alle anderen Einheiten (Stück, EL, TL, Prise, Bund, Dose, Packung, Scheibe, Zehe) sind jeweils eine eigene Dimension und werden **nie** mit anderen addiert. Die Einkaufsliste führt z. B. „Salz 50 g“ und „Salz 10 TL“ als zwei Positionen.
- EL/TL werden bewusst nicht in ml umgerechnet: Bei Trockenware (Salz, Gewürze) wäre das als Einkaufsmenge falsch.
- Anzeige: ab 1000 g → kg, ab 1000 ml → l. Rundung je Größenordnung (`roundSmart`). Stück ab 10 wird aufgerundet (lieber eine Zwiebel mehr).

## 7. Backup-Format

JSON mit Base64-Bildern (`bm-kantine-sicherung-JJJJ-MM-TT.json`): `{ app, format, schemaVersion, exportiertAm, daten: {...} }`. Kein ZIP, weil es keine kompakte ZIP-Erzeugung ohne zusätzliche Bibliothek gibt (`CompressionStream` erst ab Safari 16.4). Fotos sind bereits JPEG-komprimiert, ZIP würde kaum etwas sparen.

Import mit Vorschau (Anzahl Rezepte/Fotos/Wochen, Datum) und Wahl:
- **Ersetzen:** alles löschen, Sicherung einspielen (Installationshinweis-Status und Datum der letzten Sicherung bleiben lokal).
- **Zusammenführen:** gleiche Rezept-ID → neuere `geaendertAm` gewinnt. Gleichnamige Lebensmittel werden auf die lokale ID abgebildet. Wochen mit gleichem Startdatum werden vereinigt (Einträge nach ID), ebenso der Einkaufsstatus. Lokale Einstellungen bleiben erhalten.

## 8. Routing und Navigation

- Hash-Routing (`#/rezepte/…`): Funktioniert auf GitHub Pages und offline ohne Server-Rewrites.
- Schutz vor Datenverlust: `useNavigationGuard` fragt per `confirm()` bei Hash-Wechseln (Tabs, Zurück) und setzt `beforeunload`. `confirm()` wird gewählt, weil Hash-Wechsel synchron abgefangen werden müssen.
- Feature-Module (`src/features/*/index.tsx`) melden Tabs und Routen in `src/features/registry.ts` an. Ein neues Modul „inventory“ ist ein zusätzlicher Eintrag, bestehende Module bleiben unverändert.

## 9. Layout und Bedienung

- Tab-Leiste unten. Ab 1024 px Breite im Querformat (iPad quer, Vollbild) eine Seitenleiste. In Split View/Slide Over (schmal) automatisch wieder die Tab-Leiste.
- Wochenplan: ab 900 px Breite ein Raster „Tage × Slots“ über die volle Breite, schmaler stehen die Tage untereinander.
- Kein Gummiband-Effekt der ganzen Seite: `body` ist `position: fixed`, gescrollt wird nur im Inhaltsbereich. Doppeltipp-Zoom ist per `touch-action: manipulation` aus, Pinch-Zoom bleibt für die Barrierefreiheit erlaubt.
- Eingabefelder mit `font-size: max(16px, 1rem)` (kein Auto-Zoom). Mengen mit `inputmode="decimal"`, Personen mit `inputmode="numeric"`.
- Dynamic Type: `font: -apple-system-body` übernimmt die iOS-Schriftgröße, mindestens aber 17 px.
- Statusleiste `black-translucent`: Der Inhalt läuft unter die Statusleiste, die Kopfzeilen polstern mit `safe-area-inset-top`.

## 10. PWA

- `vite-plugin-pwa` (generateSW, Workbox). Precache aller Assets, `navigateFallback: index.html`.
- `registerType: 'prompt'`: Bei einer neuen Version erscheint unten „Neue Version verfügbar – Jetzt neu laden“. Die App sucht stündlich und beim Zurückkehren in den Vordergrund nach Updates.
- Icons werden aus `public/logo.svg` mit `@vite-pwa/assets-generator` erzeugt (`npm run icons`): 64/192/512, maskable 512, apple-touch-icon 180, favicon.
- Startbildschirm: `background_color`/`theme_color` im Manifest plus Inline-Hintergrundfarbe in `index.html` (weiß). Auf gerätespezifische `apple-touch-startup-image`-Dateien wird verzichtet: Für alle iPhone- und iPad-Größen wären es mehrere MB im Offline-Paket.
- Installierbarkeit wird im E2E-Test über Chromium (`Page.getInstallabilityErrors`) geprüft. Lighthouse hat seine PWA-Kategorie entfernt, der Test prüft dieselben Kriterien: Manifest mit Name, Icons 192/512, `display: standalone`, Service Worker mit Fetch-Handler.

## 11. Tests

- Vitest (Node + `fake-indexeddb`): Einheiten, Skalierung, Datum/KW, Einkaufslisten-Aggregation inkl. Lagerabzug, Wochenplan-Operationen, DB-Migration v1→v2, Repositories, Backup-Roundtrip (ersetzen und zusammenführen, inkl. Fotos).
- Playwright gegen den Produktions-Build:
  - WebKit iPhone 15 und iPad Pro 11: Hauptablauf, Kochmodus (Tippen und Wischen), Warnung bei ungespeicherten Änderungen, Offline-Test.
  - Chromium: Installierbarkeit.
  - PDFs werden mit pdf.js ausgelesen (Umlaute, skalierte Mengen, eingebettetes Foto).
  - `navigator.share` wird im Test durch eine Attrappe ersetzt, die die geteilte Datei mitschneidet. Der Offline-Test prüft zusätzlich den Download-Fallback ohne Web Share API.

## 12. Abhängigkeiten und Lizenzen

Laufzeit: `preact` (MIT), `dexie` (Apache-2.0), `jspdf` (MIT), `jspdf-autotable` (MIT), `workbox-*` (MIT, über vite-plugin-pwa).
Entwicklung: `vite` (MIT), `typescript` (Apache-2.0), `vitest` (MIT), `@playwright/test` (Apache-2.0), `pdfjs-dist` (Apache-2.0), `fake-indexeddb` (Apache-2.0), `sharp` (Apache-2.0), `eslint` (MIT), `typescript-eslint` (MIT), `vite-plugin-pwa` (MIT), `@vite-pwa/assets-generator` (MIT).
TypeScript ist auf 6.0.x gesetzt, weil `typescript-eslint` TypeScript 7 noch nicht unterstützt.

## Farbschema (Änderung auf Wunsch)

- Hintergrund durchgehend weiß, kein automatischer Dunkelmodus mehr (`color-scheme: light`).
- Hausfarbe CMYK 80/40/0/0, umgerechnet nach RGB **#3399FF**. Verwendet für Kopfzeilen (weiße Schrift), Akzente, Tab-Symbole, App-Icon, Manifest-`theme_color` und die Akzentfarbe der PDFs.

## Lagerverwaltung, Kochprotokoll und Favoriten (Schema-Version 3)

- **Journal statt Zählerstand:** Der Bestand wird immer aus `lagerbewegungen` berechnet (Zugang +, Verbrauch/Entnahme −, Inventur ±). Das bleibt nachvollziehbar und konfliktarm für einen späteren Sync.
- **Gekocht ist eine bewusste Aktion** (Wochenplan-Eintrag oder Rezept-Detail), keine Automatik nach Datum: Küchen weichen oft vom Plan ab. Jede Buchung erzeugt einen Eintrag im neuen `kochprotokoll` plus Verbrauchsbuchungen mit `bezugKochId`, daher vollständig rückgängig machbar. Ein Wochenplan-Eintrag kann nur einmal gekocht werden.
- **Verbrauch nie unter 0:** Abgebucht wird höchstens der vorhandene Bestand. Lebensmittel, die gar nicht im Lager geführt werden, bleiben unberührt; so entstehen keine negativen Phantom-Bestände, wenn das Lager nur teilweise gepflegt wird.
- **Einkaufsliste mit Lager** (Schalter, Standard an):
  1. bereits gekochte Einträge zählen nicht mehr zum Bedarf (ihr Verbrauch ist schon gebucht),
  2. noch offene Einträge früherer Wochen ab heute reservieren ihren Anteil am Bestand,
  3. der Rest wird vom Bedarf der gewählten Woche abgezogen; vollständig gedeckte Positionen erscheinen unter „Aus dem Lager gedeckt“.
- **Einlagern aus der Einkaufsliste:** abgehakte Positionen werden mit editierbaren Mengen als Zugang gebucht und anschließend automatisch als gedeckt angezeigt.
- **Statistik:** „gekocht“ zählt nur Einträge im Kochprotokoll. Für die Vorschläge „lange nicht gekocht“ gilt als „zuletzt verwendet“ der letzte Kochtermin **oder** ein vergangener Wochenplan-Termin, damit die Vorschläge auch ohne konsequentes Buchen sinnvoll sind. Bereits für die Zukunft geplante Rezepte werden nicht vorgeschlagen; bei Gleichstand stehen Favoriten vorn.
- **Migration v2 → v3:** neue Tabelle `kochprotokoll`, Index `bezugKochId` an `lagerbewegungen`, Rezepte erhalten `favorit: false`. Sicherungen enthalten Kochprotokoll und Lagerbewegungen; ältere Sicherungen ohne diese Felder lassen sich weiter importieren.

## Fehlerbehebung: iPad quer, Inhalt rechts abgeschnitten

Ursache: Der Inhaltsbereich neben der Seitenleiste ist ein Flex-Element ohne `min-width: 0`. Bei großer iOS-Systemschrift (Dynamic Type) wurde er so breit wie sein breitester Inhalt (Filterleiste) und ragte rechts aus dem Bildschirm. Behoben mit `min-width: 0` an `.app-main`; ein E2E-Test prüft iPad quer mit normaler und großer Schrift.

## Korrekturen nach Praxistest (iPhone, iOS 27)

- **Einlagern auf dem iPhone:** Die Zifferntastatur hat keine „Fertig“-Taste und verdeckte die Bestätigen-Schaltfläche am unteren Rand. Sheets richten sich jetzt am sichtbaren Bereich (`visualViewport`) aus und bleiben oberhalb der Tastatur; im Einlagern-Dialog gibt es die Schaltfläche zusätzlich direkt unter der Liste.
- **Eingelagerte Einkäufe:** Über die Einkaufsliste eingelagerte Positionen bleiben als „Eingekauft & eingelagert“ abgehakt in der Liste (Feld `eingelagert` im Einkaufsstatus), statt unter „vorrätig“ zu wandern. Unveränderte Mengen werden exakt (ungerundet) gebucht.
- **„0 Stück“ im Lager:** Rundungsreste (Gleitkomma bzw. Mengen, die gerundet 0 ergeben) gelten als leer, werden nicht angezeigt und nicht verrechnet; beim Kochen wird ein solcher Rest mit abgebucht.
- **Weißer Streifen oben:** iOS 26+ färbt den Bereich hinter der Statusleiste mit der Hintergrundfarbe des oben „klebenden“ Elements. Der gesamte Kopfbereich ist deshalb jetzt blau (Suchfeld-Zeile darunter weiß); im iOS-27-Simulator geprüft.
- **Verdeckte Sheet-Schaltflächen auf dem iPhone (z. B. „Entfernen“ im Wochenplan):** iOS beschneidet `position: fixed`-Elemente innerhalb eines scrollenden Bereichs auf dessen Grenzen; der Seitenbereich endet über der Tab-Leiste. Sheets werden deshalb per Portal direkt in `<body>` gerendert. Bestätigungsdialoge liegen eine Ebene darüber, Hinweis-Toasts wandern bei offenem Sheet nach oben.
- **Zutaten-Editor auf dem iPhone:** Unter 600 px Breite steht der Zutatenname in einer eigenen Zeile über die volle Breite, Menge und Einheit darunter.
- **Lager → Zugang:** „+ Neu“ legt ein Lebensmittel mit Kategorie und Basiseinheit an und wählt es direkt für die Buchung aus.
- **Sheets über der Tab-Leiste:** Solange die Tab-Leiste sichtbar ist, enden Sheets direkt über ihr (zusätzliche Absicherung zum Portal) – die Leiste kann deren Schaltflächen damit in keinem Fall verdecken.

## Export in Apples „Erinnerungen“

Eine Web-App kann nicht direkt in die Erinnerungen-App schreiben (keine Web-Schnittstelle, kein Backend gewünscht). Umsetzung daher ohne Server:
1. **Kopieren & Einfügen:** Die offenen Positionen werden zeilenweise in die Zwischenablage kopiert. Erinnerungen legt beim Einfügen mehrzeiligen Texts je Zeile eine eigene Erinnerung an – das funktioniert auch in einer geteilten Liste.
2. **Kurzbefehl:** `shortcuts://run-shortcut?name=…&input=text&text=…` startet einen einmalig vom Nutzer angelegten Kurzbefehl („Text aufteilen“ bei neuen Zeilen → „Mit jedem wiederholen“ → „Neue Erinnerung hinzufügen“ in die gewählte Liste). Der Name ist im Dialog einstellbar.
3. **Teilen als Text** über das System-Teilen-Menü.
