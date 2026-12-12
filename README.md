# Titanenreich

Prototyp eines webbasierten Handyspiels (Pixel Art, mobile-first, als App installierbar).

## Die Idee

Dein Imperium steht nicht auf festem Boden: **Es wächst auf dem Rücken eines riesigen, wandernden Titanen.**

- 🧭 **Du steuerst den Titanen.** Jeden Tag wählst du zwischen zwei Wegen (links/rechts). Die Landschaft entscheidet, was deine Gebäude ernten: Holz im Wald, Stein im Gebirge, Gold in Ruinen, Fisch am See.
- 🍖 **Der Titan lebt.** Er wird hungrig (Futtertröge) und hat Launen (Schreine, Seen). Ist er schlecht gelaunt, schüttelt er sich und Gebäude stürzen ein.
- ⚖ **Gleichgewicht zählt.** Jedes Gebäude hat ein Gewicht. Baust du zu schwer auf eine Seite, gerät der Titan in Schieflage.
- 🏜️ **Risiko auf dem Weg.** In der Wüste gibt es keine Ernte und Räuber greifen an, außer du hast Wachtürme.
- 🌟 **Ziel:** den Sternenturm bauen, so schnell wie möglich.

## Spielen

- Online: GitHub Pages aktivieren (Settings → Pages → Branch `main`, Ordner `/`), dann die URL auf dem Handy öffnen.
- Lokal: `index.html` im Browser öffnen, oder `python3 -m http.server` im Ordner starten und `http://localhost:8000` aufrufen.
- Als App: Im Handy-Browser „Zum Startbildschirm hinzufügen“. Das Spiel läuft dann im Vollbild und offline.

Der Spielstand wird automatisch im Browser gespeichert. Über ☰ startest du ein neues Spiel.

## Technik

Reines HTML, CSS und JavaScript, ohne Build-Schritt und ohne Abhängigkeiten. Alle Grafiken werden als Pixel Art direkt im Canvas gezeichnet.

| Datei | Inhalt |
| --- | --- |
| `index.html` | Aufbau der Oberfläche |
| `style.css` | Mobile-first Styling |
| `game.js` | Spiellogik und Pixel-Art-Rendering |
| `manifest.webmanifest`, `sw.js`, `icons/` | PWA: installierbar und offline spielbar |
