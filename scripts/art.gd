class_name Art
extends RefCounted
## Pixel Art: Gebäude, Straßen, Mauern, Symbole und Bäume auf 32er Kacheln.
## Alles wird im Code gezeichnet und als Textur zwischengespeichert.

const SW := 32
const SH := 48
const OVER := 16 # Sprites ragen 16 Pixel über ihr Feld
const OUT := Color("#2a1d16")
const MILL_HUB := Vector2(16, 17)
const SMOKE := {"haus0": Vector2(22, 12), "haus1": Vector2(24, 5), "haus2": Vector2(25, 6), "baecker": Vector2(24, 6),
	"koehler": Vector2(15, 28), "schmelze": Vector2(21, 2), "schmiede": Vector2(7, 20)}
const FLAT := ["farm", "garten"] # liegen flach: kein Schlagschatten

static var _tex := {}
static var _snow := {}

# ---------- Zeichenhilfen ----------
static func wall(g: Pix, x: int, y: int, w: int, h: int, kind: String, c) -> void:
	var cc := Pix.col(c)
	g.px(x, y, w, h, cc)
	var dk := D.shade(cc, 0.8)
	var lt := D.shade(cc, 1.18)
	if kind == "plank":
		for yy in range(y + 2, y + h, 3):
			g.px(x, yy, w, 1, dk)
		var r := 0
		for yy in range(y, y + h, 3):
			g.px(x + ((r * 7 + 3) % maxi(1, w - 1)), yy, 1, 2, dk)
			r += 1
	elif kind == "log":
		for yy in range(y, y + h, 3):
			g.px(x, yy, w, 1, lt)
			g.px(x, yy + 2, w, 1, dk)
			g.px(x - 1, yy, 2, 3, D.shade(cc, 1.3))
			g.px(x + w - 1, yy, 2, 3, D.shade(cc, 1.3))
			g.px(x, yy + 1, 1, 1, dk)
	elif kind == "stone":
		var r := 0
		for yy in range(y, y + h, 3):
			g.px(x, yy + 2, w, 1, dk)
			for xx in range(x + (2 if r % 2 else 4), x + w, 5):
				g.px(xx, yy, 1, 2, dk)
			if r % 3 == 1:
				g.px(x + ((r * 5) % maxi(1, w - 3)) + 1, yy, 2, 2, lt)
			r += 1
	elif kind == "plaster":
		var beam := Color("#5a3a24")
		g.px(x, y, 1, h, beam)
		g.px(x + w - 1, y, 1, h, beam)
		g.px(x, y, w, 1, beam)
		var k := 1
		while k * 9 < h:
			g.px(x, y + k * 9, w, 1, beam)
			k += 1
		for xx in range(x + 7, x + w - 3, 7):
			g.px(xx, y, 1, h, beam)
		for kk in 4:
			g.px(x + 1 + kk, y + 1 + kk * 2, 1, 2, beam)
			g.px(x + w - 2 - kk, y + 1 + kk * 2, 1, 2, beam)
	g.px(x, y, w, 1, lt)
	g.px(x + w - 3, y, 3, h, Color(0, 0, 0, 0.16)) # Schattenseite

## Walmdach in Schrägansicht (oben schmaler)
static func roof_t(g: Pix, x: int, y: int, w: int, h: int, c) -> void:
	var cc := Pix.col(c)
	var dk := D.shade(cc, 0.76)
	var lt := D.shade(cc, 1.2)
	var dd := D.shade(cc, 0.6)
	for i in h:
		var ins := roundi((h - 1 - i) * 0.45)
		var xx := x + ins
		var ww := w - 2 * ins
		g.px(xx, y + i, ww, 1, cc)
		if i % 3 == 2:
			g.px(xx, y + i, ww, 1, dk)
		else:
			for k in range(xx + (1 if (int(i / 3) % 2) else 3), xx + ww, 4):
				g.px(k, y + i, 1, 1, dk)
		g.px(xx, y + i, 2, 1, lt)
		g.px(xx + ww - 2, y + i, 2, 1, dd)
	var ins0 := roundi((h - 1) * 0.45)
	g.px(x + ins0, y, w - 2 * ins0, 1, lt)
	g.px(x, y + h, w, 1, dd)

## Satteldach von vorn (Giebel)
static func roof_g(g: Pix, x: int, y: int, w: int, h: int, c) -> void:
	var cc := Pix.col(c)
	var dk := D.shade(cc, 0.74)
	var lt := D.shade(cc, 1.18)
	for i in h:
		var ins := int(floor((h - 1 - i) * (w / 2.0) / h))
		var xx := x + ins
		var ww := w - 2 * ins
		var mid := x + (w >> 1)
		g.px(xx, y + i, ww, 1, cc)
		if mid < xx + ww:
			g.px(mid, y + i, xx + ww - mid, 1, dk)
		if i % 3 == 2:
			g.px(xx, y + i, ww, 1, D.shade(cc, 0.66))
		g.px(xx, y + i, 1, 1, lt)

static func win(g: Pix, x: int, y: int, w := 4, h := 5, lit := true) -> void:
	g.px(x - 1, y - 1, w + 2, h + 2, "#4a3324")
	g.px(x, y, w, h, "#ffd27a" if lit else "#6a8aa8")
	g.px(x, y, w, 1, "#fff0b8" if lit else "#a8c8e0")
	g.px(x + (w >> 1), y, 1, h, "#4a3324")
	g.px(x, y + (h >> 1), w, 1, "#4a3324")
	g.px(x - 1, y + h + 1, w + 2, 1, "#d8cbb0")

static func door(g: Pix, x: int, y: int, w: int, h: int, c = "#7a4e2c") -> void:
	var cc := Pix.col(c)
	g.px(x - 1, y - 1, w + 2, h + 1, "#3a2618")
	g.px(x, y, w, h, cc)
	for k in range(x + 1, x + w, 2):
		g.px(k, y + 1, 1, h - 1, D.shade(cc, 0.82))
	g.px(x, y, w, 1, D.shade(cc, 0.7))
	g.px(x + w - 2, y + (h >> 1), 1, 1, "#e8c860")

static func chimney(g: Pix, x: int, y: int, h: int, c = "#8a5040") -> void:
	var cc := Pix.col(c)
	g.px(x, y, 4, h, cc)
	g.px(x + 3, y, 1, h, D.shade(cc, 0.75))
	for yy in range(y + 2, y + h, 3):
		g.px(x, yy, 3, 1, D.shade(cc, 0.85))
	g.px(x - 1, y, 6, 2, D.shade(cc, 0.7))

static func flag(g: Pix, x: int, y: int, c) -> void:
	var cc := Pix.col(c)
	g.px(x, y, 1, 14, "#5a4030")
	g.px(x, y - 1, 1, 1, "#e8c860")
	g.px(x + 1, y + 1, 8, 5, cc)
	g.px(x + 9, y + 2, 1, 4, cc)
	g.px(x + 1, y + 6, 4, 1, cc)
	g.px(x + 1, y + 1, 8, 1, D.shade(cc, 1.25))
	g.px(x + 2, y + 5, 7, 1, D.shade(cc, 0.75))

static func crenels(g: Pix, x: int, y: int, w: int, c) -> void:
	var cc := Pix.col(c)
	for k in range(x, x + w - 1, 4):
		g.px(k, y, 3, 3, cc)
		g.px(k, y, 3, 1, D.shade(cc, 1.15))

static func barrel(g: Pix, x: int, y: int) -> void:
	g.px(x, y, 5, 6, "#8a5a2a")
	g.px(x, y + 1, 5, 1, "#5a4030")
	g.px(x, y + 4, 5, 1, "#5a4030")
	g.px(x, y, 5, 1, "#a87440")
	g.px(x + 4, y, 1, 6, "#6a4422")

static func crate(g: Pix, x: int, y: int, c = "#b08050") -> void:
	var cc := Pix.col(c)
	g.px(x, y, 6, 5, cc)
	g.px(x, y, 6, 1, D.shade(cc, 1.2))
	g.px(x, y + 2, 6, 1, D.shade(cc, 0.8))
	g.px(x + 5, y, 1, 5, D.shade(cc, 0.75))

# ---------- Gebäude ----------
static func draw_building(g: Pix, kind: String, arg) -> void:
	match kind:
		"haus0":
			wall(g, 7, 30, 18, 15, "plank", "#b07a48")
			door(g, 14, 36, 5, 9); win(g, 9, 34, 3, 4); win(g, 21, 34, 3, 4)
			roof_t(g, 4, 18, 24, 12, "#b5452f")
			chimney(g, 20, 13, 8)
			barrel(g, 26, 39)
			g.px(4, 43, 3, 2, "#5a9a42"); g.px(5, 42, 1, 1, "#f07aa0")
		"haus1":
			wall(g, 5, 23, 22, 22, "plaster", "#ece2c8")
			for x in [8, 21]:
				win(g, x, 26, 3, 4); g.px(x - 1, 31, 5, 1, "#5a8a3a"); g.px(x, 30, 1, 1, "#e04a4a"); g.px(x + 2, 30, 1, 1, "#ffd040")
			win(g, 8, 36, 3, 4); win(g, 21, 36, 3, 4)
			door(g, 14, 36, 5, 9)
			roof_t(g, 2, 9, 28, 14, "#4a5f8f")
			win(g, 14, 14, 4, 4)
			chimney(g, 22, 6, 8, "#7a4a3a")
		"haus2":
			wall(g, 3, 21, 26, 24, "stone", "#d8d0c0")
			for x in [6, 14, 23]:
				win(g, x, 24, 3, 5); win(g, x, 33, 3, 5)
			g.px(3, 31, 26, 1, "#b8ae9c")
			g.px(12, 38, 8, 7, "#3a2618"); door(g, 13, 39, 6, 6, "#6a3a5a"); g.px(11, 45, 10, 1, "#b8ae9c")
			g.px(11, 30, 10, 1, "#5a4030")
			for k in range(11, 21, 2):
				g.px(k, 28, 1, 2, "#5a4030")
			roof_t(g, 1, 7, 30, 14, "#6f3f8f")
			chimney(g, 24, 4, 7, "#8a7a70")
			g.px(15, 3, 2, 4, "#ffd23f"); g.px(14, 6, 4, 1, "#c8a020")
		"burg":
			var c: Color = arg if arg is Color else D.PLAYER_COLOR
			var st := "#b4ada0"
			var st2 := "#a39c8f"
			var roof_c: Color = Color("#4f5a78") if c == D.PLAYER_COLOR else D.shade(c, 0.78)
			wall(g, 6, 24, 20, 21, "stone", st); crenels(g, 6, 21, 20, st)
			for x0 in [0, 21]:
				wall(g, x0, 16, 11, 29, "stone", st2)
				g.px(x0 + 4, 24, 2, 4, "#2a2420"); g.px(x0 + 4, 34, 2, 4, "#2a2420")
				roof_g(g, x0 - 1, 5, 13, 11, roof_c)
			g.px(11, 31, 10, 14, "#2a2018"); g.px(12, 30, 8, 1, "#2a2018"); g.px(13, 29, 6, 1, "#2a2018")
			for k in range(12, 21, 2):
				g.px(k, 32, 1, 12, "#5a5048")
			for k in range(33, 44, 3):
				g.px(11, k, 10, 1, "#5a5048")
			g.px(10, 29, 1, 16, "#8a8274"); g.px(21, 29, 1, 16, "#8a8274")
			flag(g, 4, 0, c); flag(g, 22, 0, c)
			g.px(14, 25, 4, 3, c)
		"turm":
			var c: Color = arg if arg is Color else D.PLAYER_COLOR
			wall(g, 10, 15, 12, 30, "stone", "#b4ada0")
			crenels(g, 9, 12, 15, "#b4ada0"); g.px(9, 14, 14, 1, "#8a8274")
			g.px(15, 20, 2, 5, "#2a2420"); g.px(15, 30, 2, 5, "#2a2420")
			door(g, 14, 38, 4, 7, "#5a3a22")
			flag(g, 16, 0, c)
		"bergfried":
			var pc := D.PLAYER_COLOR
			wall(g, 5, 11, 22, 34, "stone", "#b4ada0")
			crenels(g, 4, 8, 24, "#b4ada0")
			for x0 in [3, 24]:
				wall(g, x0, 6, 5, 8, "stone", "#a39c8f"); crenels(g, x0, 4, 6, "#a39c8f")
			for x in [9, 20]:
				g.px(x, 16, 3, 5, "#2a2420"); g.px(x, 27, 3, 5, "#2a2420")
			g.px(13, 14, 6, 14, pc); g.px(13, 14, 6, 1, D.shade(pc, 0.7)); g.px(14, 28, 1, 2, pc); g.px(17, 28, 1, 2, pc)
			g.px(15, 18, 2, 6, "#b5452f")
			door(g, 13, 36, 6, 9, "#5a3a22")
			flag(g, 15, 0, pc)
		"holzfaeller":
			wall(g, 4, 30, 17, 15, "log", "#9a6638")
			door(g, 10, 36, 5, 9); win(g, 5, 34, 3, 3)
			roof_g(g, 2, 20, 21, 11, "#6b7f3a")
			for p in [[23, 41], [28, 41], [25, 37], [30, 37], [27, 33]]:
				g.disc(p[0], p[1], 2, "#7a4a24"); g.disc(p[0], p[1], 1, "#d8a868"); g.px(p[0], p[1], 1, 1, "#a87440")
			g.px(25, 26, 4, 3, "#8a5a2a"); g.px(25, 26, 4, 1, "#c89860"); g.px(27, 21, 1, 5, "#6b4524"); g.px(26, 21, 3, 2, "#c8ccd0")
		"saege":
			g.px(3, 26, 2, 19, "#6b4524"); g.px(21, 26, 2, 19, "#6b4524")
			wall(g, 5, 28, 16, 9, "plank", "#a87a48")
			roof_t(g, 1, 17, 24, 9, "#8a5a2a")
			g.px(4, 38, 18, 3, "#8a5a2a"); g.px(4, 37, 18, 1, "#b08050")
			g.px(5, 34, 14, 3, "#9a6638"); g.disc(5, 35, 1, "#d8a868")
			g.disc(14, 33, 4, "#c8ccd0"); g.disc(14, 33, 1, "#7a7f8a")
			for a in 8:
				g.px(14 + roundi(cos(a * 0.785) * 5), 33 + roundi(sin(a * 0.785) * 5), 1, 1, "#a8acb4")
			for k in 4:
				g.px(23, 43 - k * 2, 8, 2, "#d9a860" if k % 2 else "#e8bc78"); g.px(23, 43 - k * 2, 8, 1, "#f0d098")
		"steinbruch":
			g.ell(14, 30, 13, 11, "#8a857c"); g.ell(11, 27, 9, 8, "#a49d92"); g.ell(9, 24, 5, 4, "#b8b2a8")
			g.px(15, 24, 1, 8, "#6e685f"); g.px(8, 32, 6, 1, "#6e685f"); g.px(18, 30, 4, 1, "#6e685f")
			for p in [[3, 39], [10, 40], [16, 38]]:
				g.px(p[0], p[1], 6, 5, "#a9a49a"); g.px(p[0], p[1], 6, 2, "#cfcac0"); g.px(p[0] + 5, p[1], 1, 5, "#7a7569")
			g.px(26, 12, 2, 33, "#6b4524"); g.px(17, 12, 11, 2, "#6b4524"); g.px(25, 14, 1, 3, "#6b4524")
			g.px(19, 14, 1, 10, "#d8d0b0"); g.px(17, 24, 5, 4, "#b8b3a8"); g.px(17, 24, 5, 1, "#d8d2c8")
			g.px(23, 43, 6, 1, "#6b4524"); g.px(22, 41, 2, 4, "#7a7f8a")
		"fischer":
			g.px(0, 37, 32, 11, "#3f86c8"); g.px(0, 37, 32, 1, "#9ccbee"); g.px(3, 41, 5, 1, "#8cc0e8"); g.px(20, 45, 6, 1, "#8cc0e8")
			for x in [3, 9, 15, 21]:
				g.px(x, 35, 2, 9, "#5a3a22")
			g.px(1, 33, 24, 3, "#a87a48")
			for k in range(3, 25, 4):
				g.px(k, 33, 1, 3, "#8a5e34")
			wall(g, 5, 22, 14, 11, "plank", "#b8885a"); door(g, 10, 26, 4, 7); win(g, 6, 25, 2, 3)
			roof_t(g, 3, 14, 18, 8, "#3f6f8f")
			g.px(22, 18, 1, 16, "#6b4524"); g.px(30, 18, 1, 16, "#6b4524"); g.px(22, 18, 9, 1, "#6b4524")
			for y in range(20, 31, 2):
				for x in range(23, 30, 2):
					g.px(x, y, 1, 1, "#e0d8b8")
			g.px(24, 22, 2, 4, "#7ab0d0"); g.px(27, 21, 2, 4, "#8ab8d8")
			g.px(18, 41, 11, 3, "#7a4a24"); g.px(19, 44, 9, 1, "#5a3a1a"); g.px(18, 41, 11, 1, "#a87440"); g.px(23, 36, 1, 5, "#d8d0b0")
		"farm":
			var sea: int = arg if arg is int else 1
			g.px(0, 18, 32, 30, "#e2eaf2" if sea == 3 else "#8a6a3a")
			for y in range(19, 47, 3):
				if sea == 0:
					g.px(1, y + 1, 30, 1, "#7a5a30")
					for x in range(2, 31, 3):
						g.px(x, y, 1, 2, "#7ac04a"); g.px(x + 1, y, 1, 1, "#9ad86a")
				elif sea == 1:
					g.px(1, y, 30, 2, "#e0c060")
					for x in range(1, 31, 2):
						g.px(x, y - 1, 1, 1, "#f0d878")
					g.px(1, y + 2, 30, 1, "#a88838")
				elif sea == 2:
					g.px(1, y, 30, 1, "#c8a050")
					for x in range(2, 31, 3):
						g.px(x, y + 1, 1, 1, "#a88838")
				else:
					g.px(1, y + 2, 30, 1, "#c4d0dc")
			if sea == 2:
				for p in [[3, 24], [10, 32], [4, 38], [13, 41]]:
					g.px(p[0], p[1], 4, 6, "#e8c860"); g.px(p[0], p[1] + 2, 4, 1, "#a88838"); g.px(p[0] + 1, p[1] - 1, 2, 1, "#f0d878")
			wall(g, 19, 22, 11, 9, "plank", "#a8402a"); g.px(22, 25, 5, 6, "#5a2a1a"); g.px(22, 25, 5, 1, "#e8d8b0"); g.px(24, 25, 1, 6, "#e8d8b0")
			roof_g(g, 18, 13, 13, 9, "#6a3a2a")
		"muehle":
			for y in range(18, 45):
				var ins := roundi((44 - y) * 0.12)
				g.px(9 + ins, y, 14 - 2 * ins, 1, "#d4cab4" if y % 3 == 0 else "#e8dfcc")
			g.px(20, 18, 2, 27, Color(0, 0, 0, 0.12))
			door(g, 14, 37, 4, 8); win(g, 14, 27, 3, 4, false)
			roof_g(g, 8, 8, 16, 11, "#8a5a2a")
			g.px(3, 43, 5, 2, "#f0ece0"); g.px(3, 42, 5, 1, "#d8d0c0")
		"baecker":
			wall(g, 4, 28, 22, 17, "plaster", "#e8cc96")
			win(g, 7, 31, 4, 4); g.px(8, 33, 2, 1, "#c88a40"); door(g, 15, 36, 5, 9); win(g, 21, 32, 3, 4)
			roof_t(g, 1, 16, 28, 12, "#a8502a")
			chimney(g, 22, 6, 13, "#9a5a44")
			g.px(27, 28, 4, 1, "#5a3a22"); g.disc(29, 32, 2, "#c88a40"); g.px(29, 32, 1, 1, "#e8b870")
			g.px(26, 40, 4, 5, "#f0ece0"); g.px(26, 40, 4, 1, "#d8d0c0")
		"mine":
			g.ell(16, 37, 16, 14, "#7a7266"); g.ell(13, 33, 12, 10, "#8f8576"); g.ell(10, 30, 6, 5, "#a29886")
			for p in [[4, 38], [25, 34], [20, 26]]:
				g.px(p[0], p[1], 3, 2, "#5e574c"); g.px(p[0], p[1], 3, 1, "#b0a694")
			g.px(10, 30, 12, 15, "#16110c")
			g.px(9, 29, 2, 16, "#7a4e2c"); g.px(21, 29, 2, 16, "#7a4e2c"); g.px(8, 28, 16, 2, "#7a4e2c"); g.px(8, 28, 16, 1, "#a87440")
			g.px(14, 33, 1, 2, "#ffd27a"); g.px(13, 32, 3, 1, "#5a5048")
			g.px(12, 44, 1, 3, "#5a5a60"); g.px(19, 44, 1, 3, "#5a5a60")
			g.px(22, 39, 8, 5, "#5a5a60"); g.px(22, 39, 8, 1, "#8a8a90"); g.disc(24, 45, 1, "#2a2a30"); g.disc(28, 45, 1, "#2a2a30")
			for x in [23, 25, 27]:
				g.px(x, 38, 2, 2, "#b8642a")
		"koehler":
			g.ell(15, 39, 13, 8, "#3a3330"); g.ell(13, 36, 9, 5, "#4a4240")
			for p in [[8, 40], [14, 37], [20, 41], [11, 43], [18, 35]]:
				g.px(p[0], p[1], 2, 1, "#ff7a2a"); g.px(p[0], p[1], 1, 1, "#ffd040")
			g.px(14, 30, 2, 2, "#2a2420")
			for k in 3:
				g.px(26, 43 - k * 3, 6, 2, "#8a5a2a"); g.disc(26, 44 - k * 3, 1, "#d8a868")
			g.px(1, 36, 1, 9, "#6b4524"); g.px(0, 36, 4, 1, "#6b4524")
		"schmelze":
			wall(g, 3, 25, 20, 20, "stone", "#8a8478")
			wall(g, 17, 3, 7, 22, "stone", "#7a7569"); g.px(16, 2, 9, 2, "#5a554a")
			g.px(7, 34, 10, 11, "#2a2018"); g.px(8, 33, 8, 1, "#2a2018")
			g.px(8, 36, 8, 9, "#ff7a2a"); g.px(9, 38, 6, 7, "#ffb040"); g.px(10, 40, 4, 5, "#ffe080")
			for p in [[24, 42], [27, 41], [25, 39]]:
				g.px(p[0], p[1], 3, 3, "#b8642a"); g.px(p[0], p[1], 3, 1, "#d88a4a")
			g.px(1, 40, 4, 5, "#2a2a2a")
		"schmiede":
			wall(g, 3, 25, 26, 14, "stone", "#9a958a")
			g.px(2, 24, 2, 21, "#5a3a22"); g.px(28, 24, 2, 21, "#5a3a22")
			roof_t(g, 0, 14, 32, 10, "#5a4a3a")
			chimney(g, 5, 9, 12, "#7a7569")
			g.px(3, 36, 9, 9, "#7a7569"); g.px(4, 36, 7, 3, "#ff7a2a"); g.px(5, 36, 5, 1, "#ffd040")
			g.px(17, 38, 9, 3, "#3a3a40"); g.px(16, 38, 2, 2, "#3a3a40"); g.px(19, 41, 5, 4, "#2a2a30"); g.px(17, 38, 9, 1, "#6a6a72")
			g.px(15, 28, 1, 6, "#6b4524"); g.px(14, 28, 3, 2, "#7a7f8a"); g.px(20, 28, 1, 6, "#7a7f8a"); g.px(24, 28, 3, 1, "#7a7f8a"); g.px(25, 28, 1, 5, "#7a7f8a")
		"markt":
			_stall(g, 0, "#d0453a", "#f4ead5", ["#e8c860", "#d0453a", "#6fcf6a"])
			_stall(g, 11, "#3f6fd8", "#f4ead5", ["#c88a40", "#7ab0d0", "#e8c860"])
			_stall(g, 21, "#e0a030", "#f4ead5", ["#a9a49a", "#8a5a2a", "#d0453a"])
			barrel(g, 3, 40); crate(g, 13, 41); crate(g, 23, 41, "#a07040")
		"taverne":
			wall(g, 3, 24, 24, 21, "plaster", "#eadfc6")
			for x in [6, 21]:
				win(g, x, 27, 3, 4); win(g, x, 36, 3, 4)
			win(g, 13, 27, 4, 4); door(g, 13, 36, 5, 9)
			roof_t(g, 1, 10, 30, 14, "#7a3a2a")
			chimney(g, 6, 7, 8, "#8a5040")
			g.px(26, 25, 6, 1, "#5a3a22"); g.px(27, 26, 4, 6, "#c8a050"); g.px(28, 27, 2, 3, "#f0e0a0"); g.px(30, 28, 1, 2, "#f0e0a0"); g.px(28, 27, 2, 1, "#ffffff")
			barrel(g, 25, 39)
		"kirche":
			wall(g, 2, 26, 19, 19, "stone", "#ddd5c4")
			roof_g(g, 1, 16, 21, 11, "#5a5a7a")
			g.disc(11, 31, 3, "#5a4a40"); g.disc(11, 31, 2, "#7ab0e0"); g.px(11, 29, 1, 5, "#d0453a"); g.px(9, 31, 5, 1, "#e8c860")
			g.px(9, 37, 5, 8, "#3a2618"); g.px(10, 36, 3, 1, "#3a2618"); door(g, 10, 38, 3, 7, "#6a4224")
			wall(g, 20, 12, 10, 33, "stone", "#d2c9b6")
			g.px(23, 17, 4, 5, "#2a2420"); g.px(24, 18, 2, 3, "#c8a040"); win(g, 24, 28, 2, 5, false)
			roof_g(g, 19, 0, 12, 13, "#5a5a7a")
			g.px(25, 0, 1, 1, "#e8c860")
		"garten":
			g.px(1, 19, 30, 27, "#3f7a32"); g.px(1, 19, 30, 2, "#5aa048")
			g.px(3, 22, 26, 22, "#5ea24a")
			g.px(14, 22, 4, 22, "#d8c8a0"); g.px(3, 31, 26, 3, "#d8c8a0")
			var fl := ["#f07aa0", "#ffd040", "#ffffff", "#e04a4a", "#b07ae0"]
			for p in [[4, 23], [19, 23], [4, 35], [19, 35]]:
				g.px(p[0], p[1], 9, 7, "#4a8a3a")
				for k in 7:
					var x: int = p[0] + ((k * 4) % 8)
					var y: int = p[1] + 1 + ((k * 3) % 5)
					g.px(x, y, 2, 2, fl[(k + p[0]) % fl.size()]); g.px(x, y, 1, 1, "#ffffff")
			g.px(13, 19, 6, 2, "#d8c8a0")
		"brunnen":
			g.px(8, 22, 2, 16, "#6b4524"); g.px(22, 22, 2, 16, "#6b4524")
			roof_g(g, 5, 13, 22, 9, "#8a5a2a")
			g.px(9, 25, 14, 1, "#6b4524"); g.px(15, 26, 1, 6, "#d8d0b0"); g.px(14, 32, 3, 3, "#8a5a2a")
			g.ell(16, 40, 10, 5, "#a9a49a"); g.ell(16, 39, 8, 3, "#2a5a92"); g.ell(15, 38, 5, 1, "#5a9ad6")
			for k in range(7, 26, 4):
				g.px(k, 43, 2, 1, "#7a7569")
		"statue":
			g.px(8, 35, 16, 10, "#cfc8ba"); g.px(8, 35, 16, 2, "#e8e2d6"); g.px(21, 35, 3, 10, "#a8a196"); g.px(6, 43, 20, 2, "#b8b0a2")
			var gd := "#d8b040"
			var gl := "#f8dc70"
			var gk := "#a88420"
			g.px(13, 26, 6, 9, gd); g.px(13, 26, 2, 9, gl); g.px(17, 26, 2, 9, gk)
			g.px(14, 20, 4, 5, gd); g.px(14, 20, 2, 2, gl); g.px(13, 19, 6, 2, gk)
			g.px(10, 27, 3, 6, gk); g.px(9, 28, 2, 5, gd)
			g.px(19, 22, 2, 6, gd); g.px(20, 12, 1, 11, "#d8dce4"); g.px(18, 21, 5, 1, gk)
			g.px(14, 35, 2, 1, gk); g.px(17, 35, 2, 1, gk)
		"rhaus":
			wall(g, 7, 30, 18, 15, "plaster", "#d8c098")
			door(g, 14, 36, 5, 9); win(g, 9, 34, 3, 4); win(g, 21, 34, 3, 4)
			roof_t(g, 4, 18, 24, 12, arg)
			chimney(g, 20, 13, 8)

static func _stall(g: Pix, x: int, c1: String, c2: String, goods: Array) -> void:
	g.px(x + 1, 27, 1, 16, "#5a3a22"); g.px(x + 9, 27, 1, 16, "#5a3a22")
	for i in 6:
		var ins := roundi((5 - i) * 0.4)
		for k in range(x + ins, x + 11 - ins):
			g.px(k, 21 + i, 1, 1, c1 if ((k - x) >> 1) % 2 else c2)
	g.px(x, 27, 11, 1, D.shade(Color(c1), 0.7))
	g.px(x + 1, 36, 9, 4, "#9a6a3a"); g.px(x + 1, 36, 9, 1, "#c08850")
	for k in goods.size():
		g.px(x + 2 + k * 3, 34, 2, 2, goods[k]); g.px(x + 2 + k * 3, 34, 2, 1, D.shade(Color(goods[k]), 1.3))

# ---------- Sprite-Cache ----------
static func _finish(key: String, g: Pix, flat: bool) -> ImageTexture:
	g.outline(OUT)
	if not flat:
		g.under_ell(18, 45, 15, 3, Color(0.063, 0.078, 0.047, 0.3))
	var t := ImageTexture.create_from_image(g.img)
	t.set_meta("img", g.img)
	_tex[key] = t
	return t

static func sprite(key: String, kind: String, arg = null, flat := false) -> ImageTexture:
	if _tex.has(key):
		return _tex[key]
	var g := Pix.make(SW, SH)
	draw_building(g, kind, arg)
	return _finish(key, g, flat)

static func sprite_for(t: String, lvl := 0, sea := 1) -> ImageTexture:
	if t == "farm":
		return sprite("farm%d" % sea, "farm", sea, true)
	if t == "haus":
		return sprite("haus%d" % lvl, "haus%d" % lvl)
	if t in ["wald", "abriss", "strasse", "mauer"]:
		return null
	return sprite(t, t, null, t in FLAT)

static func realm_sprite(kind: String, k: int, color: Color) -> ImageTexture:
	return sprite("r%s%d" % [kind, k], "rhaus" if kind == "haus" else kind, color)

## Schnee auf Dächern und Kanten: die obersten Pixel jeder Spalte werden weiß
static func snowy(tex: ImageTexture) -> ImageTexture:
	if _snow.has(tex):
		return _snow[tex]
	var img := (tex.get_meta("img") as Image).duplicate() as Image
	var w := img.get_width()
	var h := img.get_height()
	var src := img.duplicate() as Image
	for x in w:
		var n := 0
		for y in h:
			if n >= 4:
				break
			if src.get_pixel(x, y).a < 0.78:
				continue
			if n > 0:
				img.set_pixel(x, y, Color("#f2f6fa") if n < 3 else Color("#d0dbe6"))
			n += 1
	var t := ImageTexture.create_from_image(img)
	_snow[tex] = t
	return t

## Straßen (flach), verbinden sich zu Nachbarn: Maske N=1, O=2, S=4, W=8
static func road_sprite(mask: int, sea: int) -> ImageTexture:
	var key := "road%d_%d" % [mask, sea]
	if _tex.has(key):
		return _tex[key]
	var g := Pix.make(SW, SH)
	var dirt := "#d8d4cc" if sea == 3 else "#a8885a"
	var stone := ["#c8b898", "#b8a888", "#d4c6a8"]
	var gap := "#8a7656"
	var area := [[9, 25, 14, 14]]
	if mask & 1: area.append([9, 16, 14, 10])
	if mask & 4: area.append([9, 38, 14, 10])
	if mask & 8: area.append([0, 25, 10, 14])
	if mask & 2: area.append([22, 25, 10, 14])
	for a in area:
		g.px(a[0], a[1], a[2], a[3], dirt)
	for a in area:
		for yy in range(a[1], a[1] + a[3] - 1, 3):
			for xx in range(a[0] + (0 if (yy >> 1) % 2 else 2), a[0] + a[2] - 1, 4):
				g.px(xx, yy, 3, 2, stone[(xx * 7 + yy * 3) % 3]); g.px(xx, yy + 2, 3, 1, gap)
	if sea == 3:
		for a in area:
			g.px(a[0], a[1], 2, a[3], "#eef3f8"); g.px(a[0] + a[2] - 2, a[1], 2, a[3], "#eef3f8")
	return _finish(key, g, true)

static func wall_sprite(mask: int) -> ImageTexture:
	var key := "wall%d" % mask
	if _tex.has(key):
		return _tex[key]
	var g := Pix.make(SW, SH)
	var seg := func(x: int, y: int, w: int, h: int, front: bool) -> void:
		g.px(x, y, w, h, "#c8c2b6"); g.px(x, y, w, 1, "#ddd8ce")
		if front:
			wall(g, x, y + h, w, 8, "stone", "#9a948a")
			for k in range(x, x + w - 1, 4):
				g.px(k, y - 3, 3, 3, "#c8c2b6")
	seg.call(11, 24, 10, 7, not (mask & 4))
	if mask & 1: seg.call(11, 0, 10, 24, false)
	if mask & 4: seg.call(11, 31, 10, 17, false)
	if mask & 8: seg.call(0, 24, 11, 7, true)
	if mask & 2: seg.call(21, 24, 11, 7, true)
	return _finish(key, g, false)

## Baum-Symbol für das Baumenü
static func tree_icon() -> ImageTexture:
	if _tex.has("treeicon"):
		return _tex["treeicon"]
	var g := Pix.make(SW, SH)
	g.px(0, 20, 32, 28, "#5c9c40")
	Terrain.draw_tree(g, 9, 36, 0.3, 1, false); Terrain.draw_tree(g, 24, 40, 0.6, 1, true); Terrain.draw_tree(g, 15, 46, 0.8, 1, false)
	return _finish("treeicon", g, true)

static func demolish_icon() -> ImageTexture:
	if _tex.has("abriss"):
		return _tex["abriss"]
	var g := Pix.make(SW, SH)
	for p in [[6, 38], [13, 41], [20, 37], [24, 42], [10, 44]]:
		g.px(p[0], p[1], 6, 4, "#a9a49a"); g.px(p[0], p[1], 6, 1, "#cfcac0")
	g.px(9, 33, 4, 6, "#b07a48"); g.px(17, 31, 3, 7, "#8a5a2a")
	for k in 6:
		g.px(8 + k * 3, 18 + (k % 2) * 4, 2, 2, "#e0a030")
	g.disc(16, 24, 5, "#ff7a2a"); g.disc(16, 24, 3, "#ffd040"); g.disc(16, 24, 1, "#ffffff")
	return _finish("abriss", g, true)

static func icon_for_build(t: String) -> Texture2D:
	if t == "wald":
		return tree_icon()
	if t == "abriss":
		return demolish_icon()
	if t == "strasse":
		return road_sprite(10, 1)
	if t == "mauer":
		return wall_sprite(10)
	return sprite_for(t, 0, 1)

# ---------- Kleine Symbole (12 x 12) für die Oberfläche ----------
static func icon(name: String) -> ImageTexture:
	var key := "icon_" + name
	if _tex.has(key):
		return _tex[key]
	var g := Pix.make(12, 12)
	match name:
		"gold":
			g.disc(6, 6, 4, "#d8a020"); g.disc(6, 6, 3, "#ffd23f"); g.px(5, 4, 2, 4, "#c89018"); g.px(4, 3, 2, 1, "#fff0a0")
		"holz":
			g.px(1, 4, 9, 5, "#8a5a2a"); g.px(1, 4, 9, 1, "#a87440"); g.disc(9, 6, 2, "#d8a868"); g.px(9, 6, 1, 1, "#a87440")
		"bretter":
			for k in 3:
				g.px(1, 3 + k * 3, 10, 2, "#e8bc78" if k % 2 else "#d9a860"); g.px(1, 3 + k * 3, 10, 1, "#f0d098")
		"stein":
			g.ell(6, 7, 5, 3, "#8a857c"); g.ell(5, 6, 3, 2, "#b8b2a8"); g.px(3, 5, 2, 1, "#d8d2c8")
		"werkzeug":
			g.px(5, 4, 2, 7, "#8a5a2a"); g.px(2, 2, 8, 3, "#7a7f8a"); g.px(2, 2, 8, 1, "#b8bcc4")
		"fisch":
			g.ell(5, 6, 4, 2, "#7ab0d0"); g.px(9, 4, 2, 5, "#5a90b0"); g.px(3, 5, 1, 1, "#1a1a1a"); g.px(3, 7, 4, 1, "#a8d0e8")
		"getreide":
			g.px(6, 3, 1, 8, "#a88838")
			for k in 3:
				g.px(4, 2 + k * 2, 2, 2, "#e8c860"); g.px(7, 3 + k * 2, 2, 2, "#e0c060")
			g.px(5, 1, 3, 2, "#f0d878")
		"mehl":
			g.ell(6, 7, 4, 4, "#f0ece0"); g.px(4, 2, 4, 2, "#d8d0c0"); g.px(5, 1, 2, 1, "#a88838"); g.px(5, 7, 2, 2, "#c8b898")
		"brot":
			g.ell(6, 7, 5, 3, "#c88a40"); g.ell(6, 6, 4, 2, "#e0a850")
			for x in [3, 6, 9]:
				g.px(x, 5, 1, 2, "#8a5a2a")
		"erz":
			g.ell(6, 7, 5, 4, "#5e5248"); g.ell(5, 6, 3, 2, "#7a6e62"); g.px(3, 6, 2, 1, "#d07a2a"); g.px(7, 7, 2, 2, "#f0a040"); g.px(5, 4, 1, 1, "#b8642a")
		"kohle":
			g.ell(6, 7, 5, 3, "#2a2a2a"); g.ell(5, 6, 3, 2, "#3f3f44"); g.px(4, 5, 2, 1, "#6a6a72")
		"eisen":
			g.px(2, 6, 8, 4, "#7a7f8a"); g.px(3, 4, 6, 2, "#9aa0aa"); g.px(3, 4, 6, 1, "#c8ccd4"); g.px(9, 6, 1, 4, "#5a5f6a")
		"happy":
			g.disc(6, 6, 5, "#ffd23f"); g.px(4, 4, 1, 2, "#2a1d16"); g.px(7, 4, 1, 2, "#2a1d16"); g.px(3, 7, 1, 1, "#2a1d16"); g.px(8, 7, 1, 1, "#2a1d16"); g.px(4, 8, 4, 1, "#2a1d16")
		"pop":
			g.disc(4, 4, 2, "#f0c090"); g.px(2, 7, 5, 4, "#3f6fd8"); g.disc(8, 4, 2, "#d8a070"); g.px(6, 7, 5, 4, "#b5452f")
		"work":
			g.px(1, 6, 10, 3, "#5a5a60"); g.px(3, 9, 6, 2, "#3a3a40"); g.px(1, 6, 10, 1, "#8a8a90"); g.px(7, 1, 1, 5, "#8a5a2a"); g.px(5, 1, 5, 2, "#9aa0aa")
		"spring":
			for p in [[6, 3], [3, 6], [9, 6], [6, 9]]:
				g.disc(p[0], p[1], 2, "#f8b8d0")
			g.disc(6, 6, 1, "#ffd040")
		"summer":
			for k in 8:
				g.px(6 + roundi(cos(k * 0.785) * 5), 6 + roundi(sin(k * 0.785) * 5), 1, 1, "#ffb020")
			g.disc(6, 6, 3, "#ffd23f")
		"autumn":
			g.ell(6, 5, 3, 4, "#c8641e"); g.px(6, 2, 1, 8, "#8a3a1a"); g.px(5, 9, 1, 2, "#8a3a1a"); g.px(4, 4, 1, 1, "#e8a040")
		"winter":
			g.px(5, 1, 1, 10, "#e0f0ff"); g.px(1, 5, 10, 1, "#e0f0ff")
			for k in 4:
				g.px(2 + k * 2, 2 + k * 2, 1, 1, "#ffffff"); g.px(8 - k * 2, 2 + k * 2, 1, 1, "#ffffff")
		"crown":
			g.px(2, 5, 8, 5, "#ffd23f"); g.px(2, 3, 1, 2, "#ffd23f"); g.px(5, 2, 2, 3, "#ffd23f"); g.px(9, 3, 1, 2, "#ffd23f"); g.px(4, 7, 1, 1, "#d0453a"); g.px(7, 7, 1, 1, "#3f6fd8"); g.px(2, 9, 8, 1, "#c89018")
		"scroll":
			g.px(2, 2, 8, 8, "#f0e0b0"); g.px(1, 1, 10, 2, "#c8a870"); g.px(1, 9, 10, 2, "#c8a870")
			for k in 3:
				g.px(3, 4 + k * 2, 6, 1, "#8a6a48")
		"scout":
			g.px(1, 6, 9, 3, "#8a5a2a"); g.px(1, 6, 9, 1, "#c89860"); g.px(8, 5, 3, 5, "#c8a020"); g.px(0, 6, 1, 3, "#5a5f6a")
		"cold":
			g.px(5, 1, 3, 8, "#e0f0ff"); g.disc(6, 9, 2, "#3f6fd8"); g.px(6, 3, 1, 6, "#3f6fd8")
		"map":
			g.px(1, 2, 10, 8, "#e8d8a8"); g.px(2, 3, 4, 3, "#6aa84a"); g.px(6, 5, 4, 4, "#4c94d0"); g.px(3, 7, 2, 2, "#8a857c"); g.px(4, 1, 1, 10, "#a88838"); g.px(8, 1, 1, 10, "#a88838")
		"store":
			g.px(1, 3, 10, 8, "#b08050"); g.px(1, 3, 10, 1, "#d0a070"); g.px(1, 6, 10, 1, "#8a5a2a"); g.px(5, 3, 2, 8, "#8a5a2a")
		"hammer":
			g.px(5, 4, 2, 7, "#8a5a2a"); g.px(2, 1, 8, 4, "#7a7f8a"); g.px(2, 1, 8, 1, "#c8ccd4"); g.px(9, 2, 1, 2, "#5a5f6a")
		"hunger":
			g.ell(6, 8, 5, 2, "#d8d0c0"); g.ell(6, 7, 4, 1, "#f0ece0"); g.px(2, 1, 1, 5, "#9aa0aa"); g.px(9, 1, 1, 5, "#9aa0aa")
	g.outline(OUT)
	var t := ImageTexture.create_from_image(g.img)
	_tex[key] = t
	return t
