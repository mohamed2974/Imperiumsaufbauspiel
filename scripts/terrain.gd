class_name Terrain
extends RefCounted
## Gelände-Grafik: zeichnet Kartenstücke (8 x 8 Felder) mit weichen Übergängen,
## Küstenschaum, Bäumen, Hügeln und Bergen. Läuft in Hintergrund-Threads und
## arbeitet nur mit einer Kopie der Felddaten (siehe Game.chunk_job).

const RW := 14 # Ausschnitt der Felddaten um ein Kartenstück (3 Felder Rand)
const BAYER := [0.03125, 0.53125, 0.15625, 0.65625, 0.78125, 0.28125, 0.90625, 0.40625,
	0.21875, 0.71875, 0.09375, 0.59375, 0.96875, 0.46875, 0.84375, 0.34375]

const GPAL := {
	"deep": [["#1f4f86", "#245a94", "#2a649f", "#3170aa"], null, null, ["#1c4678", "#204e84", "#24568e", "#2a5e96"]],
	"shallow": [["#3a7fc0", "#4289c8", "#4c94d0", "#58a0d8"], null, null, ["#a2c6e2", "#b0d0ea", "#bed9ef", "#cce2f4"]],
	"sand": [["#d4b878", "#dcc486", "#e4ce94", "#ecd8a4"], null, null, ["#dcd6c8", "#e6e0d4", "#eeeae0", "#f6f4ee"]],
	"grass": [["#5a9e3e", "#66aa46", "#74b650", "#84c25c"], ["#4f8f3a", "#5a9a40", "#66a648", "#74b252"], ["#8a8a3a", "#989642", "#a6a04a", "#b4ac56"], ["#d4dee8", "#dfe7ef", "#e9eff5", "#f4f8fb"]],
	"forest": [["#3f7e30", "#488a36", "#52943c", "#5ea044"], ["#36702c", "#3f7a30", "#488536", "#52903c"], ["#6e6a30", "#7a7436", "#86803e", "#928a46"], ["#c8d2dc", "#d4dde6", "#dfe6ee", "#eaf0f5"]],
	"hill": [["#7e9a4a", "#8aa652", "#98b25c", "#a6be68"], ["#7a944a", "#86a050", "#94ac5a", "#a2b866"], ["#94884a", "#a09452", "#ac9e5a", "#b8aa66"], ["#ccd6e0", "#d8e0e8", "#e3eaf0", "#eef3f7"]],
	"rock": [["#6a655e", "#77726a", "#848077", "#928d84"], null, null, ["#b4bcc6", "#c4ccd4", "#d4dae2", "#e4e8ee"]],
}

static func gpal(k: String, sea: int) -> Array:
	var a: Array = GPAL[k]
	if a[sea] != null:
		return a[sea]
	return a[1] if a[1] != null else a[0]

static func ground_class(t: int) -> int:
	if t == D.DEEP: return 0
	if t == D.SHALLOW: return 1
	if t == D.SAND: return 2
	if t == D.MOUNT: return 4
	return 3

static func _rgb(cols: Array) -> PackedInt32Array:
	var out := PackedInt32Array()
	for c in cols:
		out.append(Color(c).to_rgba32() >> 8)
	return out

static func _n(noise: FastNoiseLite, x: float, y: float, k: int) -> float:
	return noise.get_noise_2d(x + k * 1013.7, y + k * 733.1) * 0.5 + 0.5

## Grobe Vorschau (1 Pixel pro Feld), solange ein Stück noch gezeichnet wird
static func low_chunk(ters: PackedByteArray, sea: int) -> Image:
	var col := [gpal("deep", sea)[1], gpal("shallow", sea)[1], gpal("sand", sea)[1], gpal("grass", sea)[1],
		gpal("forest", sea)[0], gpal("hill", sea)[1], gpal("hill", sea)[1], gpal("rock", sea)[2]]
	var img := Image.create_empty(D.CH, D.CH, false, Image.FORMAT_RGBA8)
	for y in D.CH:
		for x in D.CH:
			img.set_pixel(x, y, Color(col[ters[x + y * D.CH]]))
	return img

static func render_chunk(job: Dictionary) -> Image:
	var cx: int = job.cx
	var cy: int = job.cy
	var sea: int = job.sea
	var sd: int = job.seed
	var tr: PackedByteArray = job.ter
	var fr: PackedByteArray = job.free
	var el: PackedFloat32Array = job.elev
	var noise: FastNoiseLite = job.noise
	var rnd: PackedFloat32Array = job.rnd
	var T := D.T
	var P := D.CHPX
	var M := 4
	var W2 := P + 2 * M
	var ox := cx * P - M
	var oy := cy * P - M
	var rx0 := cx * D.CH - 3
	var ry0 := cy * D.CH - 3
	# Verschiebungsfeld (grob, dann weich interpoliert) – macht Ränder organisch
	var G := 4
	var GW := ceili(W2 / 4.0) + 2
	var fdx := PackedFloat32Array(); fdx.resize(GW * GW)
	var fdy := PackedFloat32Array(); fdy.resize(GW * GW)
	var fnn := PackedFloat32Array(); fnn.resize(GW * GW)
	for j in GW:
		for i in GW:
			var u := float(ox + i * G) / T
			var v := float(oy + j * G) / T
			fdx[j * GW + i] = (_n(noise, u * 1.3, v * 1.3, 11) - 0.5) * 0.8 + (_n(noise, u * 4, v * 4, 13) - 0.5) * 0.25
			fdy[j * GW + i] = (_n(noise, u * 1.3 + 40, v * 1.3, 12) - 0.5) * 0.8 + (_n(noise, u * 4 + 40, v * 4, 14) - 0.5) * 0.25
			fnn[j * GW + i] = _n(noise, u * 0.8, v * 0.8, 21) * 0.6 + _n(noise, u * 2.6, v * 2.6, 22) * 0.4
	# Welche Felder liegen an einer Küste? Nur dort lohnt die Suche nach Schaum.
	var coast := PackedByteArray(); coast.resize(RW * RW)
	for ly in range(2, RW - 2):
		for lx in range(2, RW - 2):
			var wat := false
			var land := false
			for dy in range(-2, 3):
				for dx in range(-2, 3):
					var t := tr[(lx + dx) + (ly + dy) * RW]
					if t <= D.SHALLOW: wat = true
					else: land = true
			coast[lx + ly * RW] = 1 if wat and land else 0
	var cls := PackedByteArray(); cls.resize(W2 * W2)
	var sub := PackedByteArray(); sub.resize(W2 * W2)
	for y in W2:
		var gy := y / 4.0
		var j := int(gy)
		var fy := gy - j
		for x in W2:
			var gx := x / 4.0
			var i := int(gx)
			var fx := gx - i
			var k := j * GW + i
			var ddx := (fdx[k] * (1 - fx) + fdx[k + 1] * fx) * (1 - fy) + (fdx[k + GW] * (1 - fx) + fdx[k + GW + 1] * fx) * fy
			var ddy := (fdy[k] * (1 - fx) + fdy[k + 1] * fx) * (1 - fy) + (fdy[k + GW] * (1 - fx) + fdy[k + GW + 1] * fx) * fy
			var tx := clampi(clampi(floori((ox + x + 0.5) / T + ddx), 0, D.N - 1) - rx0, 0, RW - 1)
			var ty := clampi(clampi(floori((oy + y + 0.5) / T + ddy), 0, D.N - 1) - ry0, 0, RW - 1)
			var t := tr[tx + ty * RW]
			cls[y * W2 + x] = ground_class(t)
			sub[y * W2 + x] = 1 if t == D.FOREST else (2 if t == D.HILL or t == D.ORE else 0)
	# Ring um jedes Pixel, nach Abstand sortiert (für Schaum und nassen Sand)
	var ring_o := PackedInt32Array()
	var ring_d := PackedFloat32Array()
	var rl := []
	for dy in range(-3, 4):
		for dx in range(-3, 4):
			var d := sqrt(dx * dx + dy * dy)
			if d > 0 and d <= 3.2:
				rl.append([dy * W2 + dx, d])
	rl.sort_custom(func(a, b): return a[1] < b[1])
	for r in rl:
		ring_o.append(r[0]); ring_d.append(r[1])
	var pals := [_rgb(gpal("deep", sea)), _rgb(gpal("shallow", sea)), _rgb(gpal("sand", sea)), _rgb(gpal("grass", sea)), _rgb(gpal("rock", sea))]
	var pal_f := _rgb(gpal("forest", sea))
	var pal_h := _rgb(gpal("hill", sea))
	var ice := sea == 3
	var foam1 := (Color("#8fb6d6") if ice else Color("#e4f2fb")).to_rgba32() >> 8
	var foam2 := (Color("#c4dcf0") if ice else Color("#7cbbe6")).to_rgba32() >> 8
	var data := PackedByteArray(); data.resize(P * P * 4)
	var rshift := (cx * 97) & 255
	var rshifty := (cy * 61) & 255
	for y in P:
		var gy := (y + M) / 4.0
		var j := int(gy)
		var fy := gy - j
		var lyt := (y >> 5) + 3
		var rrow := ((y + rshifty) & 255) << 8
		for x in P:
			var k := (y + M) * W2 + (x + M)
			var cl := cls[k]
			var pal: PackedInt32Array
			if cl == 3:
				var sb := sub[k]
				pal = pal_f if sb == 1 else (pal_h if sb == 2 else pals[3])
			else:
				pal = pals[cl]
			var gx := (x + M) / 4.0
			var i := int(gx)
			var fx := gx - i
			var kk := j * GW + i
			var n: float = ((fnn[kk] * (1 - fx) + fnn[kk + 1] * fx) * (1 - fy) + (fnn[kk + GW] * (1 - fx) + fnn[kk + GW + 1] * fx) * fy) * 4.2 - 0.6 \
				+ BAYER[(y & 3) * 4 + (x & 3)] - 0.5 + (rnd[rrow + ((x + rshift) & 255)] - 0.5) * 0.7
			var c := -1
			if cl <= 2 and coast[(x >> 5) + 3 + lyt * RW]:
				if cl <= 1: # Wasser: Schaum und hellerer Rand an der Küste
					var d := 9.0
					for r in ring_o.size():
						if cls[k + ring_o[r]] >= 2:
							d = ring_d[r]
							break
					if d <= 1.01: c = foam1
					elif d <= 2.3: c = foam2
					elif d <= 3.2: n += 1.5
				else: # nasser Sand am Wasser
					for r in ring_o.size():
						if cls[k + ring_o[r]] <= 1:
							if ring_d[r] <= 2.3: n -= 2.5
							break
			if c < 0:
				c = pal[clampi(floori(n), 0, 3)]
			var q := (y * P + x) * 4
			data[q] = (c >> 16) & 255
			data[q + 1] = (c >> 8) & 255
			data[q + 2] = c & 255
			data[q + 3] = 255
	var img := Image.create_from_data(P, P, false, Image.FORMAT_RGBA8, data)
	# Kleinkram und hohe Objekte (Bäume, Hügel, Berge) – auch aus Nachbarfeldern, die hineinragen
	var g := Pix.new()
	g.img = img; g.w = P; g.h = P; g.ox = cx * P; g.oy = cy * P
	var objs := []
	for ty in range(cy * D.CH - 1, cy * D.CH + D.CH + 3):
		for tx in range(cx * D.CH - 2, cx * D.CH + D.CH + 2):
			if not D.in_map(tx, ty):
				continue
			var li := (tx - rx0) + (ty - ry0) * RW
			var t := tr[li]
			var bx := tx * T
			var by := ty * T
			var hs := sd
			var h := func(a: int) -> float: return D.hash3(tx, ty, hs + a)
			var free := fr[li] == 1
			var inside := tx >= cx * D.CH and tx < cx * D.CH + D.CH and ty >= cy * D.CH and ty < cy * D.CH + D.CH
			if t == D.GRASS or t == D.FOREST:
				if inside: decals_grass(g, bx, by, h, sea, t == D.FOREST)
				if not free: continue
				if t == D.FOREST:
					var spots := [[8, 12], [23, 10], [10, 27], [25, 26], [16, 19]]
					for s in spots.size():
						if h.call(40 + s) < (0.55 if s == 4 else 0.18): continue
						var x: int = bx + spots[s][0] + roundi((h.call(50 + s) - 0.5) * 8)
						var y: int = by + spots[s][1] + roundi((h.call(55 + s) - 0.5) * 6)
						var v: float = h.call(60 + s)
						var pine: bool = h.call(65 + s) < 0.35
						objs.append([y, draw_tree.bind(g, x, y, v, sea, pine)])
				else:
					var h1: float = h.call(1)
					if h1 < 0.035:
						var x := bx + 8 + int(h.call(2) * 16)
						var y := by + 14 + int(h.call(3) * 14)
						objs.append([y, draw_tree.bind(g, x, y, h.call(4), sea, h.call(5) < 0.3)])
					elif h1 < 0.09:
						var x := bx + 6 + int(h.call(2) * 20)
						var y := by + 10 + int(h.call(3) * 18)
						objs.append([y, bush.bind(g, x, y, h.call(4), sea)])
					elif h1 < 0.13:
						var x := bx + 6 + int(h.call(2) * 20)
						var y := by + 10 + int(h.call(3) * 18)
						objs.append([y, stone.bind(g, x, y, h.call(4), sea)])
			elif t == D.HILL or t == D.ORE:
				if not free: continue
				var nm := 1 if h.call(79) < 0.5 else 2
				for s in nm:
					var x := bx + (16 if nm == 1 else 9 + s * 14) + roundi((h.call(80 + s) - 0.5) * 8)
					var y := by + (18 if nm == 1 else 12 + s * 12) + roundi((h.call(85 + s) - 0.5) * 6)
					objs.append([y, mound.bind(g, x, y, (12 if nm == 1 else 8) + int(h.call(90 + s) * 5), sea)])
				if t == D.ORE: objs.append([by + 26, ore_rocks.bind(g, bx, by, h)])
			elif t == D.MOUNT:
				if not free: continue
				var x := bx + 16 + roundi((h.call(1) - 0.5) * 12)
				var y := by + T + 2
				var w := 36 + int(h.call(2) * 18)
				var ht := 28 + int(h.call(3) * 22)
				var e := el[li]
				var snow := 0.45 if e > 0.45 else (0.7 if sea == 3 else (0.2 if e > 0.2 else 0.0))
				objs.append([y, peaks.bind(g, x, y, w, ht, h.call(4), snow, sea)])
			elif t == D.SAND and inside:
				if h.call(1) < 0.25: g.px(bx + 4 + int(h.call(2) * 24), by + 4 + int(h.call(3) * 24), 2, 1, "#ffffff" if sea == 3 else "#f8f0e0")
				if h.call(4) < 0.12:
					var x := bx + 6 + int(h.call(5) * 18)
					var y := by + 8 + int(h.call(6) * 18)
					g.px(x, y, 7, 2, "#8a6a48"); g.px(x, y, 7, 1, "#b08a60")
			elif t == D.SHALLOW and inside and sea != 3:
				if h.call(1) < 0.1:
					var x := bx + 8 + int(h.call(2) * 16)
					var y := by + 8 + int(h.call(3) * 16)
					g.ell(x, y, 3, 2, "#3f8a3a"); g.px(x + 1, y - 1, 2, 1, "#5aa048")
					if sea <= 1 and h.call(4) < 0.5: g.px(x, y, 2, 1, "#f8b8d0")
	objs.sort_custom(func(a, b): return a[0] < b[0])
	for o in objs:
		(o[1] as Callable).call()
	return img

static func decals_grass(g: Pix, bx: int, by: int, h: Callable, sea: int, forest: bool) -> void:
	var pal := gpal("forest" if forest else "grass", sea)
	for k in 6: # Grasbüschel
		var x := bx + 2 + int(h.call(10 + k) * 27)
		var y := by + 3 + int(h.call(20 + k) * 26)
		g.px(x, y, 1, 2, pal[0]); g.px(x + 2, y, 1, 2, pal[0]); g.px(x + 1, y - 1, 1, 3, "#ffffff" if sea == 3 else pal[3])
	if forest: return
	if sea <= 1 and h.call(9) < (0.45 if sea == 0 else 0.25): # Blumen
		var fl := ["#ffffff", "#ffd040", "#f07aa0", "#b07ae0", "#e04a4a"]
		for k in 3:
			var x := bx + 3 + int(h.call(31 + k) * 25)
			var y := by + 3 + int(h.call(34 + k) * 25)
			g.px(x, y, 2, 2, fl[int(h.call(37 + k) * fl.size())]); g.px(x, y + 2, 1, 1, "#3f7a30")
	if sea == 2 and h.call(9) < 0.5:
		var lc := ["#c8641e", "#d4a030", "#b8402a"]
		for k in 3:
			g.px(bx + 3 + int(h.call(31 + k) * 25), by + 3 + int(h.call(34 + k) * 25), 2, 1, lc[k])

static func draw_tree(g: Pix, x: int, y: int, v: float, sea: int, pine: bool) -> void:
	g.alpha = 0.25; g.ell(x + 4, y, 7, 2, "#0a140a"); g.alpha = 1.0
	if pine:
		var hgt := 20 + roundi(v * 6)
		var w := 7 + roundi(v * 2)
		g.px(x - 1, y - 4, 3, 5, "#5a3a22")
		var cols := ["#1f4a30", "#2a5e3c", "#3a7448"]
		for l in 3:
			var top := y - hgt + l * 5
			var lh := 9 + l
			var lw := w - 2 + l * 2
			for r in lh:
				var half := roundi(float(lw * (r + 1)) / lh)
				g.px(x - half - 1, top + r, 2 * half + 3, 1, "#16301e")
				g.px(x - half, top + r, 2 * half + 1, 1, cols[1])
				g.px(x - half, top + r, maxi(1, half), 1, cols[2])
				g.px(x + 1, top + r, half, 1, cols[0])
				if sea == 3 and r < 3: g.px(x - half, top + r, half + 1, 1, "#f4f8fc")
		return
	g.px(x - 1, y - 8, 3, 9, "#5a3a22"); g.px(x + 1, y - 8, 1, 9, "#3f2816"); g.px(x - 2, y, 5, 1, "#5a3a22")
	if sea == 3: # kahl mit Schnee
		var b := "#5a4030"
		g.px(x, y - 18, 1, 11, b); g.px(x - 5, y - 15, 5, 1, b); g.px(x - 6, y - 17, 1, 2, b)
		g.px(x + 1, y - 13, 5, 1, b); g.px(x + 5, y - 16, 1, 3, b); g.px(x - 3, y - 20, 1, 3, b); g.px(x + 2, y - 21, 1, 4, b)
		g.px(x - 5, y - 16, 4, 1, "#f4f8fc"); g.px(x + 2, y - 14, 4, 1, "#f4f8fc"); g.px(x - 3, y - 21, 1, 1, "#f4f8fc"); g.px(x + 2, y - 22, 1, 1, "#f4f8fc")
		return
	var main := Color("#3a7a34")
	var dk := Color("#285a28")
	var lt := Color("#5a9c42")
	if sea == 0:
		main = Color("#4a923e"); dk = Color("#346e2e"); lt = Color("#78bc52")
	if sea == 2:
		var k := int(v * 3)
		main = Color(["#c8641e", "#b8402a", "#d4a030"][k]); dk = Color(["#8a3a1a", "#7a2a1a", "#a07020"][k]); lt = Color(["#e8a040", "#d86a40", "#f0c860"][k])
	var r := 6 + roundi(v * 3)
	var cx := x
	var cy := y - 9 - r
	var dd := D.shade(dk, 0.7)
	g.disc(cx, cy, r + 1, dd)
	g.disc(cx - 3, cy + 2, r - 2, dd); g.disc(cx + 3, cy + 2, r - 2, dd)
	g.disc(cx, cy, r, dk)
	g.disc(cx - 3, cy + 2, r - 3, dk); g.disc(cx + 3, cy + 3, r - 3, dk)
	g.disc(cx - 1, cy - 1, r - 2, main); g.disc(cx - 3, cy + 1, r - 4, main)
	g.disc(cx - 3, cy - 3, maxi(1, r - 5), lt)
	for k in 5:
		g.px(cx - r + 2 + int(D.hash3(x, y, k) * (2 * r - 3)), cy - r + 3 + int(D.hash3(y, x, k) * (2 * r - 4)), 1, 1, lt if k % 2 else dk)
	if sea == 0 and v < 0.35:
		for k in 6:
			g.px(cx - r + 2 + int(D.hash3(x, y, k + 9) * (2 * r - 3)), cy - r + 2 + int(D.hash3(y, x, k + 9) * (2 * r - 3)), 1, 1, "#f8c0d8")

static func bush(g: Pix, x: int, y: int, v: float, sea: int) -> void:
	g.alpha = 0.22; g.ell(x + 2, y + 1, 5, 1, "#0a140a"); g.alpha = 1.0
	var c := Color("#9aa8a0") if sea == 3 else (Color("#8a7a30") if sea == 2 else Color("#3f7a32"))
	g.disc(x - 2, y - 2, 3, D.shade(c, 0.6)); g.disc(x + 2, y - 3, 3, D.shade(c, 0.6))
	g.disc(x - 2, y - 2, 2, c); g.disc(x + 2, y - 3, 2, c); g.px(x - 3, y - 4, 2, 1, D.shade(c, 1.3))
	if sea == 3: g.px(x - 3, y - 5, 7, 1, "#f4f8fc")
	elif v < 0.3:
		g.px(x - 1, y - 3, 1, 1, "#d0453a"); g.px(x + 2, y - 4, 1, 1, "#d0453a")

static func stone(g: Pix, x: int, y: int, v: float, sea: int) -> void:
	g.ell(x, y, 3 + roundi(v * 2), 2, "#6e685f"); g.ell(x - 1, y - 1, 2 + roundi(v), 1, "#9a958c")
	g.px(x - 2, y - 2, 2, 1, "#ffffff" if sea == 3 else "#c0bab0")

static func mound(g: Pix, x: int, y: int, r: int, sea: int) -> void:
	var p := gpal("hill", sea)
	var ry := roundi(r * 0.55)
	g.alpha = 0.22; g.ell(x + 2, y + 2, r, ry, "#1a2410"); g.alpha = 1.0 # Schatten unten rechts
	g.ell(x, y, r, ry, p[1])
	for k in ry:
		var w := roundi(r * sqrt(1.0 - float(k * k) / float(ry * ry)))
		g.px(x - w, y + k, maxi(1, roundi(w * 0.6)), 1, p[1]); g.px(x + roundi(w * 0.3), y + k, roundi(w * 0.7) + 1, 1, p[0])
	g.ell(x - roundi(r * 0.3), y - roundi(ry * 0.4), maxi(1, roundi(r * 0.45)), maxi(1, roundi(ry * 0.4)), p[2])
	g.px(x - roundi(r * 0.5), y - roundi(ry * 0.6), maxi(1, roundi(r * 0.3)), 1, p[3])

static func ore_rocks(g: Pix, bx: int, by: int, h: Callable) -> void:
	for s in 3:
		var x := bx + 6 + int(h.call(100 + s) * 20)
		var y := by + 10 + int(h.call(110 + s) * 18)
		g.ell(x, y, 4, 3, "#5e5248"); g.ell(x - 1, y - 1, 3, 2, "#7a6e62")
		g.px(x - 2, y - 1, 2, 1, "#d07a2a"); g.px(x + 1, y, 1, 1, "#f0a040"); g.px(x, y - 2, 1, 1, "#b8642a")

static func peak(g: Pix, x: int, y: int, w: int, h: int, v: float, snow_frac: float, sea: int) -> void:
	var L := Color("#b8bec6") if sea == 3 else Color("#a8a196")
	var L2 := Color("#a4aab4") if sea == 3 else Color("#958e83")
	var R := Color("#7e848e") if sea == 3 else Color("#6e685f")
	var R2 := Color("#6c727c") if sea == 3 else Color("#5e5850")
	var O := Color("#3e3a34")
	var lw := 0.0
	var rw := 0.0
	var ridge := 0.0 # Zufallswege machen Umriss und Grat zackig
	var snow_end := snow_frac + (D.hash3(x, y, 3) - 0.5) * 0.1
	var layer := int(D.hash3(x, y, 11) * 5)
	for r in h:
		var t := float(r + 1) / h
		lw = clampf(lw + (D.hash3(x, y + r, 7) - 0.5) * 1.6, -3, 3)
		rw = clampf(rw + (D.hash3(x + 1, y + r, 8) - 0.5) * 1.6, -3, 3)
		ridge = clampf(ridge + (D.hash3(x + 2, y + r, 9) - 0.45) * 1.2, -4, 4)
		var half_l := maxi(1, roundi((w / 2.0) * t + lw * t))
		var half_r := maxi(1, roundi((w / 2.0) * t + rw * t))
		var rx := roundi(x + (v - 0.5) * 6 * t + ridge * t)
		var yy := y - h + r
		var xl := x - half_l
		var xr := x + half_r
		g.px(xl - 1, yy, xr - xl + 3, 1, O)
		g.px(xl, yy, rx - xl, 1, L)
		g.px(rx, yy, xr - rx + 1, 1, R)
		# Schichtung und Schatten
		if (r + layer) % 6 == 0:
			g.px(xl + 2, yy, maxi(0, roundi((rx - xl) * 0.5)), 1, L2); g.px(rx + 1, yy, maxi(0, roundi((xr - rx) * 0.6)), 1, R2)
		g.px(rx, yy, 1, 1, D.shade(L, 1.15))
		var jag := (D.hash3(x, yy, 5) - 0.5) * 0.08
		if t < snow_end + jag:
			g.px(xl, yy, rx - xl, 1, "#f4f8fc"); g.px(rx, yy, xr - rx + 1, 1, "#c8d4e2")
		elif t < snow_end + 0.06 and D.hash3(x, yy, 6) < 0.5:
			g.px(xl + roundi((rx - xl) * D.hash3(x, yy, 12)), yy, 3, 1, "#e4ecf4")
	for k in 5: # Felsrisse
		var t := 0.35 + D.hash3(x, y, 20 + k) * 0.55
		var half := (w / 2.0) * t
		var yy := roundi(y - h + t * h)
		var xx := roundi(x - half + 3 + D.hash3(x, y, 30 + k) * (half * 2 - 6))
		var ln := 3 + int(D.hash3(x, y, 40 + k) * 5)
		g.px(xx, yy, ln, 1, L2 if xx < x else R2); g.px(xx + 1, yy - 1, ln - 2, 1, D.shade(L, 1.1) if xx < x else R)

static func peaks(g: Pix, x: int, y: int, w: int, h: int, v: float, snow_frac: float, sea: int) -> void:
	if v > 0.45: # Nebengipfel dahinter
		peak(g, x + (11 if v > 0.72 else -11), y - 3, roundi(w * 0.6), roundi(h * 0.6), 1.0 - v, snow_frac * 0.6, sea)
	peak(g, x, y, w, h, v, snow_frac, sea)
