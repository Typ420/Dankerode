# Dankerode Backend auf eigenem Server (ohne Lovable)

Die Dankerode App spricht die Supabase-APIs: Auth, PostgREST (REST),
Realtime und Storage. Dieses Paket betreibt genau diese Dienste selbst,
auf Basis des offiziellen Supabase-Self-Hosting mit Docker Compose,
reduziert auf das Nötige für einen kleinen VPS.

Dienste: Postgres (`db`), GoTrue (`auth`), PostgREST (`rest`),
Realtime, Storage und Kong als API-Gateway. Optional per Profil:
Caddy für HTTPS (`https`) sowie Studio + Meta (`studio`).
Von außen erreichbar sind nur Caddy (80/443) bzw. Kong lokal auf
`127.0.0.1:8000`. Datenbank und Dienste bleiben im Docker-Netz.

## Voraussetzungen

- VPS mit mindestens 2 GB RAM, besser 4 GB, und ca. 20 GB freiem Platz.
  Mit Studio eher 4 GB einplanen.
- Linux mit Docker Engine und Docker Compose V2
  (`docker compose version` muss laufen).
- Eigene Domain oder Subdomain, z. B. `api.dankerode.example`,
  deren DNS-A-Record auf den VPS zeigt.
- Firewall: nur SSH, 80 und 443 von außen öffnen.
- Für Bestätigungs- und Passwort-Mails ein SMTP-Zugang
  (eigener Mailserver oder Anbieter wie mailbox.org, Postmark, Brevo).
  Ohne SMTP kommen keine Mails an.
- `python3` auf dem Server für `generate-keys.sh`.

## Installation Schritt für Schritt

1. Repo auf den Server klonen und in diesen Ordner wechseln:

   ```bash
   git clone https://github.com/Typ420/Dankerode.git
   cd Dankerode/server
   ```

2. Geheimnisse erzeugen. Das erstellt eine `.env` mit neuem
   Postgres-Passwort, JWT-Secret, passend signierten ANON_KEY und
   SERVICE_ROLE_KEY, SECRET_KEY_BASE und Dashboard-Passwort:

   ```bash
   ./generate-keys.sh
   ```

   Wer alles von Hand setzen will: `cp .env.example .env` und jeden
   Platzhalter ersetzen. Wichtig: ANON_KEY und SERVICE_ROLE_KEY sind
   JWTs, die mit dem JWT_SECRET signiert sein müssen (HS256,
   `role=anon` bzw. `role=service_role`), keine Zufallsstrings.
   Das Postgres-Passwort darf nur Buchstaben und Zahlen enthalten.

3. In `.env` anpassen: `DOMAIN`, `API_EXTERNAL_URL`, `SITE_URL`,
   `ADDITIONAL_REDIRECT_URLS` (dort steht schon `https://localhost/**`
   für die Android-App) und die `SMTP_*`-Werte.
   `SITE_URL` ist das Ziel nach Klick auf Mail-Links, also die
   Web-Version der App; ohne Web-Version vorläufig die API-Domain.

4. Datenbank zuerst starten und einrichten (Rollen-Passwörter,
   JWT-Secret in der DB, Realtime-Publikation):

   ```bash
   docker compose up -d db
   ./init-db.sh
   ```

5. Alle Dienste starten, mit HTTPS über Caddy:

   ```bash
   docker compose --profile https up -d
   docker compose ps
   docker compose logs -f auth storage
   ```

   Ohne Caddy-Profil ist Kong nur lokal unter `http://127.0.0.1:8000`
   erreichbar, z. B. hinter einem eigenen Reverse Proxy auf dem Host.
   Caddy holt das Let's-Encrypt-Zertifikat automatisch, sobald DNS
   stimmt und Port 80/443 offen sind.

6. Warten, bis `auth` und `storage` laufen (sie legen ihre Schemas
   `auth.users` und `storage.buckets` selbst an), dann die
   Dankerode-Migration einspielen:

   ```bash
   ./init-migration.sh
   docker compose restart rest
   ```

   Das Skript nutzt standardmäßig
   `../supabase/migrations/20270101000000_erweiterte_funktionen.sql`
   und bricht mit klarer Meldung ab, falls die Schemas noch fehlen.
   Von Hand geht es auch:

   ```bash
   docker compose exec -T db psql -U postgres -d postgres \
     < ../supabase/migrations/20270101000000_erweiterte_funktionen.sql
   ```

   Die Migration ist idempotent und kann mehrfach laufen. Sie legt
   alle Tabellen, Sicherheitsregeln (RLS), RPCs und den privaten
   Medien-Bucket `heimat-media` an. Details und Annahmen stehen in
   `../BACKEND-MIGRATION.md`.

7. Funktionstest:

   ```bash
   curl https://api.dankerode.example/auth/v1/health
   curl -H "apikey: ANON_KEY_AUS_DER_ENV" https://api.dankerode.example/rest/v1/
   ```

   Danach in der App registrieren und prüfen, ob die
   Bestätigungsmail ankommt.

## App auf das neue Backend umstellen

In der App müssen zwei Werte ersetzt werden:

- Supabase-URL: `https://api.dankerode.example` (also `API_EXTERNAL_URL`)
- Publishable/Anon Key: der `ANON_KEY` aus der `.env`

Der ANON_KEY ist öffentlich und darf in die App, die Daten schützen
die RLS-Policies. Der SERVICE_ROLE_KEY umgeht alle Regeln und darf
niemals in die App oder ins Repo. Nach dem Umstellen App neu bauen
und alte Konten beachten: Nutzer aus dem Lovable-Backend werden nicht
automatisch übernommen, sie müssen sich neu registrieren, sofern keine
Datenmigration aus dem alten Backend gemacht wird.

## Studio (optional)

```bash
docker compose --profile studio up -d
```

Studio läuft dann hinter Kong mit Basic Auth (`DASHBOARD_USERNAME` /
`DASHBOARD_PASSWORD`). Empfehlung: Studio nicht öffentlich betreiben.
Stattdessen per SSH-Tunnel auf den lokalen Kong-Port zugreifen:

```bash
ssh -L 8000:127.0.0.1:8000 nutzer@server
# danach http://localhost:8000 im Browser öffnen
```

## Backup und Wiederherstellung

```bash
./backup.sh
```

Erzeugt `backups/db-<zeit>.sql.gz` (pg_dump) und
`backups/storage-<zeit>.tar.gz` (Medien-Dateien) und löscht Backups
älter als 14 Tage (`RETENTION_DAYS` änderbar). Per Cron täglich
laufen lassen und die Dateien zusätzlich außerhalb des Servers sichern,
sonst ist das Backup bei Serververlust wertlos.

Wiederherstellung (Dienste gestoppt bzw. frische Installation,
`init-db.sh` schon gelaufen):

```bash
gunzip -c backups/db-<zeit>.sql.gz | \
  docker compose exec -T db psql -U postgres -d postgres
docker compose exec -T storage tar xzf - -C /var/lib/storage \
  < backups/storage-<zeit>.tar.gz
docker compose restart
```

Vorher unbedingt ein aktuelles Backup machen, der Dump überschreibt
die Datenbank.

## Updates

1. Backup machen (`./backup.sh`).
2. Neue Image-Versionen in `docker-compose.yml` eintragen.
   Nicht blind `latest` ziehen, sondern Versionen bewusst anheben
   und die Release-Notes der Supabase-Dienste lesen.
3. `docker compose pull && docker compose --profile https up -d`
4. Logs und App-Funktionen prüfen (Login, Beiträge, Chat, Upload).

## Ehrliche Grenzen

- Dieses Paket wurde als Vorbereitung erstellt und noch nicht auf
  einem echten VPS durchgetestet. Erster Lauf also auf einem
  Testserver oder mit Backup, nicht direkt produktiv für viele Nutzer.
- Selbst hosten heißt selbst warten: Updates, Backups, Monitoring,
  Plattenplatz und Sicherheit liegen bei dir. Es gibt keinen
  Lovable- oder Supabase-Support für diesen Server.
- Ohne SMTP keine Bestätigungs- und Passwort-Mails. Für erste Tests
  kann `MAILER_AUTOCONFIRM=true` die Bestätigung abschalten, im
  echten Betrieb sollte sie an sein.
- Google-/Lovable-Login aus der App funktioniert hier nicht von
  allein. OAuth-Anbieter müssten in GoTrue eigens eingerichtet werden.
- Die Kontolöschung der App (`/api/account/delete`) und der
  Push-Versand (VAPID) sind keine Supabase-Dienste und bleiben offen,
  siehe `../BACKEND-MIGRATION.md`.
- Bild-Transformation ist abgeschaltet (kein imgproxy), die App lädt
  JPEGs bis 5 MB direkt hoch und zeigt sie per signierter URL.
- `.env` enthält alle Geheimnisse. Niemals einchecken, teilen oder
  per Chat verschicken. Wer die `.env` hat, hat das Backend.
