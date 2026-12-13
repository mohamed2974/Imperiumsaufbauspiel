class_name D
extends RefCounted
## Feste Spielwerte: Karte, Gelände, Waren, Gebäude, Jahreszeiten, Reiche.

const N := 160               # Kartengröße in Feldern
const T := 32                # Feldgröße in Pixeln
const CH := 8                # Kartenstück: 8 x 8 Felder
const CHPX := CH * T
const DAY_MS := 8000.0       # ein Tag dauert 8 Sekunden (bei normaler Geschwindigkeit)
const PLAYER_COLOR := Color("#ffd23f")
const SCOUT_COST := 20
const SAVE_PATH := "user://kronland.save"
const SAVE_VERSION := 1

const DEEP := 0
const SHALLOW := 1
const SAND := 2
const GRASS := 3
const FOREST := 4
const HILL := 5
const ORE := 6
const MOUNT := 7
const TER_NAME := ["Tiefes Meer", "Seichtes Wasser", "Strand", "Wiese", "Wald", "Hügel", "Erzader", "Gebirge"]

const GOODS := {
	"gold": {"n": "Gold", "p": 1},
	"holz": {"n": "Holz", "p": 2},
	"bretter": {"n": "Bretter", "p": 4},
	"stein": {"n": "Stein", "p": 3},
	"werkzeug": {"n": "Werkzeug", "p": 12},
	"fisch": {"n": "Fisch", "p": 3},
	"getreide": {"n": "Getreide", "p": 2},
	"mehl": {"n": "Mehl", "p": 3},
	"brot": {"n": "Brot", "p": 5},
	"erz": {"n": "Eisenerz", "p": 4},
	"kohle": {"n": "Kohle", "p": 3},
	"eisen": {"n": "Eisen", "p": 7},
}
const TRADE := ["holz", "bretter", "stein", "werkzeug", "fisch", "getreide", "mehl", "brot", "erz", "kohle", "eisen"]
const HUD_GOODS := ["gold", "holz", "bretter", "stein", "werkzeug", "fisch", "brot"]

const HOUSE := [
	{"n": "Hütte", "cap": 4, "tax": 0.3},
	{"n": "Bürgerhaus", "cap": 8, "tax": 0.5, "cost": {"bretter": 4, "stein": 4}, "need": 55},
	{"n": "Patrizierhaus", "cap": 12, "tax": 0.8, "cost": {"bretter": 4, "stein": 8, "werkzeug": 2, "gold": 25}, "need": 75},
]

const CATS := [
	["wohnen", "Wohnen"], ["roh", "Rohstoffe"], ["verarb", "Verarbeitung"],
	["vers", "Versorgung"], ["gebiet", "Land"], ["deko", "Gestalten"],
]

# w = Arbeiter, good = Rohstoff, in/out = Verarbeitung pro Tag
const B := {
	"burg": {"n": "Burg", "cost": {}, "w": 0, "terr": 9, "see": 15, "d": "Der Sitz deiner Herrschaft."},
	"haus": {"n": "Hütte", "cat": "wohnen", "cost": {"holz": 4}, "w": 0, "d": "Wohnraum für 4 Bewohner. Zufriedene Bewohner zahlen Steuern und ziehen später in größere Häuser. Im Winter heizen sie mit Holz."},
	"holzfaeller": {"n": "Holzfäller", "cat": "roh", "cost": {"holz": 3}, "w": 1, "good": "holz", "d": "Fällt Holz. Je mehr Wald im Umkreis, desto mehr (bis 3 am Tag)."},
	"steinbruch": {"n": "Steinbruch", "cat": "roh", "cost": {"holz": 4}, "w": 1, "good": "stein", "d": "Bricht Stein. Braucht Hügel oder Berge in der Nähe."},
	"fischer": {"n": "Fischerhütte", "cat": "roh", "cost": {"holz": 4}, "w": 1, "good": "fisch", "d": "Fängt Fisch. Braucht Wasser in der Nähe. Im Winter nur halber Fang (Eis)."},
	"farm": {"n": "Getreidefarm", "cat": "roh", "cost": {"holz": 5}, "w": 2, "good": "getreide", "d": "Nur auf Wiese, braucht freie Wiesen drumherum. Ernte: im Sommer mehr, im Herbst am meisten, im Winter nichts."},
	"mine": {"n": "Erzmine", "cat": "roh", "cost": {"bretter": 4, "stein": 2, "werkzeug": 1}, "w": 2, "good": "erz", "d": "Muss auf einer Erzader stehen (rostbraune Hügel). 2 Erz am Tag."},
	"saege": {"n": "Sägewerk", "cat": "verarb", "cost": {"holz": 6, "stein": 2}, "w": 1, "in": {"holz": 2}, "out": {"bretter": 2}},
	"koehler": {"n": "Köhlerei", "cat": "verarb", "cost": {"holz": 4}, "w": 1, "in": {"holz": 2}, "out": {"kohle": 2}},
	"muehle": {"n": "Mühle", "cat": "verarb", "cost": {"holz": 4, "bretter": 4, "stein": 2}, "w": 1, "in": {"getreide": 3}, "out": {"mehl": 3}},
	"baecker": {"n": "Bäckerei", "cat": "verarb", "cost": {"bretter": 3, "stein": 4}, "w": 1, "in": {"mehl": 2}, "out": {"brot": 4}},
	"schmelze": {"n": "Eisenhütte", "cat": "verarb", "cost": {"stein": 8, "bretter": 2}, "w": 2, "in": {"erz": 2, "kohle": 2}, "out": {"eisen": 2}},
	"schmiede": {"n": "Schmiede", "cat": "verarb", "cost": {"stein": 4, "bretter": 4}, "w": 1, "in": {"eisen": 1, "holz": 1}, "out": {"werkzeug": 1}},
	"markt": {"n": "Marktplatz", "cat": "vers", "cost": {"bretter": 6, "stein": 4}, "w": 1, "d": "Ermöglicht Handel mit anderen Reichen. Bewohner in der Nähe sind zufriedener."},
	"taverne": {"n": "Taverne", "cat": "vers", "cost": {"bretter": 6, "stein": 2}, "w": 1, "in": {"getreide": 1}, "out": {}, "d": "Braut Bier aus 1 Getreide am Tag. Macht Bewohner im Umkreis froh."},
	"kirche": {"n": "Kirche", "cat": "vers", "cost": {"stein": 12, "bretter": 6, "werkzeug": 2}, "w": 2, "d": "Großer Zufriedenheits-Bonus für Häuser im Umkreis."},
	"turm": {"n": "Wachturm", "cat": "gebiet", "cost": {"stein": 6, "bretter": 2}, "w": 0, "terr": 6, "see": 11, "d": "Erweitert dein Land und lässt dich weiter sehen."},
	"bergfried": {"n": "Bergfried", "cat": "gebiet", "cost": {"stein": 20, "bretter": 10, "werkzeug": 4, "gold": 40}, "w": 0, "terr": 10, "see": 16, "d": "Großer Turm: erweitert dein Land sehr weit."},
	"strasse": {"n": "Straße", "cat": "deko", "cost": {"stein": 1}, "w": 0, "quick": true, "beauty": 1, "d": "Pflasterstraße. Ein bisschen schöner, und Bewohner laufen darauf schneller."},
	"mauer": {"n": "Mauer", "cat": "deko", "cost": {"stein": 2}, "w": 0, "quick": true, "d": "Steinmauer, verbindet sich von selbst."},
	"garten": {"n": "Garten", "cat": "deko", "cost": {"holz": 2}, "w": 0, "quick": true, "beauty": 4, "d": "Blumen und Hecken. Häuser in der Nähe werden schöner."},
	"brunnen": {"n": "Brunnen", "cat": "deko", "cost": {"stein": 4}, "w": 0, "quick": true, "beauty": 6, "d": "Ein Treffpunkt. Häuser in der Nähe werden schöner."},
	"statue": {"n": "Statue", "cat": "deko", "cost": {"stein": 10, "gold": 20}, "w": 0, "beauty": 10, "d": "Ein Denkmal deiner Herrschaft. Viel Schönheit."},
	"wald": {"n": "Bäume pflanzen", "cat": "deko", "cost": {"holz": 1}, "w": 0, "quick": true, "action": true, "d": "Macht aus Wiese Wald. Gut für Holzfäller."},
	"abriss": {"n": "Abreißen", "cat": "deko", "cost": {}, "w": 0, "quick": true, "action": true, "d": "Tippe auf Gebäude, um sie abzureißen (Hälfte zurück)."},
}
const ORDER := ["holzfaeller", "steinbruch", "fischer", "farm", "mine", "saege", "koehler", "muehle", "baecker", "schmelze", "schmiede", "taverne", "markt", "kirche"]

const REALM_PRESETS := [
	{"name": "Königreich Eschenfels", "ruler": "König Aldric", "color": "#d0453a"},
	{"name": "Herzogtum Rabenmark", "ruler": "Herzogin Ysolde", "color": "#3f6fd8"},
	{"name": "Grafschaft Silberau", "ruler": "Graf Bertram", "color": "#a45ad8"},
	{"name": "Fürstentum Dornhall", "ruler": "Fürstin Mechthild", "color": "#e07a2a"},
]

# ---------- Jahreszeiten ----------
const SEASON_DAYS := 6 # Tage pro Jahreszeit, ein Jahr = 24 Tage
const SEASONS := [
	{"n": "Frühling", "i": "spring", "farm": 1.0, "fish": 1.0, "msg": "Der Frühling beginnt. Die Felder werden bestellt."},
	{"n": "Sommer", "i": "summer", "farm": 1.25, "fish": 1.0, "msg": "Der Sommer ist da. Das Getreide wächst prächtig."},
	{"n": "Herbst", "i": "autumn", "farm": 1.5, "fish": 1.0, "msg": "Herbst! Erntezeit: Die Farmen bringen jetzt am meisten ein."},
	{"n": "Winter", "i": "winter", "farm": 0.0, "fish": 0.5, "msg": "Der Winter beginnt. Felder ruhen, Seen frieren zu, Häuser brauchen Holz zum Heizen."},
]

static func season_of(day: int) -> int:
	return int((day - 1) / SEASON_DAYS) % 4

static func year_of(day: int) -> int:
	return int((day - 1) / (SEASON_DAYS * 4)) + 1

static func in_map(x: int, y: int) -> bool:
	return x >= 0 and y >= 0 and x < N and y < N

## Schneller, reproduzierbarer Zufall pro Feld (0..1)
static func hash3(x: int, y: int, s: int) -> float:
	var h: int = (x * 374761393 + y * 668265263 + s * 1442695041) & 0xFFFFFFFF
	h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
	h ^= h >> 16
	return float(h) / 4294967296.0

## Kosten als Text mit Symbolen, z. B. "4{holz} 2{stein}"
static func cost_text(cost: Dictionary) -> String:
	var parts := []
	for k in cost:
		parts.append("%d{%s}" % [cost[k], k])
	return " ".join(parts) if parts.size() else "kostenlos"

static func shade(c: Color, f: float) -> Color:
	if f < 1.0:
		return Color(c.r * f, c.g * f, c.b * f, c.a)
	return Color(c.r + (1.0 - c.r) * (f - 1.0), c.g + (1.0 - c.g) * (f - 1.0), c.b + (1.0 - c.b) * (f - 1.0), c.a)
