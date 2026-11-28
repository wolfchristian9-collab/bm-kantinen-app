# Roadmap

## Lagerverwaltung (Modul `inventory`)

### Bereits vorbereitet

- **Lebensmittel-Stammdaten** (`lebensmittel`): Rezepte verweisen per ID, nicht per Freitext. Das ist der Schlüssel für Bestände.
- **Tabelle `lagerbewegungen`** (Schema-Version 2) als Buchungsjournal:

  | Feld | Bedeutung |
  |---|---|
  | `id` | UUID |
  | `lebensmittelId` | Verweis auf Stammdaten |
  | `typ` | `einkauf` · `verbrauch` · `korrektur` · `verdorben` |
  | `menge`, `einheit` | vorzeichenbehaftet: Einkauf +, Verbrauch/Verdorben −, Korrektur ± |
  | `datum` | Buchungszeitpunkt |
  | `mhd` | optional, Mindesthaltbarkeitsdatum (bei Einkauf) |
  | `bezugWochenplanEintragId` | optional, für automatische Verbrauchsbuchungen |

- **`LagerRepository`** (ohne UI): `listBewegungen`, `buchen`, `loeschen`, `bestand`.
- **Domain:** `berechneBestand(bewegungen)` (Bestand = Summe der Bewegungen je Lebensmittel und Einheiten-Dimension) und `bedarfAbzueglichBestand(bedarf, bestand)` für die Einkaufsliste. Beides ist getestet. Aktuell ruft die Einkaufsliste die Funktion ohne Bestand auf (Bestand = 0).

### Prinzip: Journal statt Zählerstand

Der Bestand wird nie direkt überschrieben, sondern immer aus den Bewegungen berechnet. Vorteile:
- nachvollziehbar (wer, wann, warum)
- Korrekturen ohne Datenverlust
- konfliktarm beim späteren Geräte-Sync, weil Bewegungen nur angehängt werden

Mengen werden wie in der Einkaufsliste in die Basiseinheit der Dimension umgerechnet (kg → g, l → ml). Nicht umrechenbare Einheiten (Stück, Bund …) haben eigene Bestände.

### Geplante Schritte

1. **Modul anlegen:** `src/features/inventory/index.tsx` mit Tab „Lager“ (`order: 40`) und in `src/features/registry.ts` eintragen. Bestehende Module bleiben unverändert.
2. **Bestandsübersicht:** Liste nach Kategorie mit aktuellem Bestand, Filter „knapp“ (Mindestbestand als optionales Feld an `lebensmittel` in einer neuen Schema-Version), MHD-Warnungen.
3. **Einkauf buchen:**
   - aus der Einkaufsliste: abgehakte Positionen per Knopf „Als Einkauf buchen“ übernehmen (Menge vorbelegt, änderbar, optional MHD)
   - manuell: Lebensmittel, Menge, Einheit, MHD
4. **Automatischer Verbrauch durch den Wochenplan:**
   - Für jeden Eintrag, dessen Datum erreicht ist, werden die skalierten Zutaten als `verbrauch` gebucht (`bezugWochenplanEintragId` gesetzt).
   - Idempotent: Für einen Eintrag existieren Verbrauchsbuchungen nur einmal. Ändern sich Personenzahl oder Rezept, werden die Buchungen dieses Eintrags storniert und neu geschrieben.
   - Optional: „Verbrauch bestätigen“ statt vollautomatisch, damit die Küche Abweichungen eintragen kann.
5. **Manuelle Korrektur und Verdorben:** Inventur (Ist-Bestand eingeben → Differenz als `korrektur` buchen), Ausschuss als `verdorben` mit Grund.
6. **Einkaufsliste mit Lager:** `bedarfAbzueglichBestand(bedarf, await repos().lager.bestand())` in `ladeEinkaufsliste` aktivieren, plus Schalter „Lagerbestand berücksichtigen“.
7. **PDF:** Inventurliste (Soll-Bestand, Feld für Ist-Bestand) und MHD-Liste.

## Optionaler Geräte-Sync (iPad ↔ iPhone)

Heute: Übertragung per Sicherungsdatei (Export → AirDrop/Dateien → Import „Zusammenführen“).

Später möglich, ohne die UI umzubauen:
- **Architektur:** Die UI nutzt nur die Repository-Interfaces. Eine `SyncRepositories`-Implementierung schreibt lokal in Dexie und überträgt Änderungen im Hintergrund. Der `ChangeNotifier` meldet eingehende Änderungen an die UI, die dann automatisch neu lädt.
- **Datenmodell:** Alle Datensätze haben bereits UUIDs. Für Sync kommen `geaendertAm` (für Rezepte schon vorhanden) und ein `geloescht`-Flag (Tombstone) für alle Tabellen hinzu, als neue Schema-Version mit Migration.
- **Konflikte:** Rezepte und Stammdaten nach „neueste Änderung gewinnt“. Wochenpläne pro Eintrag (Einträge haben IDs). Lagerbewegungen werden nur angehängt, daher konfliktfrei.
- **Transport (kostenlos/selbst gehostet):** z. B. Dexie Cloud (kostenloser Tarif), CouchDB/PouchDB auf einem eigenen Rechner im WLAN oder ein selbst gehosteter Sync-Server. Ohne Server auch denkbar: Teilen einer Delta-Datei.
- **Datenschutz:** Ohne Sync bleiben die Daten ausschließlich auf dem Gerät. Ein Sync wäre opt-in.

## Weitere Ideen

- Allergene/Zusatzstoffe pro Lebensmittel und Kennzeichnung im Speiseplan-PDF
- Kosten pro Portion (Preis je Basiseinheit an `lebensmittel`)
- Nährwerte
- Rezepte als PDF-Sammlung (Kochbuch)
