class_name Pix
extends RefCounted
## Kleine Zeichenfläche für Pixel Art auf einem Image.
## ox/oy verschieben alle Koordinaten (wie translate), alpha wirkt wie globalAlpha.

var img: Image
var ox := 0
var oy := 0
var alpha := 1.0
var w := 0
var h := 0

static func make(width: int, height: int) -> Pix:
	var p := Pix.new()
	p.img = Image.create_empty(width, height, false, Image.FORMAT_RGBA8)
	p.w = width
	p.h = height
	return p

static func col(c) -> Color:
	return c if c is Color else Color(c)

func px(x: int, y: int, ww: int, hh: int, c) -> void:
	if ww < 0:
		x += ww
		ww = -ww
	if hh < 0:
		y += hh
		hh = -hh
	if ww == 0 or hh == 0:
		return
	var cc: Color = c if c is Color else Color(c)
	x -= ox
	y -= oy
	if cc.a * alpha >= 0.999:
		img.fill_rect(Rect2i(x, y, ww, hh), cc)
		return
	cc.a *= alpha
	var r := Rect2i(x, y, ww, hh).intersection(Rect2i(0, 0, w, h))
	for yy in range(r.position.y, r.end.y):
		for xx in range(r.position.x, r.end.x):
			img.set_pixel(xx, yy, img.get_pixel(xx, yy).blend(cc))

func disc(cx: int, cy: int, r: int, c) -> void:
	var cc := Pix.col(c)
	if r <= 0:
		px(cx, cy, 1, 1, cc)
		return
	for y in range(-r, r + 1):
		var ww := int(floor(sqrt(float(r * r - y * y)) + 0.45))
		px(cx - ww, cy + y, 2 * ww + 1, 1, cc)

func ell(cx: int, cy: int, rx: int, ry: int, c) -> void:
	var cc := Pix.col(c)
	if ry <= 0:
		px(cx - rx, cy, 2 * rx + 1, 1, cc)
		return
	for y in range(-ry, ry + 1):
		var ww := roundi(rx * sqrt(maxf(0.0, 1.0 - float(y * y) / float(ry * ry))))
		px(cx - ww, cy + y, 2 * ww + 1, 1, cc)

## Zeichnet eine Farbe nur dort, wo noch nichts ist (wie destination-over)
func under_ell(cx: int, cy: int, rx: int, ry: int, c: Color) -> void:
	for y in range(-ry, ry + 1):
		var ww := roundi(rx * sqrt(maxf(0.0, 1.0 - float(y * y) / float(ry * ry))))
		for x in range(cx - ww, cx + ww + 1):
			var xx := x - ox
			var yy := cy + y - oy
			if xx < 0 or yy < 0 or xx >= w or yy >= h:
				continue
			var d := img.get_pixel(xx, yy)
			img.set_pixel(xx, yy, c.blend(d))

func alpha_at(x: int, y: int) -> float:
	if x < 0 or y < 0 or x >= w or y >= h:
		return 0.0
	return img.get_pixel(x, y).a

## Umriss um alle sichtbaren Pixel
func outline(c: Color) -> void:
	var src := img.duplicate() as Image
	var a := func(x: int, y: int) -> float:
		if x < 0 or y < 0 or x >= w or y >= h:
			return 0.0
		return src.get_pixel(x, y).a
	for y in h:
		for x in w:
			if a.call(x, y) >= 0.5:
				continue
			if a.call(x - 1, y) >= 0.5 or a.call(x + 1, y) >= 0.5 or a.call(x, y - 1) >= 0.5 or a.call(x, y + 1) >= 0.5:
				img.set_pixel(x, y, c)
