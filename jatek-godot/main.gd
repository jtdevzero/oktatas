extends Node3D
## Néma Állomás – Godot-próba: a webes játék pályaadataiból épít bejárható szintet.
## Asztali gépen Forward+ (SDFGI, térfogati köd, SSAO, SSR), weben Compatibility megjelenítővel fut.

const TILE := 2.0
const WALL_H := 3.2
const WALL_CH := "#%=&XS"
const DOOR_CH := "DRB"
const ENEMY_CH := "abcdeZW"
const BLOCK_CH := "otlTCpqL"

var levels: Array = []
var idx := 0
var root: Node3D
var player: CharacterBody3D
var doors: Array = []
var info: Label
var compat := false
var shot_path := ""
var frames := 0
var shot_pos: PackedStringArray = []

func _ready() -> void:
	compat = RenderingServer.get_rendering_device() == null
	levels = JSON.parse_string(FileAccess.get_file_as_string("res://levels.json"))
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--level="): idx = clampi(int(a.split("=")[1]) - 1, 0, levels.size() - 1)
		if a.begins_with("--shot="): shot_path = a.split("=")[1]
		if a.begins_with("--pos="): shot_pos = a.split("=")[1].split(",")
	_make_ui()
	load_level(idx)

func _make_ui() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	info = Label.new()
	info.position = Vector2(16, 12)
	info.add_theme_font_size_override("font_size", 18)
	info.add_theme_color_override("font_outline_color", Color.BLACK)
	info.add_theme_constant_override("outline_size", 6)
	layer.add_child(info)
	var b := Button.new()
	b.text = "Következő pálya"
	b.focus_mode = Control.FOCUS_NONE
	b.anchor_left = 1.0
	b.anchor_right = 1.0
	b.offset_left = -180
	b.offset_right = -16
	b.offset_top = 48
	b.offset_bottom = 92
	b.pressed.connect(func(): load_level((idx + 1) % levels.size()))
	layer.add_child(b)

func _unhandled_key_input(e: InputEvent) -> void:
	if e.pressed and not e.echo:
		if e.physical_keycode == KEY_PAGEDOWN: load_level((idx + 1) % levels.size())
		elif e.physical_keycode == KEY_PAGEUP: load_level((idx + levels.size() - 1) % levels.size())

# ---------- eljárással készült anyagok: panelosztás, szegecsek, kopás ----------
func _panel_material(base: Color, seed_n: int, metallic: float, rough: float, cell: int) -> StandardMaterial3D:
	var n := 256
	var noise := FastNoiseLite.new()
	noise.seed = seed_n
	noise.frequency = 0.03
	var alb := Image.create(n, n, true, Image.FORMAT_RGB8)
	var hgt := Image.create(n, n, false, Image.FORMAT_RGB8)
	var rgh := Image.create(n, n, true, Image.FORMAT_RGB8)
	for y in n:
		for x in n:
			var k := noise.get_noise_2d(x, y) * 0.5 + 0.5
			var fine := noise.get_noise_2d(x * 7.0, y * 7.0) * 0.5 + 0.5
			var ex: int = min(x % cell, cell - 1 - x % cell)
			var ey: int = min(y % cell, cell - 1 - y % cell)
			var edge: int = min(ex, ey)
			var h := 1.0
			if edge < 2: h = 0.0
			elif edge < 5: h = 0.6
			var rivet := 0.0
			if Vector2(ex - 10, ey - 10).length() < 3.0: rivet = 1.0
			var shade := (0.72 + 0.28 * k) * (0.55 + 0.45 * h) * (0.9 + 0.1 * fine)
			alb.set_pixel(x, y, Color(base.r * shade, base.g * shade, base.b * shade))
			var hv: float = clamp(h * 0.7 + rivet * 0.3 + fine * 0.06, 0.0, 1.0)
			hgt.set_pixel(x, y, Color(hv, hv, hv))
			var rv: float = clamp(rough + (k - 0.5) * 0.35 + (1.0 - h) * 0.3, 0.05, 1.0)
			rgh.set_pixel(x, y, Color(rv, rv, rv))
	alb.generate_mipmaps()
	rgh.generate_mipmaps()
	hgt.bump_map_to_normal_map(6.0)
	hgt.generate_mipmaps()
	var m := StandardMaterial3D.new()
	m.albedo_texture = ImageTexture.create_from_image(alb)
	m.roughness_texture = ImageTexture.create_from_image(rgh)
	m.roughness = 1.0
	m.normal_enabled = true
	m.normal_texture = ImageTexture.create_from_image(hgt)
	m.normal_scale = 1.2
	m.metallic = metallic
	m.metallic_specular = 0.6
	m.uv1_triplanar = true
	m.uv1_world_triplanar = true
	m.uv1_scale = Vector3.ONE * 0.5
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return m

func _glow_material(c: Color, energy: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.emission_enabled = true
	m.emission = c
	m.emission_energy_multiplier = energy
	return m

func _flat_material(c: Color, metallic: float, rough: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.metallic = metallic
	m.roughness = rough
	return m

# ---------- pálya felépítése ----------
func _ch(rows: Array, x: int, y: int) -> String:
	if y < 0 or y >= rows.size(): return "#"
	var r: String = rows[y]
	if x < 0 or x >= r.length(): return "#"
	return r[x]

func _solid(rows: Array, x: int, y: int) -> bool:
	return WALL_CH.contains(_ch(rows, x, y))

func _body(shape: Shape3D, pos: Vector3) -> void:
	var cs := CollisionShape3D.new()
	cs.shape = shape
	cs.position = pos
	root.get_node("Static").add_child(cs)

func _mesh(mesh: Mesh, mat: Material, pos: Vector3, parent: Node3D = null) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	(parent if parent else root).add_child(mi)
	return mi

func load_level(i: int) -> void:
	idx = i
	if root: root.queue_free()
	doors.clear()
	root = Node3D.new()
	add_child(root)
	var st := StaticBody3D.new()
	st.name = "Static"
	root.add_child(st)
	var def: Dictionary = levels[i]
	var rows: Array = def.rows
	var th: Dictionary = def.theme
	var h := rows.size()
	var w := 0
	for r in rows: w = max(w, r.length())
	var amb := Color(th.amb[0], th.amb[1], th.amb[2])
	var lamp := Color(th.lamp[0], th.lamp[1], th.lamp[2])
	var fog := Color(th.fog[0], th.fog[1], th.fog[2])
	_make_environment(amb, lamp, fog)

	var wall_cols := [Color(0.42, 0.47, 0.52), Color(0.36, 0.42, 0.36), Color(0.5, 0.42, 0.34), Color(0.4, 0.38, 0.48)]
	var wall_mats := []
	for k in 4: wall_mats.append(_panel_material(wall_cols[k].lerp(lamp, 0.15), 11 + k * 7 + i, 0.55, 0.45, 128 if k % 2 == 0 else 64))
	var floor_mat := _panel_material(Color(0.3, 0.32, 0.35), 91 + i, 0.35, 0.3, 64)
	var ceil_mat := _panel_material(Color(0.22, 0.24, 0.27), 57 + i, 0.4, 0.6, 128)
	var door_mat := _panel_material(Color(0.5, 0.55, 0.62), 5, 0.8, 0.3, 128)
	var prop_mat := _panel_material(Color(0.5, 0.4, 0.25), 33, 0.3, 0.6, 128)

	# padló-ütköző
	var size := Vector3(w * TILE, 0.4, h * TILE)
	var fs := BoxShape3D.new()
	fs.size = size
	_body(fs, Vector3(size.x / 2, -0.2, size.z / 2))

	# falak, padló, mennyezet: 2×2 csempés darabokban összevont hálók (a webes megjelenítő darabonként korlátozza a fények számát)
	var box := BoxMesh.new()
	box.size = Vector3(TILE, WALL_H, TILE)
	var slab := BoxMesh.new()
	slab.size = Vector3(TILE, 0.4, TILE)
	var wall_shape := BoxShape3D.new()
	wall_shape.size = box.size
	var tools := {}
	var mats := {"F": floor_mat, "C": ceil_mat}
	for k in 4: mats[str(k)] = wall_mats[k]
	var add := func(kind: String, x: int, y: int, mesh: Mesh, pos: Vector3) -> void:
		var key := "%s_%d_%d" % [kind, x / 2, y / 2]
		if not tools.has(key):
			var s := SurfaceTool.new()
			s.begin(Mesh.PRIMITIVE_TRIANGLES)
			tools[key] = s
		tools[key].append_from(mesh, 0, Transform3D(Basis(), pos))
	var lamps := 0
	for y in h:
		for x in w:
			var ch := _ch(rows, x, y)
			var c := Vector3((x + 0.5) * TILE, 0, (y + 0.5) * TILE)
			if WALL_CH.contains(ch):
				# csak az kell, ami mellett járható csempe van
				var open := false
				for d in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1), Vector2i(1, 1), Vector2i(-1, -1), Vector2i(1, -1), Vector2i(-1, 1)]:
					if not _solid(rows, x + d.x, y + d.y): open = true
				if not open: continue
				var k: int = max(0, "#%=&".find(ch))
				add.call(str(k), x, y, box, c + Vector3(0, WALL_H / 2, 0))
				_body(wall_shape, c + Vector3(0, WALL_H / 2, 0))
				if ch == "X": _exit_sign(rows, x, y, c)
				continue
			add.call("F", x, y, slab, c + Vector3(0, -0.2, 0))
			add.call("C", x, y, slab, c + Vector3(0, WALL_H + 0.2, 0))
			if DOOR_CH.contains(ch): _make_door(rows, x, y, c, ch, door_mat)
			elif ENEMY_CH.contains(ch): _make_enemy(ch, c)
			elif BLOCK_CH.contains(ch): _make_prop(ch, c, prop_mat)
			elif "hms rk123g$".contains(ch) and ch != " ": _make_pickup(ch, c)
			elif ">v<^".contains(ch): _spawn_player(c, [0.0, PI / 2, PI, -PI / 2][">v<^".find(ch)])
			# mennyezeti lámpák rácsban
			if x % 4 == 1 and y % 3 == 1 and not DOOR_CH.contains(ch):
				_make_lamp(c, lamp, lamps)
				lamps += 1
	for key in tools:
		tools[key].generate_tangents()
		_mesh(tools[key].commit(), mats[key.split("_")[0]], Vector3.ZERO)
	if shot_pos.size() >= 3 and player:
		player.position = Vector3(float(shot_pos[0]) * TILE, 0.05, float(shot_pos[1]) * TILE)
		player.rotation.y = -float(shot_pos[2]) - PI / 2
	info.text = "%d. szint: %s   ·   %s   ·   WASD + egér / kontroller / érintés   ·   PageUp/PageDown: pályaváltás" % [i + 1, def.name, "Compatibility (web)" if compat else "Forward+"]

func _make_environment(amb: Color, lamp: Color, fog: Color) -> void:
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color.BLACK
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = amb
	e.ambient_light_energy = 1.6 if compat else 0.5
	e.tonemap_mode = Environment.TONE_MAPPER_ACES
	e.tonemap_exposure = 1.1
	e.glow_enabled = true
	e.glow_intensity = 0.9
	e.glow_bloom = 0.15
	e.glow_hdr_threshold = 1.0
	e.fog_enabled = true
	e.fog_light_color = fog.lerp(lamp, 0.2) * 3.0
	e.fog_density = 0.012
	if not compat:
		e.ssao_enabled = true
		e.ssao_intensity = 2.5
		e.ssil_enabled = true
		e.ssr_enabled = true
		e.ssr_max_steps = 48
		e.sdfgi_enabled = true
		e.sdfgi_use_occlusion = true
		e.sdfgi_min_cell_size = 0.15
		e.sdfgi_energy = 1.4
		e.volumetric_fog_enabled = true
		e.volumetric_fog_density = 0.035
		e.volumetric_fog_albedo = Color(0.8, 0.9, 1.0).lerp(lamp, 0.4)
		e.volumetric_fog_gi_inject = 1.0
		e.volumetric_fog_length = 40.0
		e.fog_enabled = false
	var we := WorldEnvironment.new()
	we.environment = e
	root.add_child(we)

func _make_lamp(c: Vector3, col: Color, n: int) -> void:
	var m := BoxMesh.new()
	m.size = Vector3(0.9, 0.06, 0.3)
	_mesh(m, _glow_material(col, 4.0), c + Vector3(0, WALL_H - 0.03, 0))
	var l := OmniLight3D.new()
	l.position = c + Vector3(0, WALL_H - 0.5, 0)
	l.light_color = col
	l.light_energy = 2.2 if compat else 3.0
	l.omni_range = 8.0
	l.omni_attenuation = 1.3
	l.shadow_enabled = not compat or n % 4 == 0
	l.shadow_bias = 0.05
	l.light_volumetric_fog_energy = 1.5
	root.add_child(l)

func _exit_sign(rows: Array, x: int, y: int, c: Vector3) -> void:
	var g := _glow_material(Color(0.2, 1.0, 0.4), 3.0)
	for d in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
		if _solid(rows, x + d.x, y + d.y) or DOOR_CH.contains(_ch(rows, x + d.x, y + d.y)): continue
		var m := BoxMesh.new()
		m.size = Vector3(1.2 if d.x == 0 else 0.06, 2.2, 1.2 if d.y == 0 else 0.06)
		_mesh(m, g, c + Vector3(d.x * (TILE / 2 + 0.03), 1.2, d.y * (TILE / 2 + 0.03)))
		var l := OmniLight3D.new()
		l.position = c + Vector3(d.x * 1.6, 1.4, d.y * 1.6)
		l.light_color = Color(0.2, 1.0, 0.4)
		l.light_energy = 1.5
		l.omni_range = 5.0
		root.add_child(l)

func _make_door(rows: Array, x: int, y: int, c: Vector3, ch: String, mat: Material) -> void:
	var along_x := _solid(rows, x - 1, y) or _solid(rows, x + 1, y)
	var body := AnimatableBody3D.new()
	body.position = c + Vector3(0, WALL_H / 2, 0)
	if not along_x: body.rotation.y = PI / 2
	var m := BoxMesh.new()
	m.size = Vector3(TILE, WALL_H, 0.35)
	_mesh(m, mat, Vector3.ZERO, body)
	var strip := BoxMesh.new()
	strip.size = Vector3(TILE * 0.8, 0.12, 0.38)
	var col: Color = {"D": Color(0.3, 0.8, 1.0), "R": Color(1.0, 0.2, 0.2), "B": Color(0.25, 0.4, 1.0)}[ch]
	_mesh(strip, _glow_material(col, 3.0), Vector3(0, 0.2, 0), body)
	var cs := CollisionShape3D.new()
	var sh := BoxShape3D.new()
	sh.size = m.size
	cs.shape = sh
	body.add_child(cs)
	root.add_child(body)
	doors.append({"body": body, "base": body.position.y, "open": 0.0})

func _make_prop(ch: String, c: Vector3, mat: Material) -> void:
	var mesh: Mesh
	var hgt := 1.0
	var m: Material = mat
	match ch:
		"o":
			var cy := CylinderMesh.new()
			cy.top_radius = 0.4; cy.bottom_radius = 0.4; cy.height = 1.2
			mesh = cy; hgt = 1.2; m = _flat_material(Color(0.7, 0.15, 0.1), 0.7, 0.35)
		"l":
			var p := CylinderMesh.new()
			p.top_radius = 0.45; p.bottom_radius = 0.45; p.height = WALL_H
			mesh = p; hgt = WALL_H; m = _flat_material(Color(0.4, 0.42, 0.46), 0.8, 0.3)
		"p":
			var s := SphereMesh.new()
			s.radius = 0.55; s.height = 1.4
			mesh = s; hgt = 1.4; m = _flat_material(Color(0.12, 0.4, 0.15), 0.0, 0.8)
		"T", "C":
			var b := BoxMesh.new()
			b.size = Vector3(1.2, 1.1, 0.7)
			mesh = b; hgt = 1.1; m = _flat_material(Color(0.2, 0.22, 0.26), 0.7, 0.4)
			var scr := BoxMesh.new()
			scr.size = Vector3(0.9, 0.5, 0.05)
			_mesh(scr, _glow_material(Color(0.2, 0.9, 1.0), 2.5), c + Vector3(0, 1.35, 0))
		_:
			var b2 := BoxMesh.new()
			b2.size = Vector3(1.1, 1.1, 1.1) if ch == "t" else Vector3(1.5, 1.9 if ch == "L" else 0.7, 0.8)
			mesh = b2; hgt = b2.size.y
	_mesh(mesh, m, c + Vector3(0, hgt / 2, 0))
	var sh := BoxShape3D.new()
	sh.size = Vector3(1.0, hgt, 1.0)
	_body(sh, c + Vector3(0, hgt / 2, 0))

func _make_pickup(ch: String, c: Vector3) -> void:
	var cols := {"h": Color(0.2, 1, 0.3), "m": Color(1, 0.8, 0.2), "s": Color(0.3, 0.5, 1), "r": Color(1, 0.15, 0.15), "k": Color(0.2, 0.3, 1), "$": Color(0.9, 0.3, 1)}
	var col: Color = cols.get(ch, Color(1, 0.6, 0.2))
	var b := BoxMesh.new()
	b.size = Vector3(0.35, 0.35, 0.35)
	var mi := _mesh(b, _glow_material(col, 2.0), c + Vector3(0, 0.6, 0))
	mi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	mi.set_meta("spin", true)

func _make_enemy(ch: String, c: Vector3) -> void:
	# helykitöltő alakok: a próba a látványról szól, nem a harcról
	var eye := _glow_material(Color(1, 0.2, 0.1), 4.0)
	var hull := _flat_material(Color(0.25, 0.27, 0.3), 0.9, 0.3)
	var hgt := 1.7
	var mesh: Mesh
	if ch == "a" or ch == "d":
		var s := SphereMesh.new()
		s.radius = 0.4; s.height = 0.6
		mesh = s; hgt = 1.5 if ch == "a" else 0.4
		_mesh(mesh, hull, c + Vector3(0, hgt, 0))
	else:
		var cap := CapsuleMesh.new()
		cap.radius = 0.4 if ch == "b" else 0.7
		cap.height = 1.8 if ch == "b" else 2.6
		mesh = cap; hgt = cap.height - 0.4
		_mesh(mesh, hull, c + Vector3(0, cap.height / 2, 0))
	var e := SphereMesh.new()
	e.radius = 0.1; e.height = 0.2
	_mesh(e, eye, c + Vector3(0, hgt, 0.38))

func _spawn_player(c: Vector3, ang: float) -> void:
	player = CharacterBody3D.new()
	player.set_script(load("res://player.gd"))
	player.position = c + Vector3(0, 0.05, 0)
	player.rotation.y = -ang - PI / 2
	root.add_child(player)

func _process(dt: float) -> void:
	for d in doors:
		var near: bool = player != null and Vector2(player.position.x - d.body.position.x, player.position.z - d.body.position.z).length() < 3.4
		d.open = clamp(d.open + (dt if near else -dt) * 1.6, 0.0, 1.0)
		d.body.position.y = d.base + d.open * (WALL_H - 0.15)
	for n in root.get_children():
		if n.has_meta("spin"): n.rotation.y += dt * 2.0
	if shot_path != "":
		frames += 1
		if frames == 90:
			get_viewport().get_texture().get_image().save_png(shot_path)
			get_tree().quit()
