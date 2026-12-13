extends Node2D
## Die Spielwelt: Kamera, Gelände-Stücke, Gebäude, Grenzen, Nebel, Dorfbewohner,
## Rauch, Wetter und die Eingabe (ziehen, zoomen, tippen).

const N := D.N
const T := D.T
const MAX_CHUNKS := 140
const MAX_TASKS := 3

var ui # Verweis auf die Oberfläche (ui.gd)

var camera := Camera2D.new()
var chunk_layer := Node2D.new()
var sparkle_layer := Node2D.new()
var border_layer := Node2D.new()
var valid_layer := Node2D.new()
var item_layer := Node2D.new()
var fog_layer := Node2D.new()
var sel_layer := Node2D.new()
var weather := Node2D.new()

# Kartenstücke
var chunks := {}      # Vector2i -> ImageTexture
var chunk_used := {}  # Vector2i -> Bildnummer der letzten Nutzung
var chunk_dirty := {} # Vector2i -> true (neu zeichnen, altes Bild bleibt bis dahin sichtbar)
var chunk_gen := {}   # Vector2i -> Zähler, verwirft veraltete Ergebnisse
var low := {}         # grobe Vorschau
var tasks := {}       # Vector2i -> Task-ID
var done: Array = []
var mutex := Mutex.new()
var chunk_sea := -1
var world_gen := 0
var frame_no := 0

var fog_tex: ImageTexture
var fog_dirty := true
var valid := PackedByteArray()
var mode := {}        # Baumodus: {t, sel}
var inspect = null    # Vector2i des angetippten Gebäudes
var particles: Array = []
var flakes: Array = []
var sparkles: Array = []
var sparkle_key := ""
var now_ms := 0.0

# Eingabe
var touches := {}
var drag = null
var pinch = null

# Dorfbewohner
var walkers: Array = []
var spawn_t := 0.0
var path_seen := PackedInt32Array()
var path_prev := PackedInt32Array()
var path_gen := 0
const TUNICS := ["#b5452f", "#3f6fd8", "#5a8a3a", "#a8762a", "#7a4a8a", "#c8b89a", "#4a8a8a"]
const SKIN := ["#f0c090", "#d8a070", "#a87048", "#f4d0b0"]
const HAIR := ["#3a2a1a", "#5a3a22", "#c8a050", "#2a2a2a", "#8a4a2a"]
const GOOD_COL := {"holz": "#8a5a2a", "bretter": "#d9a860", "stein": "#a9a49a", "fisch": "#7ab0d0", "getreide": "#e8c860", "mehl": "#f0ece0",
	"brot": "#c88a40", "erz": "#b8642a", "kohle": "#2a2a2a", "eisen": "#7a7f8a", "werkzeug": "#5a5a60"}

func _ready() -> void:
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	for l in [chunk_layer, sparkle_layer, border_layer, valid_layer, item_layer, fog_layer, sel_layer]:
		add_child(l)
	fog_layer.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	add_child(camera)
	camera.make_current()
	var wl := CanvasLayer.new()
	wl.layer = 1
	add_child(wl)
	wl.add_child(weather)
	chunk_layer.draw.connect(_draw_chunks)
	sparkle_layer.draw.connect(_draw_sparkles)
	border_layer.draw.connect(_draw_borders)
	valid_layer.draw.connect(_draw_valid)
	item_layer.draw.connect(_draw_items)
	fog_layer.draw.connect(_draw_fog)
	sel_layer.draw.connect(_draw_sel)
	weather.draw.connect(_draw_weather)
	path_seen.resize(N * N)
	path_prev.resize(N * N)
	Game.tile_changed.connect(invalidate_tile)
	Game.territory_changed.connect(func(): fog_dirty = true; border_layer.queue_redraw())
	Game.world_reset.connect(_on_reset)
	Game.changed.connect(func(): compute_valid())

func _exit_tree() -> void:
	# laufende Zeichen-Threads sauber beenden
	for k in tasks:
		WorkerThreadPool.wait_for_task_completion(tasks[k])
	tasks.clear()

func _on_reset() -> void:
	world_gen += 1
	chunks.clear(); chunk_used.clear(); chunk_dirty.clear(); low.clear()
	walkers.clear(); particles.clear()
	mode = {}; inspect = null; valid = PackedByteArray()
	fog_dirty = true
	border_layer.queue_redraw()
	valid_layer.queue_redraw()

# ---------- Kamera ----------
func vsize() -> Vector2:
	return get_viewport_rect().size

func clamp_cam() -> void:
	Game.zoom = clampf(Game.zoom, 0.4, 3.5)
	Game.cam.x = clampf(Game.cam.x, 0, N * T)
	Game.cam.y = clampf(Game.cam.y, 0, N * T)

func screen_to_world(p: Vector2) -> Vector2:
	return Game.cam + (p - vsize() / 2.0) / Game.zoom

func zoom_at(p: Vector2, z: float) -> void:
	var w := screen_to_world(p)
	Game.zoom = clampf(z, 0.4, 3.5)
	Game.cam = w - (p - vsize() / 2.0) / Game.zoom
	clamp_cam()

func look_at_tile(x: int, y: int) -> void:
	Game.cam = Vector2(x * T + T / 2.0, y * T + T / 2.0)
	clamp_cam()

# ---------- Hauptschleife ----------
func _process(delta: float) -> void:
	var dt := minf(100.0, delta * 1000.0)
	now_ms += dt
	frame_no += 1
	var paused: bool = ui != null and ui.is_blocking_time()
	if not paused and Game.speed > 0:
		Game.t += dt * Game.speed
		if Game.t >= D.DAY_MS:
			Game.t -= D.DAY_MS
			Game.sim_day()
	update_walkers(0.0 if paused else dt * Game.speed)
	camera.position = Game.cam
	camera.zoom = Vector2(Game.zoom, Game.zoom)
	_update_chunks()
	_update_sparkles()
	if fog_dirty:
		_update_fog()
	for p in particles:
		p.life -= dt * 0.0004
		p.y -= dt * 0.012
		p.x += p.vx * dt
	particles = particles.filter(func(p): return p.life > 0)
	if particles.size() > 200:
		particles = particles.slice(particles.size() - 200)
	_update_weather(dt)
	chunk_layer.queue_redraw()
	sparkle_layer.queue_redraw()
	item_layer.queue_redraw()
	sel_layer.queue_redraw()
	weather.queue_redraw()
	if ui:
		ui.set_daybar(Game.t / D.DAY_MS)

func view_tiles() -> Rect2i:
	var vs := vsize() / Game.zoom
	var left := Game.cam.x - vs.x / 2.0
	var top := Game.cam.y - vs.y / 2.0
	var x0 := clampi(floori(left / T) - 1, 0, N - 1)
	var x1 := clampi(floori((left + vs.x) / T) + 1, 0, N - 1)
	var y0 := clampi(floori(top / T) - 1, 0, N - 1)
	var y1 := clampi(floori((top + vs.y) / T) + 2, 0, N - 1)
	return Rect2i(x0, y0, x1 - x0 + 1, y1 - y0 + 1)

# ---------- Kartenstücke ----------
func invalidate_tile(x: int, y: int) -> void:
	for dy in range(-2, 3):
		for dx in range(-2, 3):
			var tx := x + dx
			var ty := y + dy
			if not D.in_map(tx, ty):
				continue
			var k := Vector2i(tx / D.CH, ty / D.CH)
			chunk_dirty[k] = true
			chunk_gen[k] = chunk_gen.get(k, 0) + 1
			low.erase(k)

func _visible_chunks() -> Array:
	var vs := vsize() / Game.zoom
	var left := Game.cam.x - vs.x / 2.0
	var top := Game.cam.y - vs.y / 2.0
	var nc := N / D.CH
	var c0x := clampi(floori(left / D.CHPX), 0, nc - 1)
	var c1x := clampi(floori((left + vs.x) / D.CHPX), 0, nc - 1)
	var c0y := clampi(floori(top / D.CHPX), 0, nc - 1)
	var c1y := clampi(floori((top + vs.y) / D.CHPX), 0, nc - 1)
	var out := []
	for cy in range(c0y, c1y + 1):
		for cx in range(c0x, c1x + 1):
			out.append(Vector2i(cx, cy))
	return out

func _render_task(key: Vector2i, job: Dictionary, gen: int, wg: int) -> void:
	var img := Terrain.render_chunk(job)
	mutex.lock()
	done.append([key, img, gen, job.sea, wg])
	mutex.unlock()

func _update_chunks() -> void:
	var sea := Game.season()
	if sea != chunk_sea:
		chunk_sea = sea
		for k in chunks.keys():
			chunk_dirty[k] = true
			chunk_gen[k] = chunk_gen.get(k, 0) + 1
		low.clear()
	# fertige Stücke übernehmen
	for k in tasks.keys():
		if WorkerThreadPool.is_task_completed(tasks[k]):
			WorkerThreadPool.wait_for_task_completion(tasks[k])
			tasks.erase(k)
	mutex.lock()
	var got := done
	done = []
	mutex.unlock()
	for r in got:
		if r[2] != chunk_gen.get(r[0], 0) or r[3] != chunk_sea or r[4] != world_gen:
			continue
		chunks[r[0]] = ImageTexture.create_from_image(r[1])
		chunk_dirty.erase(r[0])
	# sichtbare Stücke anfordern, die mittleren zuerst
	var vis := _visible_chunks()
	var center := Vector2(Game.cam / D.CHPX)
	vis.sort_custom(func(a, b): return Vector2(a).distance_squared_to(center) < Vector2(b).distance_squared_to(center))
	for k in vis:
		chunk_used[k] = frame_no
		if tasks.size() >= MAX_TASKS:
			break
		if tasks.has(k) or (chunks.has(k) and not chunk_dirty.has(k)):
			continue
		var job := Game.chunk_job(k.x, k.y, chunk_sea)
		tasks[k] = WorkerThreadPool.add_task(_render_task.bind(k, job, chunk_gen.get(k, 0), world_gen))
	# alte Stücke vergessen
	if chunks.size() > MAX_CHUNKS:
		var keys := chunks.keys()
		keys.sort_custom(func(a, b): return chunk_used.get(a, 0) < chunk_used.get(b, 0))
		for i in chunks.size() - MAX_CHUNKS:
			chunks.erase(keys[i])
			chunk_dirty.erase(keys[i])

func _draw_chunks() -> void:
	for k in _visible_chunks():
		var r := Rect2(k.x * D.CHPX, k.y * D.CHPX, D.CHPX, D.CHPX)
		if chunks.has(k):
			chunk_layer.draw_texture_rect(chunks[k], r, false)
		else:
			if not low.has(k):
				low[k] = ImageTexture.create_from_image(Terrain.low_chunk(Game.low_job(k.x, k.y), chunk_sea))
			chunk_layer.draw_texture_rect(low[k], r, false)

# ---------- Wellen und Glitzern ----------
func _update_sparkles() -> void:
	var vt := view_tiles()
	var ph := floori(now_ms / 900.0)
	var key := "%d,%s,%d" % [ph, vt, Game.season()]
	if key == sparkle_key:
		return
	sparkle_key = key
	sparkles.clear()
	if Game.season() == 3 or vt.size.x * vt.size.y > 9000:
		return
	for y in range(vt.position.y, vt.end.y):
		for x in range(vt.position.x, vt.end.x):
			if Game.ter(x + y * N) > D.SHALLOW:
				continue
			var hv := D.hash3(x, y, ph)
			if hv < 0.12:
				var wx := x * T + 4 + int(D.hash3(x, y, ph + 1) * 20)
				var wy := y * T + 6 + int(D.hash3(x, y, ph + 2) * 20)
				sparkles.append([wx, wy, hv < 0.04])

func _draw_sparkles() -> void:
	var c1 := Color("#e8f4fc")
	var c2 := Color(0.78, 0.9, 0.98, 0.55)
	for s in sparkles:
		var c := c1 if s[2] else c2
		sparkle_layer.draw_rect(Rect2(s[0], s[1], 5, 1), c)
		sparkle_layer.draw_rect(Rect2(s[0] + 1, s[1] - 1, 2, 1), c)

# ---------- Landesgrenzen ----------
func owner_color(o: int) -> Color:
	if o == 1:
		return D.PLAYER_COLOR
	if o - 2 < Game.realms.size():
		return Color(Game.realms[o - 2].color)
	return Color("#888888")

func _draw_borders() -> void:
	if Game.own.size() != N * N:
		return
	var own := Game.own
	var rev := Game.rev
	var bw := 2.0
	for y in N:
		for x in N:
			var i := x + y * N
			var o := own[i]
			if not o or not rev[i]:
				continue
			var col := owner_color(o)
			var sx := x * T
			var sy := y * T
			border_layer.draw_rect(Rect2(sx, sy, T, T), Color(col, 0.07))
			var n := y > 0 and own[i - N] == o
			var s := y < N - 1 and own[i + N] == o
			var w := x > 0 and own[i - 1] == o
			var e := x < N - 1 and own[i + 1] == o
			if n and s and w and e:
				continue
			var c := Color(col, 0.85)
			for k in 4:
				if (k + x + y) % 2 != 0:
					continue
				if not n: border_layer.draw_rect(Rect2(sx + k * 8, sy, 8, bw), c)
				if not s: border_layer.draw_rect(Rect2(sx + k * 8, sy + T - bw, 8, bw), c)
				if not w: border_layer.draw_rect(Rect2(sx, sy + k * 8, bw, 8), c)
				if not e: border_layer.draw_rect(Rect2(sx + T - bw, sy + k * 8, bw, 8), c)

# ---------- Baumodus ----------
func compute_valid() -> void:
	if mode.is_empty():
		valid = PackedByteArray()
	else:
		var t: String = mode.t
		valid = PackedByteArray(); valid.resize(N * N)
		for i in N * N:
			if t == "abriss":
				if Game.occ[i] and Game.b[Game.occ[i] - 1].t != "burg":
					valid[i] = 1
				continue
			if Game.own[i] == 1 and not Game.occ[i] and Game.rev[i]:
				valid[i] = 1 if Game.can_place(t, i % N, i / N) == "" else 0
	valid_layer.queue_redraw()

func _draw_valid() -> void:
	if mode.is_empty() or valid.size() != N * N:
		return
	var c := Color(1, 0.35, 0.27, 0.28) if mode.t == "abriss" else Color(0.55, 1, 0.47, 0.25)
	for i in N * N:
		if valid[i]:
			valid_layer.draw_rect(Rect2((i % N) * T + 2, (i / N) * T + 2, T - 4, T - 4), c)

func enter_build(t: String) -> void:
	inspect = null
	mode = {"t": t, "sel": null}
	compute_valid()

func exit_build() -> void:
	mode = {}
	compute_valid()

# ---------- Gebäude, Reiche, Figuren ----------
func _type_at(x: int, y: int) -> String:
	if not D.in_map(x, y):
		return ""
	var o := Game.occ[x + y * N]
	return Game.b[o - 1].t if o else ""

func _mask_of(bx: int, by: int, t: String) -> int:
	return (1 if _type_at(bx, by - 1) == t else 0) | (2 if _type_at(bx + 1, by) == t else 0) \
		| (4 if _type_at(bx, by + 1) == t else 0) | (8 if _type_at(bx - 1, by) == t else 0)

func _draw_items() -> void:
	if Game.rev.size() != N * N:
		return
	var vt := view_tiles()
	var sea := Game.season()
	var L := item_layer
	var items := []
	for bb in Game.b:
		if not vt.has_point(Vector2i(bb.x, bb.y)):
			continue
		if bb.t == "strasse":
			L.draw_texture(Art.road_sprite(_mask_of(bb.x, bb.y, "strasse"), sea), Vector2(bb.x * T, bb.y * T - Art.OVER))
			continue
		items.append({"z": bb.y + 1.0, "y": bb.y, "b": bb, "x": bb.x, "spr": Art.wall_sprite(_mask_of(bb.x, bb.y, "mauer")) if bb.t == "mauer" else null})
	# fremde Reiche
	for k in Game.realms.size():
		var R: Dictionary = Game.realms[k]
		var col := Color(R.color)
		if _vis(vt, R.cx, R.cy):
			items.append({"z": R.cy + 1.0, "y": R.cy, "x": R.cx, "spr": Art.realm_sprite("burg", k, col)})
		for v in R.villages:
			if _vis(vt, v[0], v[1]):
				items.append({"z": v[1] + 1.0, "y": v[1], "x": v[0], "spr": Art.realm_sprite("turm", k, col)})
		for h in R.houses:
			if _vis(vt, h[0], h[1]):
				items.append({"z": h[1] + 1.0, "y": h[1], "x": h[0], "spr": Art.sprite_for("farm", 0, sea) if h[2] else Art.realm_sprite("haus", k, col)})
	# Dorfbewohner
	if Game.zoom >= 0.6:
		for w in walkers:
			var p := walker_pos(w)
			var tx := floori(p.x / T)
			var ty := floori(p.y / T)
			if not vt.has_point(Vector2i(tx, ty)) or not Game.rev[tx + ty * N]:
				continue
			items.append({"z": p.y / T, "w": w, "p": p})
	items.sort_custom(func(a, b): return a.z < b.z)
	for it in items:
		if it.has("w"):
			_draw_walker(it.w, it.p)
			continue
		var x: int = it.x
		var y: int = it.y
		var spr: ImageTexture = it.spr if it.spr != null else Art.sprite_for(it.b.t, it.b.lvl, sea)
		if spr == null:
			continue
		if sea == 3:
			spr = Art.snowy(spr)
		L.draw_texture(spr, Vector2(x * T, y * T - Art.OVER))
		if not it.has("b"):
			continue
		var bb: Dictionary = it.b
		if bb.t == "muehle":
			_draw_mill(x, y, now_ms / 600.0 if bb.st == "ok" else 0.4)
		# Rauch
		var sk: String = "haus%d" % bb.lvl if bb.t == "haus" else bb.t
		if Art.SMOKE.has(sk) and (bb.res > 0 if bb.t == "haus" else bb.st == "ok") and randf() < get_process_delta_time() * 1000.0 * 0.0025:
			var sm: Vector2 = Art.SMOKE[sk]
			particles.append({"x": x * T + sm.x, "y": y * T - Art.OVER + sm.y, "life": 1.0, "vx": (randf() - 0.3) * 0.008})
		if bb.st in ["noworker", "noinput", "noyield", "paused"]:
			_draw_bubble(x * T + 26, y * T - 12, bb.st)
	# Rauchpartikel
	for p in particles:
		var s: float = 2 + (1 - p.life) * 5
		L.draw_rect(Rect2(p.x - s / 2, p.y - s / 2, s, s), Color(0.894, 0.878, 0.847, maxf(0, p.life) * 0.55))

func _vis(vt: Rect2i, x: int, y: int) -> bool:
	return vt.has_point(Vector2i(x, y)) and Game.rev[x + y * N]

func _draw_mill(x: int, y: int, a: float) -> void:
	var L := item_layer
	var hub := Vector2(x * T, y * T - Art.OVER) + Art.MILL_HUB
	var cloth := Color("#eadfc6")
	var wood := Color("#8a5a2a")
	for k in 4:
		L.draw_set_transform(hub, a + (k + 1) * PI / 2.0, Vector2.ONE)
		L.draw_rect(Rect2(-1, -1, 18, 2), Art.OUT)
		L.draw_rect(Rect2(4, -1, 14, 6), Art.OUT)
		L.draw_rect(Rect2(5, 0, 12, 4), cloth)
		L.draw_rect(Rect2(0, -0.5, 17, 1), wood)
		L.draw_rect(Rect2(9, 0, 1, 4), wood)
		L.draw_rect(Rect2(13, 0, 1, 4), wood)
	L.draw_set_transform(Vector2.ZERO, 0, Vector2.ONE)
	L.draw_rect(Rect2(x * T + 15, y * T - Art.OVER + 16, 3, 3), Art.OUT)

const GLYPH := {
	"!": ["010", "010", "010", "000", "010"],
	"?": ["111", "001", "010", "000", "010"],
	"z": ["111", "001", "010", "100", "111"],
}

func _draw_bubble(bx: float, by: float, st: String) -> void:
	var L := item_layer
	var c := Color("#888888") if st == "paused" else (Color("#e0503a") if st == "noworker" else Color("#e0a03a"))
	L.draw_circle(Vector2(bx, by), 6.0, Art.OUT)
	L.draw_circle(Vector2(bx, by), 5.0, c)
	var g: Array = GLYPH["z" if st == "paused" else ("!" if st == "noworker" else "?")]
	for r in 5:
		for cc in 3:
			if g[r][cc] == "1":
				L.draw_rect(Rect2(bx - 1.5 + cc, by - 2.5 + r, 1, 1), Color.WHITE)

func _draw_walker(w: Dictionary, p: Vector2) -> void:
	var L := item_layer
	var dir := -1 if w.dir < 0 else 1
	var step := int(floor(w.dist * 7)) % 2
	var winter := Game.season() == 3
	var r := func(dx: float, dy: float, ww: float, hh: float, col: Color) -> void:
		L.draw_rect(Rect2(p.x + dx, p.y + dy, ww, hh), col)
	r.call(-4, -1, 8, 2, Color(0, 0, 0, 0.28))
	# Beine
	r.call(-3, -6, 3, 5 if step else 6, Art.OUT); r.call(1, -6, 3, 6 if step else 5, Art.OUT)
	r.call(-2, -6, 1, 4 if step else 5, Color("#4a3424")); r.call(2, -6, 1, 5 if step else 4, Color("#4a3424"))
	# Körper
	var tunic: Color = w.tunic
	r.call(-4, -14, 9, 9, Art.OUT); r.call(-3, -13, 7, 7, tunic); r.call(-3, -13, 2, 7, D.shade(tunic, 1.2)); r.call(-3, -8, 7, 1, D.shade(tunic, 0.6))
	r.call(3 if dir > 0 else -3, -12, 1, 4, w.skin)
	# Kopf
	r.call(-3, -20, 7, 7, Art.OUT); r.call(-2, -19, 5, 5, w.skin); r.call(-2, -19, 5, 2, w.hair); r.call(1 if dir > 0 else -1, -17, 1, 1, Color("#2a1d16"))
	if winter:
		r.call(-3, -21, 7, 3, Art.OUT); r.call(-2, -20, 5, 2, Color("#b5452f")); r.call(0, -22, 1, 1, Color("#f4ead5"))
	if w.carry != null:
		var sx := -7 if dir > 0 else 4
		var cc: Color = w.carry
		r.call(sx, -15, 5, 6, Art.OUT); r.call(sx + 1, -14, 3, 4, cc); r.call(sx + 1, -14, 3, 1, D.shade(cc, 1.3))

# ---------- Nebel ----------
func _update_fog() -> void:
	fog_dirty = false
	if Game.rev.size() != N * N:
		return
	var data := PackedByteArray(); data.resize(N * N * 4)
	for i in N * N:
		data[i * 4] = 14; data[i * 4 + 1] = 13; data[i * 4 + 2] = 26
		data[i * 4 + 3] = 0 if Game.rev[i] else 255
	var img := Image.create_from_data(N, N, false, Image.FORMAT_RGBA8, data)
	if fog_tex and fog_tex.get_size() == Vector2(N, N):
		fog_tex.update(img)
	else:
		fog_tex = ImageTexture.create_from_image(img)
	fog_layer.queue_redraw()

func _draw_fog() -> void:
	if fog_tex:
		fog_layer.draw_texture_rect(fog_tex, Rect2(0, 0, N * T, N * T), false)

# ---------- Auswahl ----------
func _draw_sel() -> void:
	var lw := maxf(1.5, 2.0 / Game.zoom)
	if not mode.is_empty() and mode.sel != null:
		var s: Vector2i = mode.sel
		var ok := Game.can_place(mode.t, s.x, s.y) == ""
		var sea := Game.season()
		var spr: Texture2D = null
		match mode.t:
			"mauer": spr = Art.wall_sprite(0)
			"strasse": spr = Art.road_sprite(0, sea)
			"abriss", "wald": spr = null
			_: spr = Art.sprite_for(mode.t, 0, sea)
		if spr and ok:
			sel_layer.draw_texture(spr, Vector2(s.x * T, s.y * T - Art.OVER), Color(1, 1, 1, 0.75 + 0.2 * sin(now_ms / 200.0)))
		sel_layer.draw_rect(Rect2(s.x * T, s.y * T, T, T), Color.WHITE if ok else Color("#ff5a46"), false, lw)
	if inspect != null:
		sel_layer.draw_rect(Rect2(inspect.x * T, inspect.y * T, T, T), Color("#ffd76a"), false, lw)

# ---------- Wetter ----------
func _update_weather(dt: float) -> void:
	var sea := Game.season()
	var vs := vsize()
	if sea != 3 and sea != 2:
		flakes.clear()
		return
	var want := 90 if sea == 3 else 16
	if flakes.size() and flakes[0].sea != sea:
		flakes.clear()
	var leaf := ["#d07a2a", "#b84a2a", "#d8b040"]
	while flakes.size() < want:
		flakes.append({"sea": sea, "x": randf() * vs.x, "y": randf() * vs.y, "s": 0.6 + randf() * 0.8, "p": randf() * 6.0,
			"c": Color.WHITE if sea == 3 else Color(leaf.pick_random())})
	var k := dt / 16.0
	for f in flakes:
		f.y += (0.7 if sea == 3 else 0.9) * f.s * k
		f.x += (sin(now_ms / 700.0 + f.p) * 0.5 + (0.6 if sea == 2 else 0.15)) * k
		if f.y > vs.y + 4:
			f.y = -4.0
			f.x = randf() * vs.x
		if f.x > vs.x + 4:
			f.x = -4.0

func _draw_weather() -> void:
	for f in flakes:
		var snow: bool = f.sea == 3
		var sz := roundf((2.0 if snow else 3.0) * f.s)
		weather.draw_rect(Rect2(roundf(f.x), roundf(f.y), sz, sz if snow else maxf(1, sz - 1)), Color(f.c, 0.85 if snow else 0.95))

# ---------- Eingabe ----------
func _unhandled_input(e: InputEvent) -> void:
	if ui == null:
		return
	if e is InputEventScreenTouch:
		if e.pressed:
			if touches.is_empty() and ui.blocks(e.position):
				return
			touches[e.index] = e.position
			if touches.size() == 1:
				drag = {"s": e.position, "c": Game.cam, "moved": false}
			elif touches.size() == 2:
				var ps := touches.values()
				pinch = {"d": maxf(1.0, ps[0].distance_to(ps[1])), "z": Game.zoom, "m": (ps[0] + ps[1]) / 2.0}
				if drag: drag.moved = true
		else:
			if not touches.has(e.index):
				return
			touches.erase(e.index)
			if touches.is_empty():
				if drag != null and not drag.moved and pinch == null:
					on_tap(e.position)
				drag = null
				pinch = null
				Game.save_soon()
			elif touches.size() == 1:
				pinch = null
				drag = {"s": touches.values()[0], "c": Game.cam, "moved": true}
	elif e is InputEventScreenDrag:
		if not touches.has(e.index):
			return
		touches[e.index] = e.position
		if pinch != null and touches.size() >= 2:
			var ps := touches.values()
			var d: float = ps[0].distance_to(ps[1])
			var m: Vector2 = (ps[0] + ps[1]) / 2.0
			Game.cam -= (m - pinch.m) / Game.zoom
			zoom_at(m, pinch.z * d / pinch.d)
			pinch.m = m
		elif drag != null:
			var dd: Vector2 = e.position - drag.s
			if absf(dd.x) + absf(dd.y) > 8:
				drag.moved = true
			if drag.moved:
				Game.cam = drag.c - dd / Game.zoom
				clamp_cam()
	elif e is InputEventMouseButton and e.pressed:
		if ui.blocks(e.position):
			return
		if e.button_index == MOUSE_BUTTON_WHEEL_UP:
			zoom_at(e.position, Game.zoom * 1.15)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			zoom_at(e.position, Game.zoom / 1.15)
	elif e is InputEventMagnifyGesture:
		zoom_at(e.position, Game.zoom * e.factor)
	elif e is InputEventPanGesture:
		Game.cam += e.delta * 8.0 / Game.zoom
		clamp_cam()

func on_tap(sp: Vector2) -> void:
	var w := screen_to_world(sp)
	var x := floori(w.x / T)
	var y := floori(w.y / T)
	if not D.in_map(x, y):
		return
	if not mode.is_empty():
		if D.B[mode.t].get("quick", false):
			var r := Game.try_build(mode.t, x, y)
			mode.sel = Vector2i(x, y)
			if r.msg != "":
				ui.bb_info(r.msg)
			return
		mode.sel = Vector2i(x, y)
		ui.show_sel()
		return
	# Dach eines Gebäudes darunter angetippt?
	var y_in := w.y / T - y
	if not Game.occ[x + y * N] and y + 1 < N and Game.occ[x + (y + 1) * N] and y_in > 0.5:
		y += 1
	var i := x + y * N
	if not Game.rev[i]:
		ui.open_sheet("scout", Vector2i(x, y))
		return
	if Game.occ[i]:
		inspect = Vector2i(x, y)
		ui.open_sheet("building", Game.b[Game.occ[i] - 1])
		return
	if Game.own[i] >= 2:
		var k := Game.own[i] - 2
		if Game.realms[k].met:
			ui.open_sheet("realm", k)
		return
	Game.msg("%s · %s" % [D.TER_NAME[Game.ter(i)], "dein Land" if Game.own[i] == 1 else "herrenlos"], "info")

# ---------- Dorfbewohner ----------
# Rein zur Ansicht: Bewohner laufen zur Arbeit, tragen Waren zur Burg oder gehen spazieren.
func _walkable(i: int, a: int, b: int) -> bool:
	if i == a or i == b:
		return true
	var t := Game.ter(i)
	if t <= D.SHALLOW or t == D.MOUNT:
		return false
	if Game.occ[i]:
		return Game.b[Game.occ[i] - 1].t == "strasse"
	return not Game.rocc[i]

func find_path(sx: int, sy: int, tx: int, ty: int):
	var a := sx + sy * N
	var b := tx + ty * N
	var R := 22
	path_gen += 1
	var q := PackedInt32Array([a])
	path_seen[a] = path_gen
	path_prev[a] = -1
	var h := 0
	while h < q.size():
		var i := q[h]
		h += 1
		if i == b:
			break
		var x := i % N
		var y := i / N
		for dy in range(-1, 2):
			for dx in range(-1, 2):
				if not dx and not dy:
					continue
				var nx := x + dx
				var ny := y + dy
				if not D.in_map(nx, ny) or absi(nx - sx) > R or absi(ny - sy) > R:
					continue
				var j := nx + ny * N
				if path_seen[j] == path_gen or not _walkable(j, a, b):
					continue
				if dx and dy and (not _walkable(nx + y * N, a, b) or not _walkable(x + ny * N, a, b)):
					continue # keine Ecken abschneiden
				path_seen[j] = path_gen
				path_prev[j] = i
				q.append(j)
	if path_seen[b] != path_gen:
		return null
	var path := PackedInt32Array()
	var i := b
	while i != -1:
		path.append(i)
		i = path_prev[i]
	path.reverse()
	return path

func _near_of(list: Array, x: int, y: int, r: int):
	var c := list.filter(func(q): return (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) <= r * r and (q.x != x or q.y != y))
	return c.pick_random() if c.size() else null

func _add_walker(fx: int, fy: int, tx: int, ty: int, o: Dictionary) -> void:
	var path = find_path(fx, fy, tx, ty)
	if path == null or path.size() < 3:
		return
	var w := {"path": path, "k": 0, "f": 0.0, "dist": 0.0, "ox": roundi((randf() - 0.5) * 12), "oy": roundi((randf() - 0.5) * 8),
		"skin": Color(SKIN.pick_random()), "hair": Color(HAIR.pick_random()), "carry": null, "realm": 0, "done": false, "dir": 0}
	w.merge(o, true)
	walkers.append(w)

func _spawn_walkers() -> void:
	var sea := Game.season()
	var want := mini(45, roundi(Game.pop * (0.3 if sea == 3 else 0.5)))
	var own_count := walkers.filter(func(w): return not w.realm).size()
	for tries in 3:
		if own_count >= want:
			break
		var houses := Game.b.filter(func(q): return q.t == "haus" and q.res > 0)
		var r := randf()
		var tunic := Color(TUNICS.pick_random())
		if r < 0.4 and houses.size(): # zur Arbeit
			var h: Dictionary = houses.pick_random()
			var w = _near_of(Game.b.filter(func(q): return D.B[q.t].w and q.st == "ok"), h.x, h.y, 18)
			if w: _add_walker(h.x, h.y, w.x, w.y, {"tunic": tunic})
		elif r < 0.75: # Waren ins Lager tragen
			var src := Game.b.filter(func(q): return q.st == "ok" and (D.B[q.t].has("good") or (D.B[q.t].has("out") and D.B[q.t].out.size())))
			if src.size():
				var s: Dictionary = src.pick_random()
				var g: String = D.B[s.t].good if D.B[s.t].has("good") else D.B[s.t].out.keys()[0]
				var dst = _near_of(Game.b.filter(func(q): return q.t == "burg" or q.t == "markt"), s.x, s.y, 22)
				if dst: _add_walker(s.x, s.y, dst.x, dst.y, {"tunic": tunic, "carry": Color(GOOD_COL[g])})
		elif houses.size(): # Spaziergang
			var h: Dictionary = houses.pick_random()
			var dst = _near_of(Game.b.filter(func(q): return q.t == "haus" or D.B[q.t].has("beauty") or q.t in ["markt", "taverne", "kirche", "burg"]), h.x, h.y, 12)
			if dst: _add_walker(h.x, h.y, dst.x, dst.y, {"tunic": tunic})
		own_count = walkers.filter(func(w): return not w.realm).size()
	# Leute in fremden Reichen (nur wenn sie in der Nähe sichtbar sind)
	for k in Game.realms.size():
		var R: Dictionary = Game.realms[k]
		if not Game.rev[R.cx + R.cy * N] or Vector2(R.cx * T, R.cy * T).distance_to(Game.cam) > 45 * T:
			continue
		if walkers.filter(func(w): return w.realm == k + 1).size() >= 10 or randf() < 0.5:
			continue
		var spots: Array = [[R.cx, R.cy]] + R.houses
		var a: Array = spots.pick_random()
		var b: Array = spots.pick_random()
		if a != b and Vector2(a[0] - b[0], a[1] - b[1]).length() <= 14:
			_add_walker(a[0], a[1], b[0], b[1], {"tunic": Color(R.color), "realm": k + 1})

func update_walkers(gdt: float) -> void:
	if gdt <= 0:
		return
	spawn_t -= gdt
	if spawn_t <= 0:
		spawn_t = 250
		_spawn_walkers()
	for w in walkers:
		var path: PackedInt32Array = w.path
		var i := path[w.k]
		var j := path[w.k + 1]
		var road: bool = Game.occ[i] and Game.b[Game.occ[i] - 1].t == "strasse"
		var ln := 1.41 if (i % N != j % N) and (i / N != j / N) else 1.0
		var step := gdt / 1000.0 * (2.2 if road else 1.3)
		w.f += step / ln
		w.dist += step
		while w.f >= 1 and w.k < path.size() - 1:
			w.f -= 1
			w.k += 1
		if w.k >= path.size() - 1:
			w.done = true
	walkers = walkers.filter(func(w): return not w.done)

func walker_pos(w: Dictionary) -> Vector2:
	var path: PackedInt32Array = w.path
	var a := path[w.k]
	var b := path[mini(w.k + 1, path.size() - 1)]
	var ax := a % N
	var ay := a / N
	var bx := b % N
	var by := b / N
	w.dir = bx - ax
	# Am Anfang und Ende genau an der Tür, unterwegs leicht versetzt
	var edge := minf(1.0, minf(w.k + w.f, path.size() - 1 - w.k - w.f))
	return Vector2((ax + (bx - ax) * w.f) * T + T / 2.0 + w.ox * edge, (ay + (by - ay) * w.f) * T + T * 0.72 + w.oy * edge)
