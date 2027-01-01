# Dankerode WebApp

Eigenständige Android-App, die direkt diese WebApp in einer WebView lädt:

https://heimatnetz-regional.astralwesennummer3.chatgpt.site

- Paket: `de.dankerode.webapp`
- App-Name: „Dankerode WebApp“
- Version: 1.0 (versionCode 1), minSdk 24, targetSdk/compileSdk 34
- JavaScript und DOM-Storage sind aktiv, normaler mobiler Chrome-User-Agent
- Zurück-Taste navigiert in der WebView zurück
- Externe Links (z. B. `mailto:`, `tel:`) werden an andere Apps übergeben
- Bei Ladefehlern erscheint ein deutscher Hinweistext mit „Neu laden“-Button
- Es sind keine lokalen Web-Assets nötig, die Seite kommt aus dem Netz

## Bauen

Mit Gradle/Android Studio: Das Modul liegt unter `app/` (`app/build.gradle`),
Quellcode unter `app/src/main/java/de/dankerode/webapp/MainActivity.java`.
Zum Bauen wird ein Root-Projekt mit Android-Gradle-Plugin gebraucht
(z. B. wie im Hauptprojekt dieses Repos), dann `gradle assembleDebug`.

Die ausgelieferte Debug-APK wurde mit der manuellen Pipeline gebaut
(aapt2, javac, d8, zipalign, apksigner).
