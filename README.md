# Kronland

Prototyp eines Handyspiels in Pixel Art, gebaut mit der **Godot Engine 4** (läuft auf PC, Android, iOS und im Browser).

## Die Idee

Ein **offenes mittelalterliches Aufbauspiel**. Kein festes Ziel, kein Zeitlimit: Du entscheidest selbst, was aus deinem Reich wird.

- **Große, zufällige Welt.** Jede Welt ist eine eigene Insel aus 160 × 160 Feldern, mit Wäldern, Seen, Küsten, Gebirgszügen und Erzadern. Du ziehst frei über die Karte und zoomst hinein und heraus.
- **Freies Bauen.** Häuser, Betriebe, Straßen, Mauern, Gärten, Brunnen und Statuen setzt du, wohin du willst. Du kannst sogar Wald pflanzen.
- **Wirtschaft mit Standort.** Wo du baust, zählt: Holzfäller brauchen Wald, Fischer Wasser, Steinbrüche Felsen, Minen Erzadern. Rohstoffe laufen durch Produktionsketten:
  - Getreide → Mühle → Mehl → Bäckerei → Brot
  - Holz → Sägewerk → Bretter
  - Erz + Kohle → Eisenhütte → Eisen → Schmiede → Werkzeug
- **Bewohner.** Sie essen Fisch und Brot und arbeiten in deinen Betrieben. Sind sie zufrieden (Essen, Abwechslung, Schönheit, Kirche, Taverne, Markt), zahlen sie mehr Steuern und ziehen in größere Häuser: Hütte → Bürgerhaus → Patrizierhaus.
- **Jahreszeiten.** Ein Jahr hat Frühling, Sommer, Herbst und Winter (je 6 Tage). Die Welt verändert sich mit: Blüten im Frühling, buntes Laub im Herbst, Schnee und zugefrorene Seen im Winter. Die Jahreszeiten wirken auch auf die Wirtschaft: Im Herbst ist Erntezeit (+50 %), im Winter ruhen die Felder, Fischer fangen nur die Hälfte und deine Bewohner heizen mit Holz. Wer keine Vorräte anlegt, friert.
- **Lebendige Dörfer.** Bewohner laufen zur Arbeit, tragen Waren zur Burg und gehen spazieren. Sie suchen sich Wege um Wasser, Berge und Gebäude herum und sind auf Straßen schneller. Auch in den Nachbarreichen sind Leute unterwegs.
- **Land und Nebel.** Wachtürme und Bergfriede vergrößern dein Land. Späher decken den Nebel auf.
- **Andere Reiche.** Drei bis vier computergesteuerte Reiche wachsen auf derselben Insel und beanspruchen Land. Mit einem Marktplatz handelst du mit ihnen, machst Geschenke und erfüllst ihre Bitten. Je besser die Beziehung, desto besser die Preise.

## Spielen (Godot)

1. **Godot 4.3 oder neuer** öffnen (Standard-Version, kein .NET nötig).
2. Im Projektmanager auf **Importieren** klicken und die Datei `project.godot` in diesem Ordner wählen.
3. Mit **F5** (oder dem Play-Knopf oben rechts) starten.

Steuerung: Mit der Maus (oder einem Finger) ziehen, um dich umzusehen. Mit dem Mausrad, Touchpad oder zwei Fingern zoomen. Auf Gebäude tippen für Infos, in den Nebel tippen für Späher.

Der Spielstand wird automatisch gespeichert (`user://kronland.save`). Über **Menü** erschaffst du eine neue Welt.

### Als App exportieren

In Godot unter **Projekt → Exportieren** eine Vorlage hinzufügen (beim ersten Mal fragt Godot, ob es die Export-Vorlagen herunterladen soll):

- **Windows / Linux / macOS**: direkt exportieren.
- **Android**: Android SDK und Java in den Editor-Einstellungen eintragen, dann als APK exportieren. Das Projekt ist schon auf Hochformat und Touch eingestellt.
- **Web**: als HTML5 exportieren und die Dateien auf einen Webserver legen.

## Technik

GDScript, ohne Plugins und ohne Bilddateien: Welt und Grafiken werden komplett im Code erzeugt (Rauschen für das Gelände, Pixel Art direkt in Bilder gezeichnet). Die Karte wird in Stücken von 8 × 8 Feldern in Hintergrund-Threads vorgezeichnet und zwischengespeichert, damit das Scrollen auch auf dem Handy flüssig bleibt.

| Datei | Inhalt |
| --- | --- |
| `project.godot`, `main.tscn` | Projekt und Startszene (Hochformat 450 × 800, skaliert mit) |
| `scripts/main.gd` | Startet Welt und Oberfläche, lädt den Spielstand |
| `scripts/game.gd` | Autoload `Game`: Welterzeugung, Wirtschaftssimulation, Jahreszeiten, Nachbarreiche, Handel, Speichern |
| `scripts/data.gd` | Feste Werte: Waren, Gebäude, Häuser, Jahreszeiten, Reiche |
| `scripts/world.gd` | Kamera, Kartenstücke, Grenzen, Nebel, Gebäude, Dorfbewohner mit Wegfindung, Rauch, Wetter, Eingabe |
| `scripts/terrain.gd` | Gelände-Grafik: weiche Übergänge, Küstenschaum, Bäume, Hügel, Berge |
| `scripts/art.gd` | Pixel Art auf 32er Kacheln: Gebäude, Straßen, Mauern, Symbole |
| `scripts/pix.gd` | Kleine Zeichenhilfe für Pixel Art auf Bildern |
| `scripts/ui.gd` | Oberfläche: Kopfzeile, Werkzeugleiste, Baumenü, Lager, Reiche, Karte, Meldungen |
| `web/` | Die frühere Browser-Version (HTML/JS), wird von Godot ignoriert |
