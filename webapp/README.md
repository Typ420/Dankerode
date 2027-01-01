# Dankerode WebApp

Eigenständige Android-App, die direkt diese WebApp in einer WebView lädt:

https://heimatnetz-regional.astralwesennummer3.chatgpt.site/#/profil

- Paket: `de.dankerode.webapp`
- App-Name: „Dankerode WebApp“
- Version: 1.1 (versionCode 2), minSdk 24, targetSdk/compileSdk 34
- JavaScript und DOM-Storage sind aktiv, normaler mobiler Chrome-User-Agent
- Zurück-Taste schließt erst die Karte, dann navigiert sie in der WebView zurück
- Externe Links (z. B. `mailto:`, `tel:`) werden an andere Apps übergeben
- Bei Ladefehlern erscheint ein deutscher Hinweistext mit „Neu laden“-Button

## Karten-Design (Build 2)

Wie Snap Map / Google Maps, ohne Forum-Gefühl: Nach dem Laden injiziert die
App ein lokales Karten-Skript aus den Assets (`app/src/main/assets/map.js`
und `map.css`, Leaflet per CDN, OpenStreetMap-Tiles mit Attribution):

- Schwebender Button „🗺️ Karte“ unten rechts öffnet die Vollbild-Karte
- Such-Pille „📍 Dankerode entdecken“, Filter-Chips Alles / 🎉 Events /
  📌 Beiträge / 👤 Freunde
- Runde Tropfen-Pins, Bottom-Sheet beim Antippen eines Pins
- „Mein Standort“-Button mit Geolocation (Berechtigungen INTERNET,
  ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION)
- Kartenmittelpunkt Dankerode (51.5914, 11.1383), Zoom 14
- Solange keine echten Standort-Daten angebunden sind, zeigen klar als
  „Beispiel“ markierte Pins das Design
- Die Injektion läuft bei jedem Seitenladen und jeder SPA-Navigation,
  fügt sich aber nie doppelt ein

## Bauen

Mit Gradle/Android Studio: Das Modul liegt unter `app/` (`app/build.gradle`),
Quellcode unter `app/src/main/java/de/dankerode/webapp/MainActivity.java`.
Zum Bauen wird ein Root-Projekt mit Android-Gradle-Plugin gebraucht
(z. B. wie im Hauptprojekt dieses Repos), dann `gradle assembleDebug`.

Die ausgelieferte Debug-APK wurde mit der manuellen Pipeline gebaut
(aapt2, javac, d8, zipalign, apksigner).
