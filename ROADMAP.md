# Roadmap

## Umgesetzt (Version 3)

- **Lagerverwaltung** (Tab „Lager“): Zugang, Entnahme/Verdorben, Inventur, Verlauf je Lebensmittel, MHD-Hinweis
- **Einkaufsliste mit Lager**: Bestand wird abgezogen (abschaltbar), gedeckte Positionen werden separat gezeigt, abgehakte Ware lässt sich direkt einlagern
- **„Gekocht“** (Wochenplan-Eintrag oder Rezept): bucht die skalierten Zutaten aus dem Lager ab, soweit vorhanden; rückgängig machbar
- **Favoriten, Kochstatistik** („3× gekocht · zuletzt vor 2 Wochen“) und **Vorschläge „lange nicht gekocht“**

## Lagerverwaltung – mögliche nächste Schritte

1. **Mindestbestand** je Lebensmittel (neue Schema-Version) mit Filter „knapp“ und automatischem Vorschlag für die Einkaufsliste.
2. **Automatischer Verbrauch**: optional alle Einträge vergangener Tage automatisch als gekocht buchen (heute bewusst manuell, damit Abweichungen erfasst werden können).
3. **PDF**: Inventurliste (Soll-Bestand, Feld für Ist-Bestand) und MHD-Liste.
4. **Einheiten-Umrechnung je Lebensmittel** (z. B. 1 Stück Zwiebel ≈ 80 g), damit Stück- und Gewichtsbestände verrechnet werden können.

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
