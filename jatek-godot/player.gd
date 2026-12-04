extends CharacterBody3D
## Játékos: billentyűzet + egér, kontroller és érintőképernyő (bal fél: mozgás, jobb fél: nézés).

const SPEED := 5.5
var cam: Camera3D
var pitch := 0.0
var move_id := -1
var look_id := -1
var move_origin := Vector2.ZERO
var touch_move := Vector2.ZERO

func _ready() -> void:
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.4
	cap.height = 1.7
	cs.shape = cap
	cs.position.y = 0.85
	add_child(cs)
	cam = Camera3D.new()
	cam.position.y = 1.55
	cam.fov = 80
	cam.near = 0.08
	add_child(cam)
	cam.make_current()
	var fl := SpotLight3D.new()
	fl.spot_range = 22.0
	fl.spot_angle = 26.0
	fl.light_energy = 6.0
	fl.light_color = Color(0.9, 0.95, 1.0)
	fl.shadow_enabled = true
	fl.light_volumetric_fog_energy = 2.0
	fl.position = Vector3(0.25, -0.2, 0)
	cam.add_child(fl)

func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		_look(e.relative * 0.0025)
	elif e is InputEventKey and e.pressed and e.physical_keycode == KEY_ESCAPE:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	elif e is InputEventScreenTouch:
		var left: bool = e.position.x < get_viewport().get_visible_rect().size.x * 0.5
		if e.pressed:
			if left and move_id == -1:
				move_id = e.index; move_origin = e.position; touch_move = Vector2.ZERO
			elif not left and look_id == -1:
				look_id = e.index
		else:
			if e.index == move_id: move_id = -1; touch_move = Vector2.ZERO
			if e.index == look_id: look_id = -1
	elif e is InputEventScreenDrag:
		if e.index == move_id: touch_move = ((e.position - move_origin) / 70.0).limit_length(1.0)
		elif e.index == look_id: _look(e.relative * 0.005)

func _look(d: Vector2) -> void:
	rotation.y -= d.x
	pitch = clamp(pitch - d.y, -1.2, 1.2)
	cam.rotation.x = pitch

func _dz(v: float) -> float:
	return 0.0 if abs(v) < 0.18 else v

func _physics_process(dt: float) -> void:
	var m := touch_move
	if Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP): m.y -= 1
	if Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN): m.y += 1
	if Input.is_physical_key_pressed(KEY_A): m.x -= 1
	if Input.is_physical_key_pressed(KEY_D): m.x += 1
	var turn := 0.0
	if Input.is_physical_key_pressed(KEY_LEFT): turn -= 1
	if Input.is_physical_key_pressed(KEY_RIGHT): turn += 1
	for pad in Input.get_connected_joypads():
		m.x += _dz(Input.get_joy_axis(pad, JOY_AXIS_LEFT_X))
		m.y += _dz(Input.get_joy_axis(pad, JOY_AXIS_LEFT_Y))
		turn += _dz(Input.get_joy_axis(pad, JOY_AXIS_RIGHT_X))
		pitch = clamp(pitch - _dz(Input.get_joy_axis(pad, JOY_AXIS_RIGHT_Y)) * 2.0 * dt, -1.2, 1.2)
		cam.rotation.x = pitch
		break
	rotation.y -= turn * 2.6 * dt
	m = m.limit_length(1.0)
	var dir := (transform.basis * Vector3(m.x, 0, m.y))
	velocity = Vector3(dir.x * SPEED, velocity.y - 20.0 * dt if not is_on_floor() else 0.0, dir.z * SPEED)
	move_and_slide()
