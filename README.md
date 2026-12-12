# Kronland

Prototyp eines webbasierten Handyspiels (Pixel Art, mobile-first, als App installierbar).

## Die Idee

Ein **offenes mittelalterliches Aufbauspiel**. Kein festes Ziel, kein Zeitlimit: Du entscheidest selbst, was aus deinem Reich wird.

- 🌍 **Große, zufällige Welt.** Jede Welt ist eine eigene Insel aus 160 × 160 Feldern, mit Wäldern, Seen, Küsten, Gebirgszügen und Erzadern. Du ziehst frei über die Karte und zoomst hinein und heraus.
- 🔨 **Freies Bauen.** Häuser, Betriebe, Straßen, Mauern, Gärten, Blumenbeete, Teiche, Brunnen und Statuen setzt du, wohin du willst. Du kannst sogar Wald pflanzen.
- ⚙️ **Wirtschaft mit Standort.** Wo du baust, zählt: Holzfäller brauchen Wald, Fischer Wasser, Steinbrüche Felsen, Minen Erzadern. Rohstoffe laufen durch Produktionsketten:
  - Getreide → Mühle → Mehl → Bäckerei → Brot
  - Holz → Sägewerk → Bretter
  - Erz + Kohle → Eisenhütte → Eisen → Schmiede → Werkzeug
  - Getreide → Brauerei → Bier → Taverne
  - Schäferei → Wolle → Weberei → Stoff (Kleidung)
  - Holz → Köhlerei → Kohle → Ziegelei → Ziegel
  - Jägerhütte (Fleisch), Imkerei (Honig), Weingut auf Hügeln (Wein)
- 👥 **Bewohner.** Sie essen Fisch, Brot, Fleisch und Honig und arbeiten in deinen Betrieben. Je mehr verschiedene Speisen, desto zufriedener; Kleidung (Stoff) und Wein sind Luxus. Sind sie zufrieden (Essen, Abwechslung, Luxus, Schönheit, Kirche, Taverne, Markt, Badehaus, Schule), zahlen sie mehr Steuern und ziehen in größere Häuser: Hütte → Bürgerhaus → Patrizierhaus.
- 🍂 **Jahreszeiten.** Ein Jahr hat Frühling, Sommer, Herbst und Winter (je 6 Tage). Die Welt verändert sich mit: Blüten im Frühling, buntes Laub im Herbst, Schnee und zugefrorene Seen im Winter. Die Jahreszeiten wirken auch auf die Wirtschaft: Im Herbst ist Erntezeit (+50 %), im Winter ruhen die Felder, Fischer fangen nur die Hälfte und deine Bewohner heizen mit Holz. Wer keine Vorräte anlegt, friert.
- 🚶 **Lebendige Dörfer.** Bewohner laufen zur Arbeit, tragen Waren zur Burg und gehen spazieren. Sie suchen sich Wege um Wasser, Berge und Gebäude herum und sind auf Straßen schneller. Auch in den Nachbarreichen sind Leute unterwegs.
- 🚩 **Land und Nebel.** Wachtürme und Bergfriede vergrößern dein Land. Späher decken den Nebel auf.
- 👑 **Andere Reiche.** Drei bis vier computergesteuerte Reiche wachsen auf derselben Insel und beanspruchen Land. Mit einem Marktplatz handelst du mit ihnen, machst Geschenke und erfüllst ihre Bitten. Je besser die Beziehung, desto besser die Preise.

## Spielen

- Online: GitHub Pages aktivieren (Settings → Pages → Branch `main`, Ordner `/`), dann die URL auf dem Handy öffnen.
- Lokal: `python3 -m http.server` im Ordner starten und `http://localhost:8000` aufrufen.
- Als App: Im Handy-Browser „Zum Startbildschirm hinzufügen“. Das Spiel läuft dann im Vollbild und offline.

Steuerung: Mit einem Finger ziehen, um dich umzusehen. Mit zwei Fingern (oder dem Mausrad) zoomen. Auf Gebäude tippen für Infos, in den Nebel tippen für Späher.

Der Spielstand wird automatisch im Browser gespeichert. Über ☰ erschaffst du eine neue Welt.

## Technik

Reines HTML, CSS und JavaScript, ohne Build-Schritt und ohne Abhängigkeiten. Welt und Grafiken werden komplett im Code erzeugt (Rauschen für das Gelände, Pixel Art direkt im Canvas). Die Karte wird in Stücken vorgezeichnet und zwischengespeichert, damit das Scrollen auch auf dem Handy flüssig bleibt.

| Datei | Inhalt |
| --- | --- |
| `index.html` | Aufbau der Oberfläche |
| `style.css` | Mobile-first Styling |
| `game.js` | Welterzeugung, Wirtschaftssimulation, Jahreszeiten, Dorfbewohner mit Wegfindung, Nachbarreiche, Kamera und Steuerung |
| `art.js` | Pixel Art auf 32er Kacheln: Gelände mit weichen Übergängen, Bäume, Berge, Gebäude, Straßen, Mauern, Figuren |
| `manifest.webmanifest`, `sw.js`, `icons/` | PWA: installierbar und offline spielbar |
