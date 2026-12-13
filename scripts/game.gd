extends Node
## Spielstand und Simulation (Autoload "Game").
## Welt erzeugen, bauen, Wirtschaft, Jahreszeiten, Nachbarreiche, Handel, Speichern.

signal log_msg(text: String, cls: String)
signal changed            # Vorräte, Bewohner usw. haben sich geändert
signal day_passed
signal tile_changed(x: int, y: int)
signal territory_changed  # Land oder Nebel hat sich verändert
signal world_reset

const N := D.N

# ---------- Welt (aus dem Seed reproduzierbar) ----------
var base := PackedByteArray()
var elev := PackedFloat32Array()
var chunk_noise: FastNoiseLite
var rnd_table := PackedFloat32Array()

# ---------- Spielstand ----------
var seed_n := 0
var day := 1
var t := 0.0
var speed := 1
var res := {}
var b: Array = []          # Gebäude: {t, x, y, on, lvl, res, st, h, why, miss}
var mod := PackedByteArray() # veränderte Felder (255 = unverändert)
var rev := PackedByteArray() # aufgedeckt
var own := PackedByteArray() # 0 frei, 1 du, 2.. fremde Reiche
var realms: Array = []
var last := {}
var happy := 50
var pop := 0
var cap := 0
var work_need := 0
var tax := 0.0
var cam := Vector2.ZERO
var zoom := 1.4
var intro := true

var occ := PackedInt32Array()  # Gebäude-Index + 1
var rocc := PackedByteArray()  # fremde Reiche: 1 Haus, 2 Burg, 3 Dorf

var _save_timer: SceneTreeTimer

# ---------- Hilfen ----------
func ter(i: int) -> int:
	var m := mod[i]
	return base[i] if m == 255 else m

func is_water(i: int) -> bool:
	return ter(i) <= D.SHALLOW

func season() -> int:
	return D.season_of(day)

func circle(cx: int, cy: int, r: int) -> PackedInt32Array:
	var out := PackedInt32Array()
	for dy in range(-r, r + 1):
		for dx in range(-r, r + 1):
			if dx * dx + dy * dy > r * r + r:
				continue
			var x := cx + dx
			var y := cy + dy
			if D.in_map(x, y):
				out.append(x + y * N)
	return out

func count_r(cx: int, cy: int, r: int, f: Callable) -> int:
	var n := 0
	var c := cx + cy * N
	for i in circle(cx, cy, r):
		if i != c:
			n += int(f.call(i))
	return n

func can_afford(cost: Dictionary) -> bool:
	for k in cost:
		if res[k] < cost[k]:
			return false
	return true

func pay(cost: Dictionary) -> void:
	for k in cost:
		res[k] -= cost[k]

func bname(bb: Dictionary) -> String:
	return D.HOUSE[bb.lvl].n if bb.t == "haus" else D.B[bb.t].n

func msg(text: String, cls := "") -> void:
	log_msg.emit(text, cls)

# ---------- Welt erzeugen ----------
func _noise(s: int, freq: float, octaves: int) -> FastNoiseLite:
	var n := FastNoiseLite.new()
	n.noise_type = FastNoiseLite.TYPE_VALUE
	n.seed = s
	n.frequency = freq
	if octaves > 1:
		n.fractal_type = FastNoiseLite.FRACTAL_FBM
		n.fractal_octaves = octaves
		n.fractal_lacunarity = 2.0
		n.fractal_gain = 0.5
	else:
		n.fractal_type = FastNoiseLite.FRACTAL_NONE
	return n

func _quant(arr: PackedFloat32Array, p: float) -> float:
	var s := arr.duplicate()
	s.sort()
	return s[int(p * (s.size() - 1))]

func gen_world(sd: int) -> void:
	base = PackedByteArray(); base.resize(N * N)
	elev = PackedFloat32Array(); elev.resize(N * N)
	var moist := PackedFloat32Array(); moist.resize(N * N)
	var rock := PackedFloat32Array(); rock.resize(N * N)
	var n_e := _noise(sd, 1.0 / 34.0, 5)
	var n_e2 := _noise(sd + 7, 1.0 / 10.0, 5)
	var n_m := _noise(sd + 99, 1.0 / 20.0, 5)
	var n_r := _noise(sd + 333, 1.0 / 26.0, 5)
	var n_r2 := _noise(sd + 444, 1.0 / 6.0, 5)
	var n_o := _noise(sd + 55, 1.0 / 3.5, 1)
	for y in N:
		for x in N:
			var nx := float(x) / N - 0.5
			var ny := float(y) / N - 0.5
			var d := sqrt(nx * nx + ny * ny) * 2.0
			var i := x + y * N
			elev[i] = (n_e.get_noise_2d(x, y) * 0.5 + 0.5) + 0.3 * (n_e2.get_noise_2d(x, y) * 0.5 + 0.5) - 0.55 * d * d
			moist[i] = n_m.get_noise_2d(x, y)
			# Gebirgszüge: gefaltetes Rauschen ergibt lange Grate
			rock[i] = (1.0 - absf(n_r.get_noise_2d(x, y))) * 0.8 + 0.2 * (n_r2.get_noise_2d(x, y) * 0.5 + 0.5)
	var e_deep := _quant(elev, 0.36)
	var e_shal := _quant(elev, 0.42)
	var e_sand := _quant(elev, 0.455)
	var land_m := PackedFloat32Array()
	var land_r := PackedFloat32Array()
	for i in N * N:
		if elev[i] >= e_sand:
			land_m.append(moist[i]); land_r.append(rock[i])
	var m_f := _quant(land_m, 0.6)
	var r_hill := _quant(land_r, 0.84)
	var r_mount := _quant(land_r, 0.935)
	var r_max := _quant(land_r, 1.0)
	for y in N:
		for x in N:
			var i := x + y * N
			var e := elev[i]
			var r := rock[i]
			var tt := D.GRASS
			if e < e_deep: tt = D.DEEP
			elif e < e_shal: tt = D.SHALLOW
			elif e < e_sand: tt = D.SAND
			elif r >= r_mount: tt = D.MOUNT
			elif r >= r_hill: tt = D.HILL
			elif moist[i] > m_f: tt = D.FOREST
			if tt == D.MOUNT and e < e_sand + 0.03: tt = D.HILL # keine Berge direkt am Strand
			if tt == D.HILL and n_o.get_noise_2d(x, y) * 0.5 + 0.5 > 0.68: tt = D.ORE
			if x < 2 or y < 2 or x >= N - 2 or y >= N - 2: tt = D.DEEP
			base[i] = tt
			elev[i] = (r - r_mount) / maxf(0.0001, r_max - r_mount) # > 0.45: Schnee auf Bergen
	chunk_noise = _noise(sd + 1234, 1.0, 1)
	rnd_table = PackedFloat32Array(); rnd_table.resize(256 * 256)
	for i in 256 * 256:
		rnd_table[i] = D.hash3(i & 255, i >> 8, sd)

func find_start() -> Vector2i:
	var best := -1e9
	var bx := N >> 1
	var by := N >> 1
	for y in range(20, N - 20, 2):
		for x in range(20, N - 20, 2):
			if base[x + y * N] != D.GRASS:
				continue
			var f := 0
			var w := 0
			var h := 0
			var land := 0
			var ore := 0
			for i in circle(x, y, 7):
				var tt := base[i]
				if tt == D.FOREST: f += 1
				elif tt <= D.SHALLOW: w += 1
				elif tt == D.HILL or tt == D.MOUNT: h += 1
				elif tt == D.ORE: ore += 1
				if tt >= D.SAND and tt != D.MOUNT: land += 1
			if land < 90:
				continue
			var ore_near := 0
			for k in 40:
				var a := k * 0.6
				var r := 6 + (k % 8)
				var ox := roundi(x + cos(a) * r)
				var oy := roundi(y + sin(a) * r)
				if D.in_map(ox, oy) and base[ox + oy * N] == D.ORE:
					ore_near = 1
					break
			var dc := Vector2(x - N / 2.0, y - N / 2.0).length()
			var score := mini(f, 25) + mini(w, 14) * 1.3 + mini(h, 10) * 1.5 + (6 if ore else 0) + ore_near * 10 - dc * 0.15
			if score > best:
				best = score
				bx = x
				by = y
	return Vector2i(bx, by)

# ---------- Neues Spiel / Laden ----------
func new_game(sd := -1) -> void:
	if sd < 0:
		sd = randi() % 1000000000
	seed_n = sd
	gen_world(sd)
	day = 1; t = 0.0; speed = 1
	res = {"gold": 60.0, "holz": 30.0, "bretter": 12.0, "stein": 16.0, "werkzeug": 3.0, "fisch": 12.0, "getreide": 0.0,
		"mehl": 0.0, "brot": 6.0, "erz": 0.0, "kohle": 0.0, "eisen": 0.0}
	b = []
	mod = PackedByteArray(); mod.resize(N * N); mod.fill(255)
	rev = PackedByteArray(); rev.resize(N * N)
	own = PackedByteArray(); own.resize(N * N)
	realms = []
	last = {}; happy = 50; pop = 0; cap = 0; work_need = 0; tax = 0.0; intro = true
	occ = PackedInt32Array(); occ.resize(N * N)
	rocc = PackedByteArray(); rocc.resize(N * N)
	var st := find_start()
	add_building("burg", st.x, st.y)
	# zwei Starthütten neben der Burg
	var huts := 0
	for d in [[-2, 1], [2, 1], [-1, 2], [1, 2], [-2, -1], [2, -1], [0, 2], [-3, 0], [3, 0]]:
		if huts >= 2:
			break
		if can_place("haus", st.x + d[0], st.y + d[1]) == "":
			var hb := add_building("haus", st.x + d[0], st.y + d[1])
			hb.res = 3
			huts += 1
	# Nachbarreiche
	var rng := RandomNumberGenerator.new()
	rng.seed = sd ^ 0x5bd1e995
	var presets := D.REALM_PRESETS.duplicate(true)
	for i in range(presets.size() - 1, 0, -1):
		var j := rng.randi_range(0, i)
		var tmp = presets[i]; presets[i] = presets[j]; presets[j] = tmp
	var centers := [Vector2i(st.x, st.y)]
	for p in presets:
		for tries in 600:
			var x := 8 + rng.randi_range(0, N - 17)
			var y := 8 + rng.randi_range(0, N - 17)
			if base[x + y * N] != D.GRASS:
				continue
			var too_close := false
			for k in centers.size():
				if Vector2(centers[k] - Vector2i(x, y)).length() < (40 if k == 0 else 32):
					too_close = true
					break
			if too_close:
				continue
			if count_r(x, y, 5, func(i): return base[i] >= D.SAND and base[i] != D.MOUNT) < 55:
				continue
			var goods := D.TRADE.duplicate()
			for i in range(goods.size() - 1, 0, -1):
				var j := rng.randi_range(0, i)
				var tmp = goods[i]; goods[i] = goods[j]; goods[j] = tmp
			var R := {"name": p.name, "ruler": p.ruler, "color": p.color, "cx": x, "cy": y, "r": 6, "maxR": 11 + rng.randi_range(0, 3),
				"villages": [], "houses": [], "met": false, "rel": 0, "sells": goods.slice(0, 3), "buys": goods.slice(3, 6), "req": null}
			realms.append(R)
			centers.append(Vector2i(x, y))
			var k := realms.size() - 1
			rocc[x + y * N] = 2
			claim(k + 2, x, y, R.r)
			for h in 8:
				add_realm_house(R, k, x, y, R.r)
			break
	cam = Vector2(st.x * D.T + D.T / 2.0, st.y * D.T + D.T / 2.0)
	zoom = 1.4
	sim_stats()
	world_reset.emit()
	territory_changed.emit()
	changed.emit()

func rebuild_occ() -> void:
	occ = PackedInt32Array(); occ.resize(N * N)
	for k in b.size():
		occ[b[k].x + b[k].y * N] = k + 1

func rebuild_rocc() -> void:
	rocc = PackedByteArray(); rocc.resize(N * N)
	for R in realms:
		rocc[R.cx + R.cy * N] = 2
		for v in R.villages:
			rocc[v[0] + v[1] * N] = 3
		for h in R.houses:
			rocc[h[0] + h[1] * N] = 1

func save() -> void:
	var data := {
		"v": D.SAVE_VERSION, "seed": seed_n, "day": day, "t": t, "speed": speed, "res": res, "b": b, "realms": realms,
		"last": last, "happy": happy, "tax": tax, "cam": [cam.x, cam.y, zoom], "intro": intro,
		"mod": Marshalls.raw_to_base64(mod), "rev": Marshalls.raw_to_base64(rev), "own": Marshalls.raw_to_base64(own),
	}
	var f := FileAccess.open(D.SAVE_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(data))

func save_soon() -> void:
	if _save_timer and _save_timer.time_left > 0:
		return
	_save_timer = get_tree().create_timer(0.4)
	_save_timer.timeout.connect(save)

func load_game() -> bool:
	if not FileAccess.file_exists(D.SAVE_PATH):
		return false
	var f := FileAccess.open(D.SAVE_PATH, FileAccess.READ)
	if not f:
		return false
	var o = JSON.parse_string(f.get_as_text())
	if typeof(o) != TYPE_DICTIONARY or int(o.get("v", 0)) != D.SAVE_VERSION:
		return false
	seed_n = int(o.seed)
	gen_world(seed_n)
	day = int(o.day); t = float(o.t); speed = int(o.speed)
	res = {}
	for k in D.GOODS:
		res[k] = float(o.res.get(k, 0))
	b = []
	for q in o.b:
		var bb := {"t": q.t, "x": int(q.x), "y": int(q.y), "on": bool(q.on), "lvl": int(q.lvl), "res": int(q.res), "st": q.get("st", ""), "h": int(q.get("h", 50))}
		if q.get("why") is Dictionary:
			var w := {}
			for k in q.why:
				w[k] = int(q.why[k])
			bb.why = w
		if q.get("miss"):
			bb.miss = q.miss
		b.append(bb)
	realms = []
	for q in o.realms:
		var R := {"name": q.name, "ruler": q.ruler, "color": q.color, "cx": int(q.cx), "cy": int(q.cy), "r": int(q.r), "maxR": int(q.maxR),
			"villages": [], "houses": [], "met": bool(q.met), "rel": int(q.rel), "sells": q.sells, "buys": q.buys, "req": null}
		for v in q.villages:
			R.villages.append([int(v[0]), int(v[1]), int(v[2])])
		for h in q.houses:
			R.houses.append([int(h[0]), int(h[1]), int(h[2])])
		if q.req is Dictionary:
			R.req = {"g": q.req.g, "n": int(q.req.n), "until": int(q.req.until), "reward": int(q.req.reward)}
		realms.append(R)
	last = o.get("last", {})
	happy = int(o.get("happy", 50)); tax = float(o.get("tax", 0))
	cam = Vector2(o.cam[0], o.cam[1]); zoom = clampf(float(o.cam[2]), 0.4, 3.5)
	intro = bool(o.get("intro", false))
	mod = Marshalls.base64_to_raw(o.mod)
	rev = Marshalls.base64_to_raw(o.rev)
	own = Marshalls.base64_to_raw(o.own)
	if mod.size() != N * N or rev.size() != N * N or own.size() != N * N:
		return false
	rebuild_occ(); rebuild_rocc()
	sim_stats()
	world_reset.emit()
	territory_changed.emit()
	changed.emit()
	return true

# ---------- Land, Nebel, Reiche ----------
func reveal(cx: int, cy: int, r: int) -> void:
	var any := false
	for i in circle(cx, cy, r):
		if rev[i]:
			continue
		rev[i] = 1
		any = true
		if own[i] >= 2:
			meet(own[i] - 2)
	if any:
		territory_changed.emit()

func claim(id: int, cx: int, cy: int, r: int) -> void:
	for i in circle(cx, cy, r):
		if own[i]:
			continue
		own[i] = id
		if id >= 2 and rev[i]:
			meet(id - 2)
	territory_changed.emit()

func meet(k: int) -> void:
	if k < 0 or k >= realms.size():
		return
	var R: Dictionary = realms[k]
	if R.met:
		return
	R.met = true
	R.rel = 10
	msg("{crown} Du hast %s entdeckt. %s grüßt dich." % [R.name, R.ruler], "good")
	changed.emit()

func add_realm_house(R: Dictionary, k: int, cx: int, cy: int, r: int) -> void:
	for tries in 30:
		var a := randf() * TAU
		var d := 1.0 + randf() * maxf(1.0, r - 1.5)
		var x := roundi(cx + cos(a) * d)
		var y := roundi(cy + sin(a) * d)
		if not D.in_map(x, y):
			continue
		var i := x + y * N
		if own[i] != k + 2 or rocc[i]:
			continue
		var tt := base[i]
		if tt != D.GRASS and tt != D.SAND and tt != D.HILL:
			continue
		R.houses.append([x, y, 1 if randf() < 0.3 and tt == D.GRASS else 0])
		rocc[i] = 1
		tile_changed.emit(x, y)
		return

func realms_day() -> void:
	for k in realms.size():
		var R: Dictionary = realms[k]
		if day % 3 == k % 3 and R.r < R.maxR:
			R.r += 1
			claim(k + 2, R.cx, R.cy, R.r)
		for v in R.villages:
			if v[2] < 5 and day % 4 == k % 4:
				v[2] += 1
				claim(k + 2, v[0], v[1], v[2])
		if day % 2 == k % 2 and R.houses.size() < 45:
			var spots: Array = [[R.cx, R.cy, R.r]] + R.villages
			var s: Array = spots.pick_random()
			add_realm_house(R, k, s[0], s[1], s[2])
		if day > 12 and R.villages.size() < 2 and randf() < 0.04:
			for tries in 40:
				var a := randf() * TAU
				var d := 12.0 + randf() * 8.0
				var x := roundi(R.cx + cos(a) * d)
				var y := roundi(R.cy + sin(a) * d)
				if not D.in_map(x, y) or base[x + y * N] != D.GRASS:
					continue
				var o := own[x + y * N]
				if (o and o != k + 2) or rocc[x + y * N]:
					continue
				R.villages.append([x, y, 3])
				rocc[x + y * N] = 3
				tile_changed.emit(x, y)
				claim(k + 2, x, y, 3)
				if R.met:
					msg("%s gründet ein neues Dorf." % R.name, "info")
				break
		if not R.met:
			continue
		# Anfragen
		if R.req is Dictionary and day > R.req.until:
			R.rel = maxi(-50, R.rel - 5)
			msg("%s ist enttäuscht: Die Lieferung kam nicht." % R.ruler, "bad")
			R.req = null
		if not (R.req is Dictionary) and randf() < 0.07:
			var g: String = R.buys.pick_random()
			var n := 5 + randi_range(0, 3) * 5
			R.req = {"g": g, "n": n, "until": day + 8, "reward": roundi(n * D.GOODS[g].p * 1.6)}
			msg("{scroll} %s bittet um %d %s." % [R.ruler, n, D.GOODS[g].n], "info")

func has_request() -> bool:
	for R in realms:
		if R.met and R.req is Dictionary:
			return true
	return false

# ---------- Bauen ----------
func can_place(tt: String, x: int, y: int) -> String:
	if not D.in_map(x, y): return "Außerhalb der Welt"
	var i := x + y * N
	if not rev[i]: return "Noch unerforscht"
	if tt == "abriss":
		return "" if occ[i] and b[occ[i] - 1].t != "burg" else "Hier gibt es nichts abzureißen"
	if own[i] != 1: return "Gehört einem anderen Reich" if own[i] else "Nicht dein Land – baue einen Wachturm"
	if occ[i]: return "Hier steht schon etwas"
	var g := ter(i)
	if g <= D.SHALLOW: return "Das ist Wasser"
	if g == D.MOUNT: return "Zu steil zum Bauen"
	if tt == "mine": return "" if g == D.ORE else "Nur auf Erzadern (rostbraune Hügel)"
	if g == D.ORE: return "Erzader: hier passt nur eine Mine"
	if tt == "farm" or tt == "wald": return "" if g == D.GRASS else "Nur auf Wiese"
	if tt == "fischer" and not count_r(x, y, 2, is_water): return "Kein Wasser in der Nähe"
	if tt == "steinbruch" and not count_r(x, y, 2, _is_rock): return "Keine Felsen in der Nähe"
	return ""

func _is_rock(j: int) -> bool:
	var k := ter(j)
	return k == D.HILL or k == D.ORE or k == D.MOUNT

func yield_of(tt: String, x: int, y: int, sea := -1) -> int:
	if sea < 0:
		sea = season()
	match tt:
		"holzfaeller":
			return mini(3, int(count_r(x, y, 3, func(i): return ter(i) == D.FOREST) / 4))
		"steinbruch":
			var n := count_r(x, y, 2, func(i):
				var g := ter(i)
				return 2 if g == D.MOUNT else (1 if g == D.HILL or g == D.ORE else 0))
			return clampi(int(n / 3), 1, 3) if n else 0
		"fischer":
			var n := count_r(x, y, 2, is_water)
			var v := clampi(int(n / 4), 1, 3) if n else 0
			return roundi(v * D.SEASONS[sea].fish)
		"farm":
			return roundi(mini(4, int(count_r(x, y, 2, func(i): return ter(i) == D.GRASS and not occ[i]) / 3)) * D.SEASONS[sea].farm)
		"mine":
			return 2
	return 0

## Text zur Produktion; {ware} wird in der Oberfläche zum Symbol
func prod_text(tt: String, x := -1, y := -1) -> String:
	var d: Dictionary = D.B[tt]
	if d.has("good"):
		if x < 0:
			return ""
		var y0 := yield_of(tt, x, y)
		if tt == "farm" and season() == 3:
			var ys := yield_of(tt, x, y, 1)
			return "{winter} ruht im Winter (Sommer: +%d {getreide} am Tag)" % ys if ys else "[color=#ff8a7a]kein Ertrag hier[/color]"
		return "+%d {%s} am Tag" % [y0, d.good] if y0 else "[color=#ff8a7a]kein Ertrag hier[/color]"
	if d.has("in"):
		var a := []
		for k in d.in:
			a.append("%d{%s}" % [d.in[k], k])
		var o := []
		for k in d.out:
			o.append("%d{%s}" % [d.out[k], k])
		if o.size():
			return "%s → %s am Tag" % [" + ".join(a), " + ".join(o)]
		return "verbraucht %s am Tag" % " + ".join(a)
	return ""

func set_tile(i: int, tt: int) -> void:
	mod[i] = tt
	tile_changed.emit(i % N, i / N)

func add_building(tt: String, x: int, y: int) -> Dictionary:
	var i := x + y * N
	if ter(i) == D.FOREST:
		set_tile(i, D.GRASS)
	var bb := {"t": tt, "x": x, "y": y, "on": true, "lvl": 0, "res": 0, "st": "", "h": 50}
	b.append(bb)
	occ[i] = b.size()
	tile_changed.emit(x, y)
	var d: Dictionary = D.B[tt]
	if d.has("terr"):
		claim(1, x, y, d.terr)
		reveal(x, y, d.see)
	return bb

func remove_building(bb: Dictionary) -> void:
	var k := b.find(bb)
	if k < 0 or bb.t == "burg":
		return
	var d: Dictionary = D.B[bb.t]
	for g in d.cost:
		res[g] += floori(d.cost[g] / 2.0)
	b.remove_at(k)
	rebuild_occ()
	tile_changed.emit(bb.x, bb.y)
	sim_stats()
	changed.emit()

## Baut und gibt {ok, msg} zurück
func try_build(tt: String, x: int, y: int) -> Dictionary:
	var d: Dictionary = D.B[tt]
	var why := can_place(tt, x, y)
	if why != "":
		return {"ok": false, "msg": "[b]%s[/b]: [color=#ff8a7a]%s[/color]" % [d.n, why]}
	var msg := ""
	if tt == "abriss":
		var bb: Dictionary = b[occ[x + y * N] - 1]
		var nm := bname(bb)
		remove_building(bb)
		msg = "[b]%s[/b] abgerissen." % nm
	else:
		if not can_afford(d.cost):
			return {"ok": false, "msg": "[b]%s[/b]: [color=#ff8a7a]Nicht genug Rohstoffe (%s)[/color]" % [d.n, D.cost_text(d.cost)]}
		pay(d.cost)
		if tt == "wald":
			set_tile(x + y * N, D.FOREST)
		else:
			add_building(tt, x, y)
		if not d.get("quick", false):
			msg("%s gebaut." % d.n, "good")
		else:
			msg = "[b]%s[/b] · %s – tippe weiter, um mehr zu bauen." % [d.n, D.cost_text(d.cost)]
	sim_stats()
	changed.emit()
	save_soon()
	return {"ok": true, "msg": msg}

# ---------- Simulation: ein Tag ----------
func sim_stats() -> void:
	var p := 0
	var c := 0
	var need := 0
	for bb in b:
		if bb.t == "haus":
			p += bb.res
			c += D.HOUSE[bb.lvl].cap
		elif bb.on:
			need += D.B[bb.t].w
	pop = p; cap = c; work_need = need

func sim_day() -> void:
	var r := res
	var before := res.duplicate()
	day += 1
	var sea := season()
	if sea != D.season_of(day - 1):
		msg("{%s} %s" % [D.SEASONS[sea].i, D.SEASONS[sea].msg], "bad" if sea == 3 else "info")
		if sea == 0:
			msg("Jahr %d deines Reiches beginnt." % D.year_of(day), "good")
	elif sea == 2 and (day - 1) % D.SEASON_DAYS == D.SEASON_DAYS - 1:
		msg("{autumn} Der Winter naht. Lagere Holz, Fisch und Brot ein!", "info")
	sim_stats()
	# Arbeiter verteilen (in Bau-Reihenfolge)
	var free := pop
	for bb in b:
		var w: int = D.B[bb.t].w
		if not w:
			bb.st = "ok"
			continue
		if not bb.on:
			bb.st = "paused"
			continue
		if free >= w:
			free -= w
			bb.st = "ok"
		else:
			bb.st = "noworker"
	# Produktion
	for tt in D.ORDER:
		var d: Dictionary = D.B[tt]
		for bb in b:
			if bb.t != tt or bb.st != "ok":
				continue
			if tt == "farm" and sea == 3:
				bb.st = "winter"
				continue
			if d.has("good"):
				var y := yield_of(tt, bb.x, bb.y)
				if y <= 0:
					bb.st = "noyield"
					continue
				r[d.good] += y
			elif d.has("in"):
				var miss := ""
				for k in d.in:
					if r[k] < d.in[k]:
						miss = k
						break
				if miss != "":
					bb.st = "noinput"
					bb.miss = miss
					continue
				for k in d.in:
					r[k] -= d.in[k]
				for k in d.out:
					r[k] += d.out[k]
	# Essen: jede Person isst 0,2 am Tag, am liebsten abwechslungsreich
	var need := pop * 0.2
	var fish := minf(r.fisch, need / 2)
	var bread := minf(r.brot, need / 2)
	fish = minf(r.fisch, fish + (need / 2 - bread))
	bread = minf(r.brot, bread + (need - fish - bread))
	r.fisch -= fish
	r.brot -= bread
	var food_ratio := (fish + bread) / need if need > 0 else 1.0
	var variety := need > 0 and fish >= need * 0.25 and bread >= need * 0.25
	# Heizen im Winter: 0,1 Holz pro Person und Tag
	var warm := 1.0
	if sea == 3 and pop > 0:
		var need_w := pop * 0.1
		var take := minf(r.holz, need_w)
		r.holz -= take
		warm = take / need_w
		if warm < 0.75:
			msg("{cold} Deinen Bewohnern ist kalt! Sie brauchen Holz zum Heizen.", "bad")
	# Zufriedenheit, Wachstum, Steuern
	var tx := 0.0
	var hsum := 0.0
	var hn := 0.0
	for h in b:
		if h.t != "haus":
			continue
		var beauty := 0
		var serv := 0
		for o in b:
			var dd: int = (o.x - h.x) * (o.x - h.x) + (o.y - h.y) * (o.y - h.y)
			if dd <= 9 and D.B[o.t].has("beauty"):
				beauty += D.B[o.t].beauty
			if dd <= 49 and o.st == "ok":
				if o.t == "kirche": serv += 12
				elif o.t == "taverne": serv += 10
				elif o.t == "markt": serv += 5
		h.why = {"food": roundi(food_ratio * 35), "variety": 10 if variety else 0, "beauty": mini(beauty, 20), "serv": mini(serv, 25), "cold": roundi((1 - warm) * 25)}
		h.h = clampi(roundi(20 + h.why.food + h.why.variety + h.why.beauty + h.why.serv - h.why.cold), 0, 100)
		var c: int = D.HOUSE[h.lvl].cap
		if h.h >= 40 and food_ratio >= 0.75 and h.res < c:
			h.res = mini(c, h.res + (2 if h.h >= 70 else 1))
		elif (h.h < 25 or food_ratio < 0.3) and h.res > 0:
			h.res -= 1
		tx += h.res * D.HOUSE[h.lvl].tax * h.h / 100.0
		hsum += h.h * maxi(1, h.res)
		hn += maxi(1, h.res)
	r.gold += tx
	tax = tx
	happy = roundi(hsum / hn) if hn else 0
	if need > 0 and food_ratio < 0.75:
		msg("{hunger} Deine Bewohner hungern! Baue Fischer oder Bäckereien.", "bad")
	realms_day()
	sim_stats()
	last = {}
	for k in D.GOODS:
		last[k] = r[k] - before[k]
	day_passed.emit()
	changed.emit()
	save()

# ---------- Handel ----------
const LOT := 5

func has_market() -> bool:
	for bb in b:
		if bb.t == "markt" and bb.st != "noworker" and bb.st != "paused":
			return true
	return false

func buy_price(R: Dictionary, g: String) -> int:
	return ceili(D.GOODS[g].p * LOT * (1.35 - R.rel * 0.0035))

func sell_price(R: Dictionary, g: String) -> int:
	return maxi(1, floori(D.GOODS[g].p * LOT * (0.85 + R.rel * 0.003)))

func act_buy(k: int, g: String) -> void:
	var R: Dictionary = realms[k]
	var p := buy_price(R, g)
	if not has_market() or res.gold < p:
		return
	res.gold -= p; res[g] += LOT; R.rel = mini(100, R.rel + 1)
	changed.emit(); save_soon()

func act_sell(k: int, g: String) -> void:
	var R: Dictionary = realms[k]
	var p := sell_price(R, g)
	if not has_market() or res[g] < LOT:
		return
	res[g] -= LOT; res.gold += p; R.rel = mini(100, R.rel + 1)
	changed.emit(); save_soon()

func act_gift(k: int) -> void:
	var R: Dictionary = realms[k]
	if res.gold < 25:
		return
	res.gold -= 25; R.rel = mini(100, R.rel + 6)
	msg("%s freut sich über dein Geschenk." % R.ruler, "good")
	changed.emit(); save_soon()

func act_deliver(k: int) -> void:
	var R: Dictionary = realms[k]
	var q = R.req
	if not (q is Dictionary) or res[q.g] < q.n:
		return
	res[q.g] -= q.n; res.gold += q.reward; R.rel = mini(100, R.rel + 10); R.req = null
	msg("%s dankt dir: +%d {gold}" % [R.ruler, q.reward], "good")
	changed.emit(); save_soon()

func act_scout(x: int, y: int) -> void:
	if res.gold < D.SCOUT_COST:
		return
	res.gold -= D.SCOUT_COST
	reveal(x, y, 7)
	msg("{scout} Deine Späher kehren mit neuen Karten zurück.", "good")
	changed.emit(); save_soon()

func act_pause(bb: Dictionary) -> void:
	bb.on = not bb.on
	bb.st = "" if bb.on else "paused"
	sim_stats(); changed.emit(); save_soon()

func act_upgrade(bb: Dictionary) -> void:
	if bb.lvl + 1 >= D.HOUSE.size():
		return
	var nx: Dictionary = D.HOUSE[bb.lvl + 1]
	if not can_afford(nx.cost):
		return
	pay(nx.cost)
	bb.lvl += 1
	msg("Ein Haus wurde zum %s ausgebaut." % nx.n, "good")
	tile_changed.emit(bb.x, bb.y)
	sim_stats(); changed.emit(); save_soon()

func burg() -> Dictionary:
	for bb in b:
		if bb.t == "burg":
			return bb
	return {}

# ---------- Daten für ein Kartenstück (Kopie, damit ein Thread damit zeichnen kann) ----------
func chunk_job(cx: int, cy: int, sea: int) -> Dictionary:
	var RW := Terrain.RW
	var trr := PackedByteArray(); trr.resize(RW * RW)
	var fr := PackedByteArray(); fr.resize(RW * RW)
	var el := PackedFloat32Array(); el.resize(RW * RW)
	var x0 := cx * D.CH - 3
	var y0 := cy * D.CH - 3
	for ly in RW:
		for lx in RW:
			var x := x0 + lx
			var y := y0 + ly
			var li := lx + ly * RW
			var inside := D.in_map(x, y)
			var i := clampi(x, 0, N - 1) + clampi(y, 0, N - 1) * N
			trr[li] = ter(i)
			el[li] = elev[i]
			fr[li] = (0 if occ[i] or rocc[i] else 1) if inside else 2
	return {"cx": cx, "cy": cy, "sea": sea, "seed": seed_n, "ter": trr, "free": fr, "elev": el, "noise": chunk_noise, "rnd": rnd_table}

func low_job(cx: int, cy: int) -> PackedByteArray:
	var out := PackedByteArray(); out.resize(D.CH * D.CH)
	for y in D.CH:
		for x in D.CH:
			out[x + y * D.CH] = ter(cx * D.CH + x + (cy * D.CH + y) * N)
	return out
