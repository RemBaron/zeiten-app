# Zeiten

Kleine Offline-App (PWA) zum Erfassen von Projektzeiten und Abwesenheiten auf Android. Ein persönlicher Link verbindet sie mit einer
Annahmestelle (Google Apps Script); von dort kommt die Projektliste, dorthin gehen die Einträge. Keine Anmeldung nötig. Alle
Einträge bleiben auf dem Gerät, bis man sie sendet. Am Monatsende lässt sich der Monat
abschließen und der Monatsplan aus dem Büro ansehen und unterschreiben.

- Tests: `node --test tests/`
- Bei jeder Änderung `STAND` in `sw.js` und `VERSION` in `app.js` erhöhen, sonst behalten installierte Geräte die alte Fassung.
- GitHub Pages: Branch `main`, Ordner `/`
