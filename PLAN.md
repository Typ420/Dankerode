# Dankerode App – klarer Plan (Neustart, 01.01.2027)

Ziel: Nachbarschafts-App für Dankerode / Landkreis Harz.
Design wie Snap Map / Google Maps, kein Forum-Gefühl.
0 € Kosten, ohne Lovable, einfach für Benutzer.

## Was bisher schiefging
- Zu viele Builds hintereinander, ohne dass der Stand auf dem Handy geprüft wurde.
- Änderungen wurden in eine kompilierte App hineingepatcht statt im echten Quellcode gebaut.
- Backend hing an Lovable, Vorschau und Bestätigungs-Links waren kaputt.

## Plan in Schritten, jeder Schritt wird geprüft

### Schritt 1: Ist-Stand prüfen
- Screenshot der aktuellen App auf dem Handy ansehen.
- Entscheiden, was davon bleibt und was wegkommt.

### Schritt 2: Eigenes Backend, kostenlos
- Eigenes Supabase-Projekt im Free-Tarif erstellen (Anmeldung mit GitHub).
- Migration aus `supabase/migrations/` im SQL-Editor ausführen.
- Auth einstellen: Site-URL und Redirect-URLs korrekt, E-Mail-Bestätigung testen.
- Project URL und Publishable Key in die App eintragen.

### Schritt 3: Echter Quellcode statt Patchen
- React-App als Quellcode in diesem Repo, Karte als Hauptansicht.
- Dunkle Landkreis-Harz-Karte, Avatar-Pins, Memorys/Meistbesucht/Fußspuren,
  Ghost-Modus, Freunde, Chat, Events.
- Kein Forum-Feed als Startseite.

### Schritt 4: Bauen über GitHub
- Workflow `.github/workflows/build-apk.yml` einmal manuell anlegen.
- APK per GitHub Actions bauen, als Artifact herunterladen.
- Zusätzlich Web-Version, die man im Browser öffnen kann.

### Schritt 5: Testen mit echten Benutzern
- Registrierung, Bestätigungsmail, Anmeldung, Karte, Standort, Event erstellen.
- Fehler sammeln, dann erst der nächste Build.

## Regeln
- Ein Build nach dem anderen, jeder wird auf dem Handy geprüft.
- Keine neuen Funktionen, solange der vorherige Schritt nicht läuft.
- Ehrlich sagen, was nicht getestet ist.
