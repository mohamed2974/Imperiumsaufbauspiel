extends Control
## Oberfläche: Kopfzeile, Werkzeugleiste, Bauleiste, Fenster (Bauen, Lager, Reiche,
## Karte, Gebäude, Menü), Meldungen und Startbildschirm.

const BG := Color("#2a2840")
const BG2 := Color("#3a3758")
const DARK := Color("#121120")
const TEXT := Color("#f4ead5")
const GOLD := Color("#ffd76a")
const BAD := "#ff8a7a"
const GOOD := "#9be38f"

var world # world.gd

var hud: PanelContainer
var day_lbl: RichTextLabel
var speed_btns := []
var chip_happy: RichTextLabel
var chip_pop: RichTextLabel
var chip_work: RichTextLabel
var row2: HBoxContainer
var daybar_fill: ColorRect
var daybar_bg: ColorRect
var footer: PanelContainer
var tools: GridContainer
var badge: Label
var buildbar: HBoxContainer
var bb_label: RichTextLabel
var bb_ok: Button
var log_box: VBoxContainer
var sheet: Control
var sheet_panel: PanelContainer
var sheet_title: Label
var sheet_scroll: ScrollContainer
var sheet_body: VBoxContainer
var overlay: ColorRect
var ov_title: Label
var ov_text: RichTextLabel
var ov_buttons: HBoxContainer

var sheet_kind := ""
var sheet_arg = null
var build_tab := "wohnen"
var _refresh_queued := false
var _token := RegEx.new()
var _tag := RegEx.new()

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_token.compile("\\{([a-z]+)\\}")
	_tag.compile("\\[(/?)([a-z]+)[^\\]]*\\]")
	theme = _make_theme()
	_build_hud()
	_build_footer()
	_build_log()
	_build_sheet()
	_build_overlay()
	Game.changed.connect(_on_changed)
	Game.log_msg.connect(add_log)

# ---------- Aussehen ----------
func _box(bg: Color, border := DARK, bw := 2, pad := 6) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = border
	s.set_border_width_all(bw)
	s.content_margin_left = pad
	s.content_margin_right = pad
	s.content_margin_top = maxi(2, pad - 3)
	s.content_margin_bottom = maxi(2, pad - 3)
	return s

func _make_theme() -> Theme:
	var th := Theme.new()
	var f := SystemFont.new()
	f.font_names = PackedStringArray(["DejaVu Sans Mono", "Consolas", "Menlo", "Liberation Mono", "monospace"])
	f.antialiasing = TextServer.FONT_ANTIALIASING_GRAY
	th.default_font = f
	th.default_font_size = 13
	th.set_color("font_color", "Label", TEXT)
	th.set_color("default_color", "RichTextLabel", TEXT)
	th.set_color("font_color", "Button", TEXT)
	th.set_color("font_hover_color", "Button", TEXT)
	th.set_color("font_pressed_color", "Button", TEXT)
	th.set_color("font_focus_color", "Button", TEXT)
	th.set_color("font_disabled_color", "Button", Color(TEXT, 0.45))
	th.set_stylebox("normal", "Button", _box(BG2))
	th.set_stylebox("hover", "Button", _box(BG2.lightened(0.08)))
	th.set_stylebox("pressed", "Button", _box(BG2.darkened(0.2)))
	th.set_stylebox("focus", "Button", StyleBoxEmpty.new())
	var dis := _box(BG2)
	dis.bg_color = Color(BG2, 0.45)
	th.set_stylebox("disabled", "Button", dis)
	th.set_stylebox("panel", "PanelContainer", _box(BG, DARK, 0, 8))
	return th

func _style_btn(b: Button, kind: String) -> void:
	var c := BG2
	var fc := TEXT
	if kind == "main":
		c = GOLD
		fc = Color("#1b1a2e")
	elif kind == "danger":
		c = Color("#6b2a2a")
	elif kind == "ok":
		c = Color("#6fcf6a")
		fc = Color("#10200e")
	if kind == "":
		return
	b.add_theme_stylebox_override("normal", _box(c))
	b.add_theme_stylebox_override("hover", _box(c.lightened(0.1)))
	b.add_theme_stylebox_override("pressed", _box(c.darkened(0.15)))
	var dis := _box(Color("#555555"))
	b.add_theme_stylebox_override("disabled", dis)
	for k in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(k, fc)

## Text mit {ware}-Symbolen und BBCode in ein RichTextLabel schreiben.
## Offene Tags werden um jedes Symbol herum geschlossen und wieder geöffnet.
func set_rich(r: RichTextLabel, text: String) -> void:
	r.clear()
	var sz := int(r.get_theme_font_size("normal_font_size") * 1.25)
	var stack: Array = [] # [name, öffnendes Tag]
	var pos := 0
	var parts: Array = []
	for m in _token.search_all(text):
		parts.append([text.substr(pos, m.get_start() - pos), m.get_string(1)])
		pos = m.get_end()
	parts.append([text.substr(pos), ""])
	for part in parts:
		var seg := ""
		for o in stack:
			seg += o[1]
		var piece: String = part[0]
		seg += piece
		for m in _tag.search_all(piece):
			if m.get_string(1) == "/":
				for i in range(stack.size() - 1, -1, -1):
					if stack[i][0] == m.get_string(2):
						stack.remove_at(i)
						break
			else:
				stack.append([m.get_string(2), m.get_string(0)])
		for i in range(stack.size() - 1, -1, -1):
			seg += "[/%s]" % stack[i][0]
		r.append_text(seg)
		if part[1] != "":
			r.add_image(Art.icon(part[1]), sz, sz)

func rich(text: String, size := 13) -> RichTextLabel:
	var r := RichTextLabel.new()
	r.bbcode_enabled = true
	r.fit_content = true
	r.scroll_active = false
	r.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	r.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	r.add_theme_font_size_override("normal_font_size", size)
	r.add_theme_font_size_override("bold_font_size", size)
	set_rich(r, text)
	return r

func btn(text: String, cb: Callable, enabled := true, kind := "", icon_name := "") -> Button:
	var b := Button.new()
	b.text = text
	b.disabled = not enabled
	b.focus_mode = Control.FOCUS_NONE
	if icon_name != "":
		b.icon = Art.icon(icon_name)
		b.icon_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		b.expand_icon = false
		b.add_theme_constant_override("icon_max_width", 16)
	_style_btn(b, kind)
	b.pressed.connect(cb)
	return b

## Ein Feld mit beliebigem Inhalt, das sich wie ein Knopf verhält
func card_button(content: Control, cb: Callable, enabled := true) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", _box(BG2, DARK, 2, 6))
	p.mouse_filter = Control.MOUSE_FILTER_STOP
	p.add_child(content)
	if not enabled:
		p.modulate.a = 0.45
		return p
	var down := [Vector2.ZERO, false]
	p.gui_input.connect(func(e):
		if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
			if e.pressed:
				down[0] = e.global_position
				down[1] = true
				p.add_theme_stylebox_override("panel", _box(BG2.darkened(0.2), DARK, 2, 6))
			else:
				p.add_theme_stylebox_override("panel", _box(BG2, DARK, 2, 6))
				if down[1] and e.global_position.distance_to(down[0]) < 12 and p.get_global_rect().has_point(e.global_position):
					cb.call()
				down[1] = false)
	return p

func _icon_rect(tex: Texture2D, size: Vector2) -> TextureRect:
	var t := TextureRect.new()
	t.texture = tex
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.custom_minimum_size = size
	t.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t

# ---------- Kopfzeile ----------
func _build_hud() -> void:
	hud = PanelContainer.new()
	var st := _box(BG, DARK, 0, 8)
	st.border_width_bottom = 3
	st.content_margin_bottom = 0
	hud.add_theme_stylebox_override("panel", st)
	add_child(hud)
	hud.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 2)
	hud.add_child(v)
	var r1 := HBoxContainer.new()
	r1.add_theme_constant_override("separation", 6)
	v.add_child(r1)
	day_lbl = rich("", 13)
	day_lbl.custom_minimum_size.x = 86
	day_lbl.size_flags_horizontal = Control.SIZE_FILL
	day_lbl.autowrap_mode = TextServer.AUTOWRAP_OFF
	r1.add_child(day_lbl)
	var sp := HBoxContainer.new()
	sp.add_theme_constant_override("separation", 2)
	r1.add_child(sp)
	for d in [[0, "II"], [1, ">"], [3, ">>"]]:
		var b := Button.new()
		b.text = d[1]
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size = Vector2(30, 0)
		b.add_theme_font_size_override("font_size", 11)
		b.set_meta("sp", d[0])
		b.pressed.connect(func(): Game.speed = d[0]; update_hud(); Game.save_soon())
		sp.add_child(b)
		speed_btns.append(b)
	chip_happy = rich("", 13)
	chip_pop = rich("", 13)
	chip_work = rich("", 13)
	for c in [chip_happy, chip_pop, chip_work]:
		c.autowrap_mode = TextServer.AUTOWRAP_OFF
		c.size_flags_horizontal = Control.SIZE_FILL
		r1.add_child(c)
	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	r1.add_child(spacer)
	var menu := btn("Menü", func(): open_sheet("menu"))
	menu.add_theme_stylebox_override("normal", StyleBoxEmpty.new())
	r1.add_child(menu)
	var r2b := Button.new()
	r2b.flat = true
	r2b.focus_mode = Control.FOCUS_NONE
	r2b.custom_minimum_size.y = 24
	r2b.pressed.connect(func(): open_sheet("store"))
	v.add_child(r2b)
	row2 = HBoxContainer.new()
	row2.add_theme_constant_override("separation", 8)
	row2.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row2.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	r2b.add_child(row2)
	for k in D.HUD_GOODS:
		var h := HBoxContainer.new()
		h.mouse_filter = Control.MOUSE_FILTER_IGNORE
		h.add_theme_constant_override("separation", 2)
		h.add_child(_icon_rect(Art.icon(k), Vector2(16, 16)))
		var l := Label.new()
		l.name = "n"
		l.add_theme_font_size_override("font_size", 13)
		h.add_child(l)
		h.name = k
		row2.add_child(h)
	daybar_bg = ColorRect.new()
	daybar_bg.color = DARK
	daybar_bg.custom_minimum_size.y = 3
	v.add_child(daybar_bg)
	daybar_fill = ColorRect.new()
	daybar_fill.color = GOLD
	daybar_bg.add_child(daybar_fill)

func set_daybar(f: float) -> void:
	daybar_fill.size = Vector2(daybar_bg.size.x * clampf(f, 0, 1), 3)

func update_hud() -> void:
	var sea := Game.season()
	set_rich(day_lbl, "{%s} [color=#ffd76a][b]Tag %d[/b][/color]" % [D.SEASONS[sea].i, Game.day])
	day_lbl.tooltip_text = "Jahr %d, %s" % [D.year_of(Game.day), D.SEASONS[sea].n]
	set_rich(chip_happy, ("{happy} [color=%s]%d%%[/color]" % [BAD, Game.happy]) if Game.happy < 40 else "{happy} %d%%" % Game.happy)
	set_rich(chip_pop, "{pop} %d/%d" % [Game.pop, Game.cap])
	set_rich(chip_work, ("{work} [color=%s]%d[/color]" % [BAD, Game.work_need]) if Game.work_need > Game.pop else "{work} %d" % Game.work_need)
	for k in D.HUD_GOODS:
		(row2.get_node(k).get_node("n") as Label).text = str(floori(Game.res[k]))
	for b in speed_btns:
		_style_btn(b, "main" if b.get_meta("sp") == Game.speed else "")
		if b.get_meta("sp") != Game.speed:
			for s in ["normal", "hover", "pressed", "disabled"]:
				b.remove_theme_stylebox_override(s)
			for k in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
				b.remove_theme_color_override(k)
	badge.visible = Game.has_request()

# ---------- Werkzeugleiste ----------
func _build_footer() -> void:
	footer = PanelContainer.new()
	var st := _box(BG, DARK, 0, 8)
	st.border_width_top = 3
	st.content_margin_top = 6
	st.content_margin_bottom = 8
	footer.add_theme_stylebox_override("panel", st)
	add_child(footer)
	footer.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	footer.grow_vertical = Control.GROW_DIRECTION_BEGIN
	var stack := VBoxContainer.new()
	footer.add_child(stack)
	tools = GridContainer.new()
	tools.columns = 4
	tools.add_theme_constant_override("h_separation", 6)
	stack.add_child(tools)
	for d in [["build", "Bauen", "hammer"], ["map", "Karte", "map"], ["realms", "Reiche", "crown"], ["store", "Lager", "store"]]:
		var b := Button.new()
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size = Vector2(0, 50)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.add_theme_stylebox_override("normal", _box(BG2, DARK, 3))
		b.add_theme_stylebox_override("hover", _box(BG2.lightened(0.08), DARK, 3))
		b.add_theme_stylebox_override("pressed", _box(BG2.darkened(0.2), DARK, 3))
		var v := VBoxContainer.new()
		v.mouse_filter = Control.MOUSE_FILTER_IGNORE
		v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		v.alignment = BoxContainer.ALIGNMENT_CENTER
		v.add_theme_constant_override("separation", 1)
		var ic := _icon_rect(Art.icon(d[2]), Vector2(24, 24))
		ic.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		v.add_child(ic)
		var l := Label.new()
		l.text = d[1]
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.add_theme_font_size_override("font_size", 11)
		v.add_child(l)
		b.add_child(v)
		var kind: String = d[0]
		b.pressed.connect(func(): open_sheet(kind))
		tools.add_child(b)
		if kind == "realms":
			badge = Label.new()
			badge.text = " ! "
			badge.add_theme_color_override("font_color", Color.WHITE)
			var bs := _box(Color("#e0503a"), DARK, 2, 2)
			badge.add_theme_stylebox_override("normal", bs)
			badge.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
			badge.position += Vector2(-12, -10)
			badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
			badge.visible = false
			b.add_child(badge)
	buildbar = HBoxContainer.new()
	buildbar.visible = false
	buildbar.add_theme_constant_override("separation", 6)
	stack.add_child(buildbar)
	var info := PanelContainer.new()
	info.add_theme_stylebox_override("panel", _box(Color("#1f1d33"), DARK, 2, 7))
	info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	info.custom_minimum_size.y = 46
	buildbar.add_child(info)
	bb_label = rich("", 12)
	info.add_child(bb_label)
	bb_ok = btn("Bauen", _on_bb_ok, false, "ok")
	bb_ok.custom_minimum_size.x = 70
	buildbar.add_child(bb_ok)
	var x := btn("X", exit_build, true, "danger")
	x.custom_minimum_size.x = 44
	buildbar.add_child(x)

func bb_info(text: String) -> void:
	set_rich(bb_label, text)

func _on_bb_ok() -> void:
	if world.mode.is_empty() or world.mode.sel == null:
		return
	var s: Vector2i = world.mode.sel
	var r := Game.try_build(world.mode.t, s.x, s.y)
	if r.ok:
		exit_build()
	else:
		bb_info(r.msg)

func enter_build(t: String) -> void:
	close_sheet()
	world.enter_build(t)
	tools.visible = false
	buildbar.visible = true
	var d: Dictionary = D.B[t]
	bb_ok.visible = not d.get("quick", false)
	bb_ok.disabled = true
	bb_info("[b]%s[/b] · %s\n%s" % [d.n, D.cost_text(d.cost), "Tippe auf Felder zum Bauen." if d.get("quick", false) else "Tippe auf ein grünes Feld."])

func exit_build() -> void:
	world.exit_build()
	tools.visible = true
	buildbar.visible = false

func show_sel() -> void:
	var t: String = world.mode.t
	var s: Vector2i = world.mode.sel
	var d: Dictionary = D.B[t]
	var why := Game.can_place(t, s.x, s.y)
	var afford := Game.can_afford(d.cost)
	var txt := "[b]%s[/b] · %s\n" % [d.n, D.cost_text(d.cost)]
	if why != "":
		txt += "[color=%s]%s[/color]" % [BAD, why]
	else:
		var pt := Game.prod_text(t, s.x, s.y)
		txt += (pt if pt != "" else "Hier bauen?") + ("" if afford else " [color=%s]· zu wenig Rohstoffe[/color]" % BAD)
	bb_info(txt)
	bb_ok.disabled = why != "" or not afford

# ---------- Meldungen ----------
func _build_log() -> void:
	log_box = VBoxContainer.new()
	log_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	log_box.alignment = BoxContainer.ALIGNMENT_END
	log_box.add_theme_constant_override("separation", 3)
	add_child(log_box)

func _layout_log() -> void:
	log_box.position = Vector2(6, hud.size.y + 6)
	log_box.size = Vector2(size.x - 12, size.y - hud.size.y - footer.size.y - 12)

func add_log(text: String, cls := "") -> void:
	var p := PanelContainer.new()
	var st := _box(Color(0.07, 0.066, 0.125, 0.85), DARK, 0, 7)
	st.border_width_left = 3
	st.border_color = {"good": Color("#6fcf6a"), "bad": Color("#e0503a"), "info": Color("#6aa8e0")}.get(cls, GOLD)
	p.add_theme_stylebox_override("panel", st)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var r := rich(text, 12)
	p.add_child(r)
	log_box.add_child(p)
	while log_box.get_child_count() > 3:
		var c := log_box.get_child(0)
		log_box.remove_child(c)
		c.queue_free()
	var tw := p.create_tween()
	tw.tween_interval(5.6)
	tw.tween_property(p, "modulate:a", 0.0, 1.4)
	tw.tween_callback(p.queue_free)

# ---------- Fenster ----------
func _build_sheet() -> void:
	sheet = Control.new()
	sheet.visible = false
	add_child(sheet)
	sheet.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var bd := ColorRect.new()
	bd.color = Color(0.04, 0.04, 0.08, 0.55)
	bd.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bd.gui_input.connect(func(e): if e is InputEventMouseButton and e.pressed: close_sheet())
	sheet.add_child(bd)
	sheet_panel = PanelContainer.new()
	var st := _box(BG, GOLD, 0, 10)
	st.border_width_top = 4
	st.content_margin_bottom = 14
	sheet_panel.add_theme_stylebox_override("panel", st)
	sheet.add_child(sheet_panel)
	var v := VBoxContainer.new()
	sheet_panel.add_child(v)
	var head := HBoxContainer.new()
	v.add_child(head)
	sheet_title = Label.new()
	sheet_title.add_theme_color_override("font_color", GOLD)
	sheet_title.add_theme_font_size_override("font_size", 16)
	sheet_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(sheet_title)
	var x := btn("X", close_sheet)
	x.add_theme_stylebox_override("normal", StyleBoxEmpty.new())
	head.add_child(x)
	sheet_scroll = ScrollContainer.new()
	sheet_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sheet_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(sheet_scroll)
	sheet_body = VBoxContainer.new()
	sheet_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sheet_body.add_theme_constant_override("separation", 6)
	sheet_scroll.add_child(sheet_body)

func _layout_sheet() -> void:
	var w := minf(size.x, 560.0)
	var content_h := sheet_body.get_combined_minimum_size().y + 70
	var h := minf(size.y * 0.78, content_h)
	sheet_panel.position = Vector2((size.x - w) / 2.0, size.y - h)
	sheet_panel.size = Vector2(w, h)

func _process(_d: float) -> void:
	_layout_log()
	if sheet.visible:
		_layout_sheet()

func open_sheet(kind: String, arg = null) -> void:
	if kind == "build" and not world.mode.is_empty():
		exit_build()
	sheet_kind = kind
	sheet_arg = arg
	sheet_scroll.scroll_vertical = 0
	refresh_sheet()
	sheet.visible = true

func close_sheet() -> void:
	sheet_kind = ""
	sheet.visible = false
	if world:
		world.inspect = null

func _on_changed() -> void:
	update_hud()
	if sheet_kind != "" and sheet_kind != "map" and not _refresh_queued:
		_refresh_queued = true
		refresh_sheet.call_deferred()

func refresh_sheet() -> void:
	_refresh_queued = false
	if sheet_kind == "":
		return
	var keep := sheet_scroll.scroll_vertical
	for c in sheet_body.get_children():
		sheet_body.remove_child(c)
		c.queue_free()
	var title := ""
	match sheet_kind:
		"build": title = _sheet_build()
		"building": title = _sheet_building(sheet_arg)
		"store": title = _sheet_store()
		"realms": title = _sheet_realms()
		"realm": title = _sheet_realm(sheet_arg)
		"map": title = _sheet_map()
		"scout": title = _sheet_scout(sheet_arg)
		"menu": title = _sheet_menu()
	if title == "":
		close_sheet()
		return
	sheet_title.text = title
	sheet_scroll.set_deferred("scroll_vertical", keep)

func add_p(text: String, size := 13) -> RichTextLabel:
	var r := rich(text, size)
	sheet_body.add_child(r)
	return r

func add_row(children: Array) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 6)
	for c in children:
		h.add_child(c)
	sheet_body.add_child(h)
	return h

func _wrap_flow(buttons: Array) -> HFlowContainer:
	var f := HFlowContainer.new()
	f.add_theme_constant_override("h_separation", 4)
	f.add_theme_constant_override("v_separation", 4)
	for b in buttons:
		f.add_child(b)
	return f

func _sheet_build() -> String:
	var tabs := HFlowContainer.new()
	tabs.add_theme_constant_override("h_separation", 4)
	tabs.add_theme_constant_override("v_separation", 4)
	for c in D.CATS:
		var k: String = c[0]
		var b := btn(c[1], func(): build_tab = k; refresh_sheet(), true, "main" if k == build_tab else "")
		b.add_theme_font_size_override("font_size", 12)
		tabs.add_child(b)
	sheet_body.add_child(tabs)
	for t in D.B:
		var d: Dictionary = D.B[t]
		if d.get("cat", "") != build_tab:
			continue
		var desc: String = d.get("d", "")
		if d.has("in"):
			desc = Game.prod_text(t) + (". " + desc if desc != "" else "")
		var ok := Game.can_afford(d.cost)
		var h := HBoxContainer.new()
		h.mouse_filter = Control.MOUSE_FILTER_IGNORE
		h.add_theme_constant_override("separation", 10)
		h.add_child(_icon_rect(Art.icon_for_build(t), Vector2(48, 72)))
		var v := VBoxContainer.new()
		v.mouse_filter = Control.MOUSE_FILTER_IGNORE
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		v.alignment = BoxContainer.ALIGNMENT_CENTER
		v.add_theme_constant_override("separation", 0)
		v.add_child(rich("[b]%s[/b]" % d.n, 13))
		v.add_child(rich("[color=#ffd76a]%s[/color]%s" % [D.cost_text(d.cost), (" · {work}%d" % d.w) if d.w else ""], 12))
		v.add_child(rich("[color=#e0d8c8]%s[/color]" % desc, 11))
		h.add_child(v)
		var b := card_button(h, func(): enter_build(t), ok)
		sheet_body.add_child(b)
	return "Bauen"

func _sheet_building(bb) -> String:
	if not (bb is Dictionary) or not Game.b.has(bb):
		return ""
	var d: Dictionary = D.B[bb.t]
	var title := Game.bname(bb)
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 10)
	var spr: Texture2D = Art.sprite_for(bb.t, bb.lvl, Game.season())
	if bb.t == "strasse": spr = Art.road_sprite(0, Game.season())
	elif bb.t == "mauer": spr = Art.wall_sprite(0)
	top.add_child(_icon_rect(spr, Vector2(48, 72)))
	var txt := ""
	if bb.t == "haus":
		var H: Dictionary = D.HOUSE[bb.lvl]
		txt = "Bewohner: [b]%d/%d[/b]\nZufriedenheit: [b]%d%%[/b]\nSteuern: %.1f {gold} am Tag" % [bb.res, H.cap, bb.h, bb.res * H.tax * bb.h / 100.0]
	else:
		if d.has("d"): txt += d.d + "\n"
		var pt := Game.prod_text(bb.t, bb.x, bb.y)
		if pt != "": txt += "[b]%s[/b]\n" % pt
		if d.w: txt += "Arbeiter: %d\n" % d.w
		var st := {"ok": "arbeitet", "noworker": "Es fehlen Arbeiter – baue mehr Häuser",
			"noinput": "Es fehlt %s" % (D.GOODS[bb.miss].n if bb.has("miss") else "Nachschub"),
			"noyield": "Hier gibt es nichts zu holen", "winter": "{winter} Winterruhe", "paused": "pausiert", "": "startet am nächsten Tag"}.get(bb.st, "")
		if d.w or d.has("in"): txt += "[color=#c8c0b0]%s[/color]" % st
	top.add_child(rich(txt.strip_edges(), 12.5 if false else 13))
	sheet_body.add_child(top)
	if bb.t == "haus":
		if bb.has("why"):
			var w: Dictionary = bb.why
			var rows := [["Grundstimmung", "20"], ["Essen", "%d/35" % w.food], ["Abwechslung (Fisch + Brot)", "%d/10" % w.variety],
				["Schönheit (Gärten, Brunnen, Statuen)", "%d/20" % w.beauty], ["Kirche, Taverne, Markt", "%d/25" % w.serv]]
			if w.cold:
				rows.append(["Kälte (Holz zum Heizen fehlt)", "[color=%s]−%d[/color]" % [BAD, w.cold]])
			for r in rows:
				var a := rich(r[0], 12)
				var b := rich(r[1], 12)
				b.size_flags_horizontal = Control.SIZE_SHRINK_END
				b.autowrap_mode = TextServer.AUTOWRAP_OFF
				add_row([a, b])
		if bb.lvl + 1 < D.HOUSE.size():
			var H: Dictionary = D.HOUSE[bb.lvl]
			var nx: Dictionary = D.HOUSE[bb.lvl + 1]
			var ok: bool = bb.h >= nx.need and bb.res >= H.cap and Game.can_afford(nx.cost)
			add_p("Ausbau zum [b]%s[/b] (%d Bewohner): %s\n[color=#c8c0b0]Braucht %d%% Zufriedenheit und ein volles Haus.[/color]" % [nx.n, nx.cap, D.cost_text(nx.cost), nx.need])
			sheet_body.add_child(_wrap_flow([btn("Ausbauen", func(): Game.act_upgrade(bb), ok, "main")]))
	var bs := []
	if d.w and bb.t != "haus":
		bs.append(btn("Pausieren" if bb.on else "Fortsetzen", func(): Game.act_pause(bb)))
	if bb.t != "burg":
		bs.append(btn("Abreißen", func(): Game.remove_building(bb); close_sheet(); Game.save_soon(), true, "danger"))
	else:
		var met := Game.realms.filter(func(R): return R.met).size()
		add_p("[color=#c8c0b0]Dein Reich: %d Bewohner, %d Bauwerke, %d bekannte Reiche.[/color]" % [Game.pop, Game.b.size(), met], 12)
	if bs.size():
		sheet_body.add_child(_wrap_flow(bs))
	return title

func _sheet_store() -> String:
	var sea := Game.season()
	var extra := ""
	if sea == 3: extra = "\n{winter} Felder ruhen, Fischer fangen die Hälfte, Häuser heizen mit Holz."
	elif sea == 2: extra = "\n{autumn} Erntezeit: Farmen bringen 50 % mehr."
	add_p("Jahr %d, {%s} %s (noch %d Tage)%s" % [D.year_of(Game.day), D.SEASONS[sea].i, D.SEASONS[sea].n, D.SEASON_DAYS - (Game.day - 1) % D.SEASON_DAYS, extra])
	add_p("{pop} %d Bewohner · Wohnraum %d · {work} %d Arbeitsplätze\n{happy} Zufriedenheit %d%% · Steuern %.1f {gold} am Tag" % [Game.pop, Game.cap, Game.work_need, Game.happy, Game.tax])
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 10)
	grid.add_theme_constant_override("v_separation", 4)
	for k in D.GOODS:
		var dl: float = Game.last.get(k, 0.0)
		var a := rich("{%s} %s" % [k, D.GOODS[k].n])
		var n := rich("[b]%d[/b]" % floori(Game.res[k]))
		n.size_flags_horizontal = Control.SIZE_SHRINK_END
		n.autowrap_mode = TextServer.AUTOWRAP_OFF
		var col := GOOD if dl > 0.05 else (BAD if dl < -0.05 else "#9a94a8")
		var c := rich("[color=%s]%s%s[/color]" % [col, "+" if dl > 0 else "", str(snappedf(dl, 0.1))])
		c.size_flags_horizontal = Control.SIZE_SHRINK_END
		c.autowrap_mode = TextServer.AUTOWRAP_OFF
		c.custom_minimum_size.x = 48
		for x in [a, n, c]:
			grid.add_child(x)
	sheet_body.add_child(grid)
	add_p("[color=#c8c0b0]Rechts: Veränderung am letzten Tag.[/color]", 12)
	return "Lager"

func _sheet_realms() -> String:
	if not Game.has_market():
		add_p("Für Handel brauchst du einen besetzten [b]Marktplatz[/b] (Bauen → Versorgung).")
	var met := 0
	for k in Game.realms.size():
		if Game.realms[k].met:
			met += 1
			_realm_card(k)
	if not met:
		add_p("Du kennst noch kein anderes Reich. Erweitere dein Land oder tippe in den Nebel, um Späher auszusenden.")
	var unknown := Game.realms.size() - met
	if unknown:
		add_p("[color=#c8c0b0]Irgendwo im Nebel %s.[/color]" % ("liegt noch ein Reich" if unknown == 1 else "liegen noch %d Reiche" % unknown))
	return "Reiche"

func _sheet_realm(k) -> String:
	if not Game.has_market():
		add_p("Für Handel brauchst du einen besetzten [b]Marktplatz[/b].")
	_realm_card(k)
	return Game.realms[k].name

func _realm_card(k: int) -> void:
	var R: Dictionary = Game.realms[k]
	var m := Game.has_market()
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", _box(Color("#33304f"), DARK, 2, 8))
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 3)
	card.add_child(v)
	var h := HBoxContainer.new()
	var sw := ColorRect.new()
	sw.color = Color(R.color)
	sw.custom_minimum_size = Vector2(12, 12)
	sw.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.add_child(sw)
	h.add_child(rich("[b]%s[/b]" % R.name, 14))
	v.add_child(h)
	var rel_txt := "befreundet" if R.rel >= 60 else ("freundlich" if R.rel >= 25 else ("neutral" if R.rel >= 0 else "misstrauisch"))
	var nv: int = R.villages.size()
	v.add_child(rich("[color=#c8c0b0]%s · %d Siedlung%s · %s[/color]" % [R.ruler, nv + 1, "en" if nv else "", rel_txt], 12))
	var bar := ColorRect.new()
	bar.color = DARK
	bar.custom_minimum_size.y = 7
	var fill := ColorRect.new()
	fill.color = Color("#6fcf6a") if R.rel >= 50 else (GOLD if R.rel >= 0 else Color("#e0503a"))
	bar.add_child(fill)
	var frac := clampf((R.rel + 50) / 150.0, 0, 1)
	bar.resized.connect(func(): fill.size = Vector2(bar.size.x * frac, 7))
	v.add_child(bar)
	if R.req is Dictionary:
		var q: Dictionary = R.req
		var box := PanelContainer.new()
		box.add_theme_stylebox_override("panel", _box(Color("#4a3f20"), GOLD, 2, 7))
		var bv := VBoxContainer.new()
		box.add_child(bv)
		bv.add_child(rich("{scroll} %s bittet um [b]%d {%s} %s[/b] (noch %d Tage).\nBelohnung: %d {gold} und Ansehen." % [R.ruler, q.n, q.g, D.GOODS[q.g].n, q.until - Game.day + 1, q.reward], 12))
		bv.add_child(_wrap_flow([btn("Liefern", func(): Game.act_deliver(k), Game.res[q.g] >= q.n, "main")]))
		v.add_child(box)
	v.add_child(rich("[b]Verkauft dir[/b] (je 5 Stück):", 12))
	for g in R.sells:
		var p := Game.buy_price(R, g)
		var a := rich("{%s} %s" % [g, D.GOODS[g].n], 12)
		var row := HBoxContainer.new()
		row.add_child(a)
		row.add_child(btn("Kaufen %d" % p, func(): Game.act_buy(k, g), m and Game.res.gold >= p, "", "gold"))
		v.add_child(row)
	v.add_child(rich("[b]Kauft von dir[/b] (je 5 Stück):", 12))
	for g in R.buys:
		var p := Game.sell_price(R, g)
		var a := rich("{%s} %s [color=#c8c0b0](%d)[/color]" % [g, D.GOODS[g].n, floori(Game.res[g])], 12)
		var row := HBoxContainer.new()
		row.add_child(a)
		row.add_child(btn("Verkaufen %d" % p, func(): Game.act_sell(k, g), m and Game.res[g] >= Game.LOT, "", "gold"))
		v.add_child(row)
	v.add_child(_wrap_flow([
		btn("Geschenk (25)", func(): Game.act_gift(k), Game.res.gold >= 25, "", "gold"),
		btn("Zeigen", func(): world.look_at_tile(R.cx, R.cy); close_sheet()),
	]))
	sheet_body.add_child(card)

func _sheet_map() -> String:
	var N := D.N
	var img := Image.create_empty(N, N, false, Image.FORMAT_RGBA8)
	var COL := [Color8(42, 90, 146), Color8(63, 130, 196), Color8(226, 204, 140), Color8(106, 168, 74), Color8(47, 106, 46), Color8(147, 162, 92), Color8(184, 100, 42), Color8(150, 145, 138)]
	for i in N * N:
		var c: Color = COL[Game.ter(i)]
		if not Game.rev[i]:
			c = Color8(20, 19, 34)
		elif Game.own[i]:
			var oc: Color = world.owner_color(Game.own[i])
			c = c.lerp(oc, 0.8 if Game.occ[i] or Game.rocc[i] else 0.4)
		img.set_pixel(i % N, i / N, c)
	# Sichtfenster
	var vs: Vector2 = world.vsize() / Game.zoom
	var r := Rect2i(Vector2i((Game.cam - vs / 2) / D.T), Vector2i(vs / D.T))
	for x in range(r.position.x, r.end.x + 1):
		for y in [r.position.y, r.end.y]:
			if D.in_map(x, y): img.set_pixel(x, y, Color.WHITE)
	for y in range(r.position.y, r.end.y + 1):
		for x in [r.position.x, r.end.x]:
			if D.in_map(x, y): img.set_pixel(x, y, Color.WHITE)
	var tr := _icon_rect(ImageTexture.create_from_image(img), Vector2(0, 0))
	tr.mouse_filter = Control.MOUSE_FILTER_STOP
	tr.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var side := minf(minf(size.x, 560.0) - 24, size.y * 0.78 - 110)
	tr.custom_minimum_size = Vector2(side, side)
	tr.gui_input.connect(func(e):
		if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
			var ts: Vector2 = tr.size
			var sq := minf(ts.x, ts.y)
			var off := (ts - Vector2(sq, sq)) / 2.0
			var u: Vector2 = (e.position - off) / sq
			Game.cam = Vector2(clampf(u.x, 0, 1), clampf(u.y, 0, 1)) * N * D.T
			world.clamp_cam()
			close_sheet())
	sheet_body.add_child(tr)
	add_p("[color=#c8c0b0]Tippe auf die Karte, um dorthin zu springen.[/color]", 12)
	return "Weltkarte"

func _sheet_scout(p) -> String:
	var near := false
	for i in Game.circle(p.x, p.y, 18):
		if Game.rev[i]:
			near = true
			break
	add_p("Dichter Nebel. Niemand weiß, was hier liegt.")
	if near:
		sheet_body.add_child(_wrap_flow([btn("Späher aussenden (%d)" % D.SCOUT_COST, func(): Game.act_scout(p.x, p.y); close_sheet(), Game.res.gold >= D.SCOUT_COST, "main", "gold")]))
	else:
		add_p("[color=#c8c0b0]Zu weit weg für Späher. Erkunde zuerst näher gelegenes Land.[/color]")
	return "Unerforscht"

func _sheet_menu() -> String:
	sheet_body.add_child(_wrap_flow([
		btn("Spielanleitung", func(): close_sheet(); show_intro()),
		btn("Zur Burg", func(): var bg := Game.burg(); world.look_at_tile(bg.x, bg.y); close_sheet()),
		btn("Neue Welt erschaffen", _confirm_new, true, "danger"),
	]))
	add_p("[color=#c8c0b0]Der Spielstand wird automatisch gespeichert. Welt-Nr. %d[/color]" % Game.seed_n, 12)
	return "Menü"

func _confirm_new() -> void:
	close_sheet()
	show_overlay("NEUE WELT?", "Wirklich eine neue Welt erschaffen? Dein jetziges Reich geht verloren.",
		[["Ja, neue Welt", func(): overlay.visible = false; exit_build(); Game.new_game(); Game.save(); world.camera.reset_smoothing(); show_intro(), "danger"],
		["Abbrechen", func(): overlay.visible = false, ""]])

# ---------- Startbildschirm ----------
const INTRO := """Vor dir liegt eine weite, unerforschte Welt. [b]Kein Ziel, kein Zeitlimit[/b]: Du entscheidest, was aus deinem Reich wird.

[b]Ziehe[/b] über die Karte, um dich umzusehen. [b]Zoome[/b] mit zwei Fingern (oder dem Mausrad).

{hammer} [b]Bauen:[/b] Wo du baust, zählt. Holzfäller brauchen Wald, Fischer Wasser, Steinbrüche Felsen, Minen Erzadern. Verknüpfe Betriebe zu Ketten: Getreide → Mühle → Bäckerei.

{pop} [b]Bewohner[/b] essen Fisch und Brot und arbeiten in deinen Betrieben. Sind sie zufrieden, zahlen sie Steuern und ziehen in größere Häuser. Gärten, Brunnen, Taverne und Kirche machen sie glücklich.

{autumn} [b]Jahreszeiten:[/b] Im Herbst ist Erntezeit. Im Winter ruhen die Felder, Seen frieren zu und deine Bewohner heizen mit Holz. Lege Vorräte an!

{scout} [b]Wachtürme[/b] vergrößern dein Land. Tippe in den [b]Nebel[/b], um Späher auszusenden.

{crown} Irgendwo leben [b]andere Reiche[/b]. Mit einem Marktplatz kannst du mit ihnen handeln."""

func _build_overlay() -> void:
	overlay = ColorRect.new()
	overlay.color = Color(0.04, 0.04, 0.08, 0.85)
	overlay.visible = false
	add_child(overlay)
	overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var cc := CenterContainer.new()
	cc.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	overlay.add_child(cc)
	var box := PanelContainer.new()
	box.add_theme_stylebox_override("panel", _box(BG, GOLD, 4, 16))
	box.custom_minimum_size.x = 380
	cc.add_child(box)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	box.add_child(v)
	ov_title = Label.new()
	ov_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ov_title.add_theme_color_override("font_color", GOLD)
	ov_title.add_theme_font_size_override("font_size", 22)
	v.add_child(ov_title)
	var sc := ScrollContainer.new()
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.custom_minimum_size.y = 10
	v.add_child(sc)
	ov_text = rich("", 13)
	sc.add_child(ov_text)
	sc.set_meta("text", ov_text)
	ov_buttons = HBoxContainer.new()
	ov_buttons.add_theme_constant_override("separation", 8)
	v.add_child(ov_buttons)
	overlay.resized.connect(func(): box.custom_minimum_size.x = minf(440, overlay.size.x - 32))
	ov_text.resized.connect(func(): sc.custom_minimum_size.y = minf(ov_text.size.y, overlay.size.y * 0.9 - 140))

func show_overlay(title: String, text: String, buttons: Array) -> void:
	ov_title.text = title
	set_rich(ov_text, text)
	for c in ov_buttons.get_children():
		ov_buttons.remove_child(c)
		c.queue_free()
	for b in buttons:
		var bt := btn(b[0], b[1], true, b[2])
		bt.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		bt.custom_minimum_size.y = 42
		bt.add_theme_font_size_override("font_size", 15)
		ov_buttons.add_child(bt)
	overlay.visible = true

func show_intro() -> void:
	show_overlay("KRONLAND", INTRO, [["Los geht's", func(): overlay.visible = false; Game.intro = false; Game.save_soon(), "main"]])

# ---------- Für die Welt ----------
func is_blocking_time() -> bool:
	return overlay.visible

## Liegt dieser Punkt auf der Oberfläche (dann nicht in die Welt tippen)?
func blocks(p: Vector2) -> bool:
	if overlay.visible or sheet.visible:
		return true
	return hud.get_global_rect().has_point(p) or footer.get_global_rect().has_point(p)
