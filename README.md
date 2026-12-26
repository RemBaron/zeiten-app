# Zeiten

Kleine Offline-App (PWA) zum Erfassen von Projektzeiten auf Android. Ohne Server und ohne Anmeldung: Projektliste (CSV) laden,
Zeiten erfassen, als CSV-Datei über „Teilen“ weitergeben. Alle Einträge bleiben auf dem Gerät, bis man sie sendet.

- Tests: `node --test tests/`
- Bei jeder Änderung `STAND` in `sw.js` und `VERSION` in `app.js` erhöhen, sonst behalten installierte Geräte die alte Fassung.
- GitHub Pages: Branch `main`, Ordner `/`
