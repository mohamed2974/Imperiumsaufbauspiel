extends Node
## Startet das Spiel: Welt und Oberfläche anlegen, Spielstand laden oder neue Welt erschaffen.

const World := preload("res://scripts/world.gd")
const UI := preload("res://scripts/ui.gd")

var world: Node2D
var ui: Control

func _ready() -> void:
	world = World.new()
	add_child(world)
	var layer := CanvasLayer.new()
	layer.layer = 5
	add_child(layer)
	ui = UI.new()
	layer.add_child(ui)
	world.ui = ui
	ui.world = world
	if not Game.load_game():
		Game.new_game()
	ui.update_hud()
	if Game.intro:
		ui.show_intro()
	else:
		Game.msg("Willkommen zurück in deinem Reich. Tag %d." % Game.day, "good")

func _notification(what: int) -> void:
	# Beim Schließen oder wenn die App in den Hintergrund geht: speichern
	if what == NOTIFICATION_WM_CLOSE_REQUEST or what == NOTIFICATION_APPLICATION_PAUSED or what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		if Game.b.size():
			Game.save()
