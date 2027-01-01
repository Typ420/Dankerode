# Dankerode App – Quellcode (Neustart, Build 10)

Echter, lesbarer Quellcode statt Patchen einer kompilierten App.
Karte als Hauptansicht im Snap-Map-Stil, kein Forum-Gefühl.

## Dateien

- `index.html` – Aufbau der App (Karte, Chips, Suche, Sheets, Auth-Dialog, Bottom-Navigation)
- `styles.css` – dunkles Snap-Map-Design
- `app.js` – Kartenlogik, Pins, Heat-Glow, Ghost-Modus, Suche, Freunde/Kamera-Sheet, Auth
- `config.js` – Backend-Konfiguration (eigenes Supabase-Projekt)

## Was echt ist, was Demo ist

**Echt (läuft schon):**
- Dunkle Landkreis-Harz-Karte (Leaflet + Carto Dark Matter, OSM-Fallback)
- Titel „Landkreis Harz“, Memorys / Meistbesucht / Fußspuren
- Avatar-Figuren-Pins mit Story-Ring und Namensschild, Heat-Glow, Funken
- Ghost-Modus (lokal gespeichert), Suche über Orte und Pins
- Freunde-Sheet, Kamera-Sheet mit Foto-Vorschau, Bottom-Sheet
- „Entdeckt“-Pille, Avatar-Reihe, dunkle Bottom-Navigation, eigener Standort
- Anmelde-/Registrierungs-Dialog mit echter Fehlermeldung `[Fehler: …]`

**Demo (bis das Backend verbunden ist):**
- Beispiel-Pins mit generischen Namen („Beispiel: …“), gelbes Demo-Badge
- Chat ist leer, Kamera lädt nichts hoch

## Backend verbinden (0 €, ohne Lovable)

1. Kostenloses Supabase-Projekt erstellen (Anmeldung mit GitHub).
2. Migration aus `../supabase/migrations/` im SQL-Editor ausführen.
3. In `config.js` eintragen:
   - `supabaseUrl`: Project URL
   - `supabasePublishableKey`: Publishable/Anon Key (öffentlicher App-Key,
     **niemals** den Service-Role-Key eintragen)
4. App neu bauen. Registrierung/Anmeldung laufen dann über Supabase Auth,
   Events und Beiträge mit Koordinaten erscheinen als Pins auf der Karte.

## Android-APK

Die Web-App wird über das Android-Projekt in `../app/` als WebView-APK
verpackt (Paket `de.heimatnetz.mvp`, Label „Dankerode App“).
Assets liegen in `app/src/main/assets/` und sind eine Kopie dieser Dateien.
