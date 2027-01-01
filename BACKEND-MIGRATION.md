# Backend-Migration: erweiterte Funktionen der Dankerode App

Stand: 1. Januar 2027. Diese Anleitung gehört zur SQL-Datei
`supabase/migrations/20270101000000_erweiterte_funktionen.sql`.

## Ehrliche Einordnung zuerst

Die Migration wurde aus dem **kompilierten App-Code** abgeleitet, nicht aus dem
Original-Quellcode und nicht aus dem echten Datenbankschema. Sie ist deshalb ein
gut begründeter Vorschlag, aber kein Beweis, dass das Backend genau so aussieht.

Vor dem Ausführen unbedingt prüfen:

- Existieren die Tabellen schon, und haben ihre Spalten dieselben Typen?
  Besonders: IDs als `uuid`, Zeitstempel als `timestamptz`, `visibility`,
  `status` und `role` als `text`.
- Gibt es Altwerte, die den neuen Check-Constraints widersprechen?
  Erwartet werden `events.visibility` in (`region`, `friends`),
  `friendships.status` in (`pending`, `accepted`), `reports.status` in
  (`open`, `resolved`) und `user_roles.role` in (`moderator`, `admin`).
  Abweichende Altwerte lassen den Lauf an dieser Stelle fehlschlagen.
- Gibt es doppelte Werte in den neuen Unique-Indizes, zum Beispiel doppelte
  `operation_id` pro Nutzer oder doppelte Freundschaftspaare? Dann muss vorher
  aufgeräumt werden.
- Heißt der Primärschlüssel von `push_subscriptions` wirklich `endpoint` und
  der von `friend_locations` `user_id`? Die App macht dort Upserts ohne
  Konfliktziel, deshalb müssen diese Spalten der Primärschlüssel sein.
- Gibt es schon Policies mit anderen Namen? Diese Migration ersetzt nur
  gleichnamige Policies. Alte, zu großzügige Policies würden weiter gelten und
  müssten von Hand entfernt werden.
- Gibt es schon einen Bucket `heimat-media` mit anderen Regeln? Die Migration
  setzt ihn auf privat, maximal 5 MB, nur `image/jpeg`.
- Existiert schon ein Trigger auf `auth.users` für Profile? Die Migration
  ersetzt den Trigger `on_auth_user_created`. Ein anders benannter Alt-Trigger
  könnte doppelt laufen.

Es stehen keine Zugangsdaten in der Migration oder in dieser Anleitung.

## Was die App laut Code braucht

Tabellen: `profiles`, `posts`, `likes`, `comments`, `events`,
`event_attendees`, `event_reminders`, `friendships`, `blocks`, `reports`,
`user_roles`, `messages`, `chat_groups`, `group_members`, `group_messages`,
`group_reads`, `friend_locations`, `push_subscriptions`.

RPC-Funktionen: `accept_friendship(request_id)`,
`create_chat_group(group_title, member_ids)`, `leave_chat_group(gid)`,
`set_moderator(target_id, enable)` und
`nearby_events(lat, lng, radius_km)`.

Storage-Bucket: `heimat-media`, privat. Die App lädt Bilder als JPEG unter
`<nutzer-uuid>/<zufalls-uuid>.jpg` hoch und zeigt sie über signierte URLs an.
Betroffen sind `posts.image_key`, `events.image_key`, `messages.image_key`,
`group_messages.image_key` und `profiles.avatar_key`.

Erweiterte Funktionen und ihre Bausteine:

- Medien-Upload: Bucket plus `image_key`/`avatar_key` und `operation_id`
  für idempotente Upserts bei Beiträgen, Events und Nachrichten.
- Gruppenchat: `chat_groups`, `group_members`, `group_messages`,
  `group_reads` plus die RPCs zum Erstellen und Verlassen.
- Lesebestätigung: `messages.read_at` und `group_reads`.
- Event-Sichtbarkeit: `events.visibility` mit `region` oder `friends`,
  dazu `latitude`/`longitude`, `event_reminders` und `nearby_events`.
- Freundschaften und Standorte: `friendships` mit `pending`/`accepted`,
  `friend_locations` mit grob gerundetem `lat`/`lng` und `locality`.
- Blockieren und Melden: `blocks` und `reports` mit `post_id`, `event_id`,
  `reported_user_id`, `reason` und `status`.
- Datenschutz und Profil: `profiles` mit `display_name`, `hometown`, `bio`,
  `avatar_key`, dazu `push_subscriptions` für Benachrichtigungen.
- Admin und Moderation: `user_roles` mit `moderator`/`admin`,
  `posts.hidden`, `events.hidden` und die RPC `set_moderator`.

Nicht Teil dieser Migration: Die Kontolöschung in der App ruft
`/api/account/delete` auf. Das ist ein Server-Endpunkt der Web-Version und
kann nicht per SQL nachgerüstet werden. Push-Versand selbst braucht außerdem
einen Server mit VAPID-Schlüsseln; die Migration legt nur die Abo-Tabelle an.

## Was die Migration tut

- Legt alle oben genannten Tabellen an, falls sie fehlen, und ergänzt
  fehlende Spalten bei vorhandenen Tabellen.
- Legt Indizes an, darunter die Unique-Ziele für die Upserts der App.
- Aktiviert Row Level Security auf allen Tabellen und ersetzt die Policies:
  nur angemeldete Nutzer, eigene Daten schreiben, öffentliche Inhalte lesen,
  private Inhalte nur für Beteiligte beziehungsweise Gruppenmitglieder.
  Blockierte Nutzer sehen die Inhalte der blockierenden Seite nicht mehr.
- Legt Hilfsfunktionen für Freundschaften, Blockierungen, Gruppen und Rollen
  sowie alle fünf RPCs an.
- Legt einen Trigger an, der bei Registrierung automatisch ein Profil erzeugt,
  und trägt fehlende Profile für bestehende Nutzer nach.
- Legt den privaten Bucket `heimat-media` mit Policies an: Lesen für
  angemeldete Nutzer über signierte URLs, Schreiben und Löschen nur im
  eigenen Ordner.
- Nimmt die Tabellen in die Realtime-Publikation auf, die die App abonniert.

Die Migration ist idempotent angelegt und kann mehrfach laufen. Sie löscht
keine Daten. Trotzdem gilt: erst Backup beziehungsweise Testprojekt, dann
Produktivsystem.

Bekannte Grenze: Beim Lesen von Bildern darf jeder angemeldete Nutzer per
signierter URL auf den Bucket zugreifen, weil Bilder von Beiträgen, Events,
Chats und Profilen angezeigt werden müssen. Die Dateinamen sind zufällige
UUIDs und praktisch nicht erratbar. Eine strengere Prüfung pro Inhalt wäre
später möglich, ist aber nicht aus dem Code ableitbar.

## Ausführen in Lovable beziehungsweise Supabase

1. In Lovable das HeimatNetz-Projekt öffnen und dort die Cloud- beziehungsweise
   Backend-Einstellungen aufrufen. Alternativ direkt im Supabase-Dashboard das
   zugehörige Projekt öffnen.
2. Vorher ein Backup machen oder die Migration zuerst in einem Testprojekt
   ausführen.
3. Im Supabase-Dashboard links **SQL Editor** öffnen und eine neue Abfrage
   anlegen.
4. Den kompletten Inhalt von
   `supabase/migrations/20270101000000_erweiterte_funktionen.sql` einfügen.
5. **Run** ausführen. Bei einem Fehler die Meldung notieren und nicht blind
   wiederholen: Meist sind es Altwerte, doppelte Einträge oder abweichende
   Spaltentypen aus der Prüfliste oben.
6. Danach unter **Table Editor** stichprobenartig prüfen, ob Tabellen und
   Spalten da sind, und unter **Storage**, ob der Bucket `heimat-media`
   existiert und privat ist.
7. Die Migration ein zweites Mal ausführen, um die Idempotenz zu bestätigen.
   Sie muss ohne Fehler durchlaufen.

Wichtig: Den SQL Editor nur mit dem eigenen Projekt verwenden. Keine
Service-Role-Schlüssel in die App, ins Repo oder in Chats kopieren.

## Auth-Einstellungen prüfen

Im Supabase-Dashboard unter **Authentication** beziehungsweise in den
Cloud-Einstellungen von Lovable:

- **Site URL**: Die alte Lovable-Vorschau ist tot („Projekt nicht gefunden“).
  Als Site URL muss die echte, veröffentlichte Adresse der Web-Version stehen,
  zum Beispiel die neue veröffentlichte Domain, nicht die Vorschau-Adresse.
  Solange dort die tote Adresse steht, landen Bestätigungs- und
  Passwort-Links auf einer Fehlerseite, auch wenn die Bestätigung selbst
  schon durch ist.
- **Redirect URLs**: Zusätzlich eintragen, was die App und Web-Version
  brauchen, unter anderem `https://localhost/**` für die Android-App sowie
  die veröffentlichte Web-Adresse mit `/**`, zum Beispiel
  `https://deine-domain.example/**`. Platzhalter durch die echte Domain
  ersetzen.
- **E-Mail-Bestätigung**: Entscheiden, ob neue Nutzer ihre E-Mail bestätigen
  müssen. Wenn ja, muss der Mailversand funktionieren. Wenn nein, die
  Bestätigung in den Auth-Einstellungen bewusst abschalten, statt Nutzer in
  eine Sackgasse laufen zu lassen.
- **SMTP und Rate-Limits**: Eigenen SMTP-Server hinterlegen, sobald echte
  Nutzer dazukommen. Die eingebauten Test-Mails sind stark limitiert und
  landen gern im Spam. Rate-Limits für Registrierung, Bestätigungsmails und
  Passwort-Reset prüfen und nicht durch wiederholte Testversuche ausreizen.
- **Passwortregeln**: Die App empfiehlt mindestens 12 Zeichen mit Groß- und
  Kleinbuchstaben, Zahl und Sonderzeichen. Die Regeln im Backend sollten dazu
  passen, damit die Fehlermeldung nicht überrascht.
- **Google- und Lovable-Anmeldung**: Erst aktivieren, wenn Site URL und
  Redirect URLs stimmen. Sonst führen die Buttons in der App ins Leere.

## Test-Checkliste für die erweiterten Funktionen

Mit zwei Testkonten A und B in der Dankerode App prüfen:

- [ ] Registrierung mit starkem Passwort, Bestätigungsmail kommt an, Link
      funktioniert, Anmeldung klappt danach.
- [ ] Profil ändern: Name, Heimatort, Bio und Profilbild speichern, Bild wird
      angezeigt, altes Bild lässt sich ersetzen.
- [ ] Beitrag mit Bild veröffentlichen, Bild erscheint im Feed, Beitrag
      löschen entfernt auch das Bild.
- [ ] Like und Kommentar auf einen Beitrag, beides wieder entfernen.
- [ ] Event mit Bild und Sichtbarkeit `Region` erstellen, zweites Konto sieht
      es. Event mit Sichtbarkeit `Nur Freunde` ist für Fremde unsichtbar und
      für Freunde sichtbar.
- [ ] Event-Teilnahme zu- und absagen, Erinnerung „1h vorher“ setzen und
      wieder entfernen.
- [ ] Karte: Events im Umkreis werden gefunden, wenn Koordinaten gesetzt sind.
- [ ] Freundschaftsanfrage senden, annehmen und ablehnen; beendete
      Freundschaft entfernt den Chat-Zugang.
- [ ] Freundesstandort teilen: Freund sieht den groben Ortsbereich, Fremder
      nicht. Freigabe beenden entfernt die Markierung.
- [ ] Privater Chat mit Bild, Lesebestätigung wechselt von „Gesendet“ zu
      „Gelesen“.
- [ ] Gruppenchat erstellen, Nachricht mit Bild senden, Gelesen-Zähler steigt,
      Gruppe verlassen funktioniert.
- [ ] Nutzer blockieren: Beiträge und Chats verschwinden gegenseitig.
      Blockierung wieder aufheben, falls die App das anbietet.
- [ ] Beitrag, Event und Mitglied melden; Moderator sieht die Meldung, kann
      Inhalte ausblenden und die Meldung als bearbeitet markieren.
- [ ] Admin vergibt und entzieht Moderationsrechte; normaler Nutzer kann das
      nicht.
- [ ] Push-Abo im Profil aktivieren und deaktivieren, falls VAPID auf dem
      Server konfiguriert ist. Ohne Serverkonfiguration ist ein Fehler hier
      erwartbar und kein Migrationsfehler.
- [ ] Realtime: Zweites Gerät oder zweites Konto ändert etwas, die Ansicht
      aktualisiert sich ohne Neustart der App.
- [ ] Abgemeldet: Keine privaten Daten sichtbar, Anmeldung wird verlangt.

## Offene Annahmen

- Das echte Schema könnte Spalten anders benennen oder zusätzliche
  Pflichtspalten haben. Dann schlagen Inserts trotz Migration fehl und die
  Fehlermeldung in der App zeigt die fehlende Spalte.
- Die Rollen- und Sichtbarkeitswerte stammen aus der App. Falls das Backend
  andere Werte nutzt, müssen Constraints und Policies angepasst werden.
- Ob es einen ersten Admin gibt, entscheidet diese Migration nicht. Der erste
  Admin muss von Hand im SQL Editor gesetzt werden, zum Beispiel durch einen
  Eintrag in `user_roles` mit der eigenen Nutzer-ID und der Rolle `admin`.
  Nutzer-IDs stehen im Supabase-Dashboard unter Authentication.
- Ob Lovable die Migration beim nächsten Veröffentlichen überschreibt oder
  eigene Migrationen mitbringt, muss im Projekt geprüft werden. Diese Datei
  gehört ins Repo, damit sie nachvollziehbar bleibt.
