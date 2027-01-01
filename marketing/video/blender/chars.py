# Two toy-style 3D students for the "One dream" video, drawn with Blender (Cycles, transparent background).
# The face is built from "decals": flat shapes (eyes, brows, mouth) laid onto the surface of the head, so every expression is a few numbers.
#   python3 chars.py <out-dir> [--only=m_excited,w_shocked] [--res=1500x1270] [--samples=48] [--list]
import bpy, bmesh, math, os, sys, json, time
from mathutils import Vector, Euler, Matrix

RX, RY, RZ = 1.0, 0.93, 1.04          # the head is an ellipsoid with these radii
PIVOT = Vector((0, 0.05, -0.90))      # the head turns about the neck

def srgb(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def hexc(h): return (srgb(int(h[1:3], 16) / 255), srgb(int(h[3:5], 16) / 255), srgb(int(h[5:7], 16) / 255), 1.0)

# ── the scene ───────────────────────────────────────────────────────────────────────────────────────────────────────
def fresh_scene(W, H, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try: bpy.ops.preferences.addon_enable(module='cycles')
    except Exception as e: print('cycles addon:', e)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.03
    sc.cycles.use_denoising = True
    try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception: pass
    sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 3; sc.cycles.glossy_bounces = 3; sc.cycles.transmission_bounces = 2
    sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.compression = 15
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    return sc

def link(ob): bpy.context.scene.collection.objects.link(ob); return ob

def principled(name, color, rough=0.5, metal=0.0, sss=0.0, sss_radius=(1.0, 0.35, 0.2), sss_scale=0.06, coat=0.0, sheen=0.0, spec=0.5, emit=None, emit_strength=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    def setin(k, v):
        if k in b.inputs: b.inputs[k].default_value = v
    setin('Base Color', color); setin('Roughness', rough); setin('Metallic', metal)
    setin('Specular IOR Level', spec)
    if sss: setin('Subsurface Weight', sss); setin('Subsurface Radius', sss_radius); setin('Subsurface Scale', sss_scale)
    if coat: setin('Coat Weight', coat); setin('Coat Roughness', 0.12)
    if sheen: setin('Sheen Weight', sheen); setin('Sheen Roughness', 0.5)
    if emit: setin('Emission Color', emit); setin('Emission Strength', emit_strength)
    return m

def mesh_obj(name, bm, mat, smooth=True, parent=None, subsurf=0):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); link(ob)
    if mat: ob.data.materials.append(mat)
    if subsurf:
        md = ob.modifiers.new('sub', 'SUBSURF'); md.levels = subsurf; md.render_levels = subsurf
    if parent is not None: ob.parent = parent; ob.matrix_parent_inverse = parent.matrix_world.inverted()
    return ob

# ── shapes ──────────────────────────────────────────────────────────────────────────────────────────────────────────
def sphere_bm(r=(1, 1, 1), c=(0, 0, 0), seg=48, rings=24):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    bmesh.ops.scale(bm, vec=Vector(r), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(c), verts=bm.verts)
    return bm

def cyl_bm(p0, p1, r0, r1=None, seg=28, caps=True):
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0; L = d.length
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r0, radius2=r0 if r1 is None else r1, depth=L)
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation((p0 + p1) / 2) @ rot, verts=bm.verts)
    return bm

def add_bm(dst, src):
    """Copy the geometry of src into dst."""
    me = bpy.data.meshes.new('tmp'); src.to_mesh(me); src.free(); dst.from_mesh(me); bpy.data.meshes.remove(me)

def capsule_bm(p0, p1, r, seg=28):
    bm = cyl_bm(p0, p1, r, seg=seg, caps=False)
    add_bm(bm, sphere_bm((r, r, r), p0, seg, 14)); add_bm(bm, sphere_bm((r, r, r), p1, seg, 14))
    return bm

# ── decals: flat shapes laid on the front of the head ────────────────────────────────────────────────────────────────
def surf(x, z, off=0.0):
    t = max(0.0, 1 - (x / RX) ** 2 - (z / RZ) ** 2)
    y = -RY * math.sqrt(t)
    n = Vector((x / RX ** 2, y / RY ** 2, z / RZ ** 2)); n.normalize()
    return Vector((x, y, z)) + n * off

def fan_bm(pts, off, rings=3):
    """A filled 2D shape (x, z points, round the edge) projected onto the head."""
    cx = sum(p[0] for p in pts) / len(pts); cz = sum(p[1] for p in pts) / len(pts)
    bm = bmesh.new(); n = len(pts)
    c = bm.verts.new(surf(cx, cz, off))
    ring = []
    for k in range(1, rings + 1):
        s = k / rings
        ring.append([bm.verts.new(surf(cx + (p[0] - cx) * s, cz + (p[1] - cz) * s, off)) for p in pts])
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((c, ring[0][i], ring[0][j]))
        for k in range(rings - 1):
            bm.faces.new((ring[k][i], ring[k][j], ring[k + 1][j], ring[k + 1][i]))
    for f in bm.faces:
        f.normal_update()
        if f.normal.y > 0: f.normal_flip()
    return bm

def ribbon_bm(path, widths, off, caps=True, cap_seg=14):
    """A line with thickness (x, z points and a width at each): brows, closed mouths, eyelid lines."""
    bm = bmesh.new(); L, R = [], []
    n = len(path)
    for i, (x, z) in enumerate(path):
        a = path[max(i - 1, 0)]; b = path[min(i + 1, n - 1)]
        tx, tz = b[0] - a[0], b[1] - a[1]; m = math.hypot(tx, tz) or 1; nx, nz = -tz / m, tx / m
        w = widths[i] / 2
        L.append(bm.verts.new(surf(x + nx * w, z + nz * w, off))); R.append(bm.verts.new(surf(x - nx * w, z - nz * w, off)))
    for i in range(n - 1): bm.faces.new((L[i], R[i], R[i + 1], L[i + 1]))
    for f in bm.faces:
        f.normal_update()
        if f.normal.y > 0: f.normal_flip()
    if caps:
        for (x, z), w in ((path[0], widths[0]), (path[-1], widths[-1])):
            circ = [(x + math.cos(a) * w / 2, z + math.sin(a) * w / 2) for a in [2 * math.pi * k / cap_seg for k in range(cap_seg)]]
            add_bm(bm, fan_bm(circ, off, 1))
    return bm

def ellipse(cx, cz, rx, rz, n=44, rot=0.0):
    c, s = math.cos(rot), math.sin(rot)
    return [(cx + rx * math.cos(a) * c - rz * math.sin(a) * s, cz + rx * math.cos(a) * s + rz * math.sin(a) * c) for a in [2 * math.pi * k / n for k in range(n)]]

def clip_below(pts, f):
    """Keep the part of a shape that lies below the line z = f(x)  (Sutherland-Hodgman with a line that may be tilted)."""
    out = []
    n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        da, db_ = f(a[0]) - a[1], f(b[0]) - b[1]          # >= 0 means below the line
        if da >= 0: out.append(a)
        if (da >= 0) != (db_ >= 0):
            t = da / (da - db_); out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out

def clip_above(pts, f):
    return [(x, 2 * f(x) - z) for x, z in clip_below([(x, 2 * f(x) - z) for x, z in pts], f)] if False else _clip_above(pts, f)

def _clip_above(pts, f):
    out = []; n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        da, db_ = a[1] - f(a[0]), b[1] - f(b[0])          # >= 0 means above the line
        if da >= 0: out.append(a)
        if (da >= 0) != (db_ >= 0):
            t = da / (da - db_); out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out

# ── the face ────────────────────────────────────────────────────────────────────────────────────────────────────────
DEF = dict(eye_open=1.0, lid_tilt=0.0, happy=0.0, arcs=0.0, closed=0.0, look=(0.0, 0.0), eye_size=1.0, pupil=1.0,
           brow_h=(0.0, 0.0), brow_tilt=(0.0, 0.0), brow_arch=0.5,
           mouth=dict(w=0.26, smile=0.3, open=0.0, teeth=False, tongue=False, o=0.0),
           blush=0.0, head=(0.0, 0.0, 0.0), arms='rest', headset=False, glow=(0.55, 0.78, 1.0), glow_w=150.0, exposure=1.0)   # head = (pitch, roll, yaw) in degrees

def build_face(mats, E):
    obs = []
    add = lambda name, bm, mat, smooth=True: obs.append(mesh_obj(name, bm, mat, smooth))
    eo, tilt, hp, arcs, closed = E['eye_open'], E['lid_tilt'], E['happy'], E['arcs'], E['closed']
    sz = E['eye_size']
    for side, key in ((-1, 0), (1, 1)):
        ex, ez = side * 0.365, 0.105
        rx, rz = 0.185 * sz, 0.225 * sz
        if arcs > 0.5:                                      # a happy closed eye: a curve bending up
            path = [(ex + side * 0 + (u - 0.5) * 0.36, ez - 0.02 + 0.10 * math.sin(math.pi * u)) for u in [k / 16 for k in range(17)]]
            add('eye_arc', ribbon_bm(path, [0.05 + 0.03 * math.sin(math.pi * k / 16) for k in range(17)], 0.012), mats['ink'])
            continue
        lx, lz = E['look']
        out = lambda x: (x - ex) * side                      # how far out from the middle of the eye (towards the ear)
        cover = 1.0 - eo
        zline = lambda x: ez + rz * (1 - 2 * cover) + tilt * 0.55 * out(x) * 1.0
        zlow = lambda x: ez - rz * (1 - 2 * min(hp, 1.0) * 0.55) + 0.0 * x
        if closed > 0.5:                                     # a closed eye: a line curving down
            path = [(ex + (u - 0.5) * 0.36, ez + 0.02 - 0.06 * math.sin(math.pi * u)) for u in [k / 16 for k in range(17)]]
            add('eye_shut', ribbon_bm(path, [0.05 + 0.02 * math.sin(math.pi * k / 16) for k in range(17)], 0.012), mats['ink'])
            continue
        sclera = ellipse(ex, ez, rx, rz)
        vis = clip_below(sclera, zline)
        if hp > 0.01: vis = _clip_above(vis, zlow)
        if len(vis) < 3: continue
        add('sclera', fan_bm(vis, 0.012, 3), mats['white'])
        # the iris and pupil follow where the eye looks, and are cut off by the lids the same way
        ir = 0.138 * sz
        icx, icz = ex + lx * 0.05 * sz, ez + lz * 0.06 * sz
        for name, r, mat, o in (('iris', ir, mats['iris'], 0.018), ('pupil', ir * 0.52 * E['pupil'], mats['pupilm'], 0.024)):
            poly = ellipse(icx, icz, r, r * 1.05, 32)
            poly = clip_below(poly, zline)
            if hp > 0.01: poly = _clip_above(poly, zlow)
            if len(poly) >= 3: add(name, fan_bm(poly, o, 2), mat)
        for (dx, dz, r) in ((-0.045, 0.06, 0.042), (0.04, -0.055, 0.02)):
            hx, hz = icx + dx * sz, icz + dz * sz
            if zline(hx) > hz + r * 0.6 and (hp <= 0.01 or hz - r * 0.6 > zlow(hx)):
                add('glint', fan_bm(ellipse(hx, hz, r, r, 16), 0.03, 1), mats['glint'])
        # the upper lid: a dark line along the cut (a lash line)
        if cover > 0.02 or abs(tilt) > 0.02:
            xs = [ex + side * (u - 0.5) * 2 * rx * 1.02 for u in [k / 14 for k in range(15)]]
            pts = [(x, zline(x)) for x in xs if (x - ex) ** 2 / (rx * 1.06) ** 2 + (zline(x) - ez) ** 2 / (rz * 1.06) ** 2 <= 1.02]
            if len(pts) >= 2: add('lash', ribbon_bm(pts, [0.045] * len(pts), 0.034), mats['ink'])
    # the brows
    for side, key in ((-1, 0), (1, 1)):
        h, t = E['brow_h'][key], E['brow_tilt'][key]
        zb = 0.105 + 0.335 + 0.17 * h
        xi, xo = side * 0.17, side * 0.60
        zi, zo = zb + 0.09 * t, zb - 0.06 * t
        arch = 0.05 + 0.07 * E['brow_arch']
        path = []
        for k in range(15):
            u = k / 14
            path.append((xi + (xo - xi) * u, zi + (zo - zi) * u + arch * math.sin(math.pi * u)))
        wd = [0.05 + 0.028 * math.sin(math.pi * k / 14) ** 0.6 for k in range(15)]
        add('brow', ribbon_bm(path, wd, 0.026), mats['hair'])
    # the mouth
    M = dict(DEF['mouth']); M.update(E['mouth'])
    w, sm, op = M['w'], M['smile'], M['open']
    zc = -0.40
    zu = lambda x: zc + (0.17 * sm) * (x / w) ** 2 if abs(x) <= w else zc
    if M['o'] > 0.01:
        ro = M['o']
        opening = ellipse(0, zc, 0.07 + 0.09 * ro, 0.08 + 0.13 * ro, 30)
        add('lip', fan_bm(ellipse(0, zc, 0.095 + 0.09 * ro, 0.105 + 0.13 * ro, 30), 0.012, 2), mats['lip'])
        add('mouth', fan_bm(opening, 0.018, 3), mats['mouth'])
        if M['tongue']: add('tongue', fan_bm(ellipse(0, zc - 0.05 - 0.07 * ro, 0.05 + 0.04 * ro, 0.04 + 0.04 * ro, 20), 0.024, 2), mats['tongue'])
    elif op > 0.03:
        xs = [-w + 2 * w * k / 26 for k in range(27)]
        gap = lambda x: op * 0.34 * max(0.0, 1 - (x / w) ** 2) ** 0.7
        upper = [(x, zu(x)) for x in xs]; lower = [(x, zu(x) - gap(x)) for x in reversed(xs[1:-1])]
        opening = upper + lower
        lipo = [(x * 1.10, (zu(x) + 0.012) ) for x in xs] + [(x * 1.10, zu(x) - gap(x) * 1.12 - 0.02) for x in reversed(xs[1:-1])]
        add('lip', fan_bm(lipo, 0.012, 2), mats['lip'])
        add('mouth', fan_bm(opening, 0.018, 4), mats['mouth'])
        if M['teeth']:
            th = lambda x: min(0.085, gap(x) * 0.55)
            teeth = [(x, zu(x) - 0.004) for x in xs] + [(x, zu(x) - 0.004 - th(x)) for x in reversed(xs[1:-1])]
            add('teeth', fan_bm(teeth, 0.024, 2), mats['white'])
        if M['tongue'] or op > 0.45:
            tw = 0.66 * w; tt = min(0.12, gap(0) * 0.6)
            txs = [-tw + 2 * tw * k / 16 for k in range(17)]
            tongue = [(x, zu(x) - gap(x) + 0.003) for x in txs] + [(x, zu(x) - gap(x) + 0.003 + tt * max(0.0, 1 - (x / tw) ** 2) ** 0.8) for x in reversed(txs[1:-1])]
            add('tongue', fan_bm(tongue, 0.026, 2), mats['tongue'])
    else:
        xs = [-w + 2 * w * k / 22 for k in range(23)]
        add('mouthline', ribbon_bm([(x, zu(x)) for x in xs], [0.042 - 0.016 * abs(x) / w for x in xs], 0.016), mats['lip'])
        if sm > 0.6:
            for s in (-1, 1): add('dimple', ribbon_bm([(s * (w + 0.03) + s * 0.0 + s * 0.03 * u, zu(w) + 0.05 - 0.06 * u - 0.02) for u in (0, 0.5, 1)], [0.025, 0.03, 0.025], 0.016), mats['lip'])
    # the cheeks
    if E['blush'] > 0.02:
        for s in (-1, 1): add('blush', fan_bm(ellipse(s * 0.56, -0.20, 0.16, 0.095, 24, rot=s * -0.25), 0.008, 3), mats['blush_a'](E['blush']))
    return obs

# ── the person ──────────────────────────────────────────────────────────────────────────────────────────────────────
def ik_elbow(S, H, pole, L1=1.55, L2=1.55):
    S, H = Vector(S), Vector(H); d = H - S; D = min(d.length, L1 + L2 - 0.02); dn = d.normalized(); H = S + dn * D
    a = (L1 ** 2 - L2 ** 2 + D ** 2) / (2 * D); h = math.sqrt(max(L1 ** 2 - a ** 2, 0.0))
    p = Vector(pole) - dn * Vector(pole).dot(dn); p = p.normalized() if p.length > 1e-4 else Vector((0, -1, 0))
    return S + dn * a + p * h, H

SHOULDER = 1.22
SHOULDER_Z = -2.62
# hands are given next to the head (head-local coordinates, the head turns about PIVOT); None = arm hidden behind the laptop
ARMS = {
    'rest':     dict(L=None, R=None),
    'up':       dict(L=((-1.90, -0.30, 1.05), (-1.0, 0.3, 0.0)), R=((1.90, -0.30, 1.05), (1.0, 0.3, 0.0))),
    'head':     dict(L=((-1.08, -0.35, 0.40), (-1.0, 0.3, 0.0)), R=((1.08, -0.35, 0.40), (1.0, 0.3, 0.0))),
    'forehead': dict(L=None, R=((0.28, -0.98, 0.56), (1.0, -0.2, -1.0))),
    'wave':     dict(L=None, R=((1.45, -1.00, 0.55), (0.6, 0.3, -1.0))),
}

def build_person(C, E, mats):
    root_head = bpy.data.objects.new('head_pivot', None); link(root_head); root_head.location = PIVOT
    root_head.empty_display_size = 0.01
    # the head turns about the pivot: parts are made where they are, then parented
    parts = []
    head = mesh_obj('head', sphere_bm((RX, RY, RZ), (0, 0, 0), 72, 36), mats['skin'], True); parts.append(head)
    # ears and nose
    for s in (-1, 1): parts.append(mesh_obj('ear', sphere_bm((0.075, 0.16, 0.22), (s * 0.985, 0.06, -0.03), 24, 12), mats['skin']))
    nose_c = surf(0, -0.12, 0.03)
    parts.append(mesh_obj('nose', sphere_bm((0.125, 0.105, 0.095), tuple(nose_c), 28, 14), mats['skin_d']))
    parts += build_face(mats, E)
    parts += build_hair(C, mats)
    if E['headset']: parts += build_headset(C, mats)
    for p in parts:
        p.parent = root_head; p.matrix_parent_inverse = root_head.matrix_world.inverted()
    pitch, roll, yaw = E['head']; root_head.rotation_euler = Euler((math.radians(pitch), math.radians(roll), math.radians(yaw)))
    # neck, body, collar, arms
    mesh_obj('neck', cyl_bm((0, 0.05, -1.70), (0, 0.05, -2.35), 0.34, 0.36), mats['skin_d'])
    mesh_obj('torso', sphere_bm((1.66, 0.88, 1.34), (0, 0.16, -3.52), 64, 32), mats['shirt'], True)
    torus_collar(mats)
    arms = ARMS[E['arms']]
    for side, key in ((-1, 'L'), (1, 'R')):
        S = Vector((side * SHOULDER, 0.12, SHOULDER_Z))
        mesh_obj('shoulder', sphere_bm((0.36, 0.34, 0.36), tuple(S), 28, 14), mats['shirt'])
        spec = arms[key]
        if spec is None:
            if E['arms'] == 'rest' or key == 'L':
                el = Vector((side * 1.86, 0.26, -3.55)); hd = Vector((side * 0.80, -0.50, -4.05))
                mesh_obj('upper', capsule_bm(S, el, 0.31), mats['shirt'])
                mesh_obj('fore', capsule_bm(el, hd, 0.26), mats['shirt'])
                mesh_obj('hand', sphere_bm((0.31, 0.27, 0.30), tuple(hd), 24, 12), mats['skin'])
            continue
        hand = PIVOT + Vector(spec[0]); pole = Vector(spec[1])
        el, hd = ik_elbow(S, hand, pole)
        mesh_obj('upper', capsule_bm(S, el, 0.30), mats['shirt'])
        mesh_obj('fore', capsule_bm(el, hd, 0.26), mats['shirt'])
        d = (hd - el).normalized()
        mesh_obj('hand', sphere_bm((0.31, 0.27, 0.34), tuple(hd + d * 0.10), 28, 14), mats['skin'])
        th = hd + d * 0.10 + Vector((-side * 0.24, -0.16, 0.05))
        mesh_obj('thumb', sphere_bm((0.13, 0.12, 0.17), tuple(th), 18, 10), mats['skin'])
    return head

def torus_collar(mats):
    bm = bmesh.new()
    n, m, R0, r0 = 40, 14, 0.46, 0.15
    vs = []
    for i in range(n):
        a = 2 * math.pi * i / n; row = []
        for j in range(m):
            b = 2 * math.pi * j / m
            x = (R0 + r0 * math.cos(b)) * math.cos(a) * 1.0; y = (R0 + r0 * math.cos(b)) * math.sin(a) * 0.95; z = r0 * math.sin(b) * 1.0
            row.append(bm.verts.new((x, y + 0.14, z - 2.22)))
        vs.append(row)
    for i in range(n):
        for j in range(m):
            bm.faces.new((vs[i][j], vs[(i + 1) % n][j], vs[(i + 1) % n][(j + 1) % m], vs[i][(j + 1) % m]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh_obj('collar', bm, mats['shirt_d'])

def hair_dome(r=1.09, c=(0, 0.07, 0.10), hair_line=lambda x: 0.50 - 0.34 * x * x, back_z=-0.20, seg=64, rings=32):
    bm = sphere_bm((r * 1.02, r * 1.0, r * 0.99), c, seg, rings)
    kill = []
    for v in bm.verts:
        x, y, z = v.co.x - c[0], v.co.y - c[1], v.co.z - c[2]
        front = (v.co.y - 0.0) < 0.0
        if z + c[2] < back_z: kill.append(v)
        elif front and z + c[2] < hair_line(v.co.x): kill.append(v)
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    return bm

def build_hair(C, mats):
    out = []
    style = C['hair_style']
    if style == 'curls':
        dome = hair_dome(1.10, (0, 0.08, 0.10), lambda x: 0.80 - 0.46 * x * x)
        ob = mesh_obj('hair', dome, mats['hair'], True)
        md = ob.modifiers.new('solid', 'SOLIDIFY'); md.thickness = 0.10; md.offset = 1.0
        md2 = ob.modifiers.new('sub', 'SUBSURF'); md2.levels = 1; md2.render_levels = 2
        out.append(ob)
        import random
        rnd = random.Random(5)
        for k in range(90):
            a = rnd.uniform(0, 2 * math.pi); e = rnd.uniform(0.05, 1.42)
            x = 1.16 * math.sin(e) * math.cos(a); y = 1.12 * math.sin(e) * math.sin(a) + 0.08; z = 1.12 * math.cos(e) + 0.10
            if y < -0.30 and z < 0.92 - 0.46 * x * x + 0.05: continue      # keep the forehead clear
            if z < -0.05: continue
            r = rnd.uniform(0.13, 0.20)
            out.append(mesh_obj('curl', sphere_bm((r, r, r * 0.95), (x, y, z), 16, 8), mats['hair']))
    elif style == 'bun':
        dome = hair_dome(1.09, (0, 0.10, 0.10), lambda x: 0.78 - 0.50 * x * x)
        ob = mesh_obj('hair', dome, mats['hair'], True)
        md = ob.modifiers.new('solid', 'SOLIDIFY'); md.thickness = 0.08; md.offset = 1.0
        md2 = ob.modifiers.new('sub', 'SUBSURF'); md2.levels = 1; md2.render_levels = 2
        out.append(ob)
        out.append(mesh_obj('bun', sphere_bm((0.50, 0.46, 0.44), (0.0, 0.60, 1.10), 40, 20), mats['hair']))
        bm = bmesh.new(); n, m, R0, r0 = 36, 10, 0.50, 0.075
        vs = []
        for i in range(n):
            a = 2 * math.pi * i / n; row = []
            for j in range(m):
                b = 2 * math.pi * j / m
                row.append(bm.verts.new(((R0 + r0 * math.cos(b)) * math.cos(a), (R0 + r0 * math.cos(b)) * math.sin(a) + 0.60, r0 * math.sin(b) + 0.80)))
            vs.append(row)
        for i in range(n):
            for j in range(m): bm.faces.new((vs[i][j], vs[(i + 1) % n][j], vs[(i + 1) % n][(j + 1) % m], vs[i][(j + 1) % m]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        out.append(mesh_obj('band', bm, mats['accent']))
        for s in (-1, 1): out.append(mesh_obj('side', sphere_bm((0.16, 0.22, 0.36), (s * 0.93, 0.22, 0.32), 20, 10), mats['hair']))
    return out

def build_headset(C, mats):
    out = []
    for s in (-1, 1):
        out.append(mesh_obj('cup', cyl_bm((s * 0.96, 0.06, -0.04), (s * 1.16, 0.06, -0.04), 0.27, 0.25), mats['dark']))
        out.append(mesh_obj('cupring', cyl_bm((s * 1.15, 0.06, -0.04), (s * 1.21, 0.06, -0.04), 0.17, 0.17), mats['accent']))
    # the band over the top of the head (a tube along an arc)
    pts = [(1.10 * math.cos(a) * 1.0, -0.06, 1.15 * math.sin(a) * 0.97 - 0.04) for a in [math.pi * k / 24 for k in range(25)]]
    bm = bmesh.new()
    prev = None; segs = []
    for i in range(len(pts) - 1): add_bm(bm, cyl_bm(pts[i], pts[i + 1], 0.062, seg=12, caps=False))
    for p in pts: add_bm(bm, sphere_bm((0.062, 0.062, 0.062), p, 12, 8))
    out.append(mesh_obj('band', bm, mats['dark']))
    # the microphone on a thin arm, curving round to the mouth
    arm = [(-1.17, 0.0, -0.20), (-1.12, -0.35, -0.42), (-0.90, -0.80, -0.62), (-0.55, -1.06, -0.66), (-0.26, -1.10, -0.62)]
    bm = bmesh.new()
    for i in range(len(arm) - 1): add_bm(bm, cyl_bm(arm[i], arm[i + 1], 0.035, seg=10, caps=False))
    out.append(mesh_obj('boom', bm, mats['dark']))
    out.append(mesh_obj('mic', sphere_bm((0.095, 0.075, 0.085), (-0.22, -1.11, -0.62), 20, 10), mats['dark']))
    return out

def build_laptop(mats):
    lid = bmesh.new(); bmesh.ops.create_cube(lid, size=1.0)
    bmesh.ops.scale(lid, vec=Vector((3.5, 0.10, 2.00)), verts=lid.verts)
    ob = mesh_obj('lid', lid, mats['lid'], True)
    bv = ob.modifiers.new('bevel', 'BEVEL'); bv.width = 0.09; bv.segments = 4
    ob.location = (0, -1.25, -3.85); ob.rotation_euler = (math.radians(-8), 0, 0)
    base = bmesh.new(); bmesh.ops.create_cube(base, size=1.0); bmesh.ops.scale(base, vec=Vector((3.5, 2.3, 0.12)), verts=base.verts)
    ob2 = mesh_obj('base', base, mats['silver_d'], True)
    bv2 = ob2.modifiers.new('bevel', 'BEVEL'); bv2.width = 0.05; bv2.segments = 3
    ob2.location = (0, -0.20, -4.95)
    dot = bmesh.new(); bmesh.ops.create_circle(dot, cap_ends=True, segments=32, radius=0.11)
    d = mesh_obj('dot', dot, mats['glow_dot'], False); d.location = (0, -1.30, -3.42); d.rotation_euler = (math.radians(90 - 8), 0, 0)

def add_lights(E):
    def area(name, loc, target, energy, size, color, shape='RECTANGLE', size_y=None):
        ld = bpy.data.lights.new(name, 'AREA'); ld.energy = energy; ld.size = size; ld.color = color[:3]
        if size_y: ld.shape = 'RECTANGLE'; ld.size_y = size_y
        ob = bpy.data.objects.new(name, ld); link(ob); ob.location = loc; ob.visible_camera = False
        ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    k = E.get('exposure', 1.0)
    area('key', (-4.5, -7.5, 5.0), (0, 0, -0.8), 560 * k, 6.0, (1.0, 0.94, 0.86))
    area('fill', (6.0, -6.0, 0.5), (0, 0, -1.0), 210 * k, 7.0, (0.80, 0.87, 1.0))
    area('rim', (3.5, 5.0, 3.5), (0, 0, -0.5), 480 * k, 4.0, (1.0, 1.0, 1.0))
    g = E['glow']; area('screen', (0, -0.95, -3.05), (0, 0.0, -0.7), E['glow_w'] * 1.5, 3.0, g, size_y=1.5)
    w = bpy.context.scene.world or bpy.data.worlds.new('w'); bpy.context.scene.world = w
    w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.9, 0.93, 1.0, 1); bg.inputs['Strength'].default_value = 0.30

def add_camera(W, H, width=5.6, zc=-1.60):
    cam = bpy.data.cameras.new('cam'); cam.lens = 85; cam.sensor_width = 36
    ob = bpy.data.objects.new('cam', cam); link(ob)
    D = width / (2 * math.tan(math.atan(18 / 85)))
    ob.location = (0, -D, zc); ob.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.scene.camera = ob

def make_mats(C, E):
    blush = lambda a: principled('blush', hexc('#E0667A'), 0.6, spec=0.2)
    m = {
        'skin': principled('skin', hexc(C['skin']), 0.55, sss=0.10, spec=0.35), 'skin_d': principled('skin_d', hexc(C['skin_d']), 0.58, sss=0.10, spec=0.3),
        'hair': principled('hair', hexc(C['hair']), 0.55, coat=0.0, sheen=0.15, spec=0.25), 'shirt': principled('shirt', hexc(C['shirt']), 0.85, sheen=0.15),
        'shirt_d': principled('shirt_d', hexc(C['shirt_d']), 0.85, sheen=0.1), 'accent': principled('accent', hexc(C['accent']), 0.45, coat=0.2),
        'white': principled('white', (0.96, 0.96, 0.98, 1), 0.22, coat=0.6), 'iris': principled('iris', hexc(C['iris']), 0.25, coat=1.0),
        'pupilm': principled('pupil', (0.01, 0.01, 0.012, 1), 0.15, coat=1.0), 'glint': principled('glint', (1, 1, 1, 1), 0.2, emit=(1, 1, 1, 1), emit_strength=6.0),
        'ink': principled('ink', hexc('#1D1410'), 0.5), 'lip': principled('lip', hexc(C['lip']), 0.4, coat=0.3),
        'mouth': principled('mouth', hexc('#4A0F1E'), 0.6), 'tongue': principled('tongue', hexc('#E4707C'), 0.5),
        'dark': principled('dark', hexc('#232B3E'), 0.4, coat=0.4), 'lid': principled('lid', hexc(C['lid']), 0.30, metal=0.9), 'silver': principled('silver', hexc('#D9DEE6'), 0.32, metal=0.85),
        'silver_d': principled('silver_d', hexc('#AEB6C4'), 0.4, metal=0.85), 'glow_dot': principled('dot', (1, 1, 1, 1), 0.3, emit=tuple(E['glow']) + (1,), emit_strength=3.0),
        'blush_a': blush,
    }
    return m

CHARS = {
    'man':   dict(skin='#9A6236', skin_d='#8A552E', hair='#0F0B09', shirt='#3F5FE0', shirt_d='#2C44B0', accent='#58CC02', iris='#4A2A14', lip='#7E3A30', hair_style='curls', lid='#4A5468'),
    'woman': dict(skin='#7E4B2F', skin_d='#6F4027', hair='#0F0B09', shirt='#FFC800', shirt_d='#E0A800', accent='#58CC02', iris='#3A2010', lip='#8C3440', hair_style='bun', lid='#C4CBD6'),
}

def P(**k):
    E = json.loads(json.dumps(DEF)); 
    for key, v in k.items():
        if key == 'mouth': E['mouth'].update(v)
        else: E[key] = v
    return E

# every picture: (character, expression)
POSES = {
    # the man
    'm_excited':    ('man', P(brow_h=(0.7, 0.7), brow_tilt=(0.1, 0.1), mouth=dict(w=0.31, smile=1.0, open=0.55, teeth=True, tongue=True), blush=0.5, head=(-2, -4, -3), glow=(0.55, 0.78, 1.0))),
    'm_shocked':    ('man', P(eye_size=1.14, pupil=0.7, brow_h=(1.0, 1.0), brow_tilt=(0.5, 0.5), look=(0.0, -0.4), mouth=dict(w=0.16, smile=-0.1, o=0.45), head=(-5, 0, 0), glow=(0.5, 0.65, 1.0), exposure=0.9)),
    'm_stare':      ('man', P(eye_open=0.78, brow_h=(0.1, 0.1), brow_tilt=(-0.35, -0.35), look=(0.0, -0.8), mouth=dict(w=0.17, smile=-0.25), head=(8, 2, 2), glow=(0.45, 0.62, 1.0), exposure=0.9)),
    'm_stress':     ('man', P(eye_open=0.55, lid_tilt=-0.1, brow_h=(0.4, 0.4), brow_tilt=(0.9, 0.9), look=(0.0, -0.3), mouth=dict(w=0.27, smile=-0.8, open=0.5, teeth=True), head=(4, -3, 0), arms='head', glow=(0.45, 0.6, 1.0), exposure=0.9)),
    'm_curious':    ('man', P(brow_h=(0.6, 0.0), brow_tilt=(0.4, -0.2), look=(0.2, -0.3), mouth=dict(w=0.20, smile=0.2, open=0.32), head=(-2, 8, 5), glow=(1.0, 0.85, 0.6), glow_w=90)),
    'm_curious_c':  ('man', P(brow_h=(0.6, 0.0), brow_tilt=(0.4, -0.2), look=(0.2, -0.3), mouth=dict(w=0.22, smile=0.25), head=(-2, 8, 5), glow=(1.0, 0.85, 0.6), glow_w=90)),
    'm_confident':  ('man', P(brow_h=(0.35, 0.35), mouth=dict(w=0.30, smile=0.9, open=0.0), blush=0.35, head=(-3, -2, 0), glow=(1.0, 0.92, 0.75), glow_w=70)),
    'm_confident_o': ('man', P(brow_h=(0.4, 0.4), mouth=dict(w=0.28, smile=0.8, open=0.45, teeth=True, tongue=True), blush=0.35, head=(-3, -2, 0), glow=(1.0, 0.92, 0.75), glow_w=70)),
    'm_happy':      ('man', P(arcs=1.0, brow_h=(0.7, 0.7), mouth=dict(w=0.34, smile=1.0, open=0.85, teeth=True, tongue=True), blush=0.8, head=(-4, 4, 3), glow=(1.0, 0.92, 0.75), glow_w=70)),
    'm_cheer':      ('man', P(arcs=1.0, brow_h=(0.8, 0.8), mouth=dict(w=0.34, smile=1.0, open=0.85, teeth=True, tongue=True), blush=0.8, head=(-8, -3, -3), arms='up', glow=(1.0, 0.92, 0.75), glow_w=70)),
    # the woman
    'w_excited':    ('woman', P(brow_h=(0.7, 0.7), brow_tilt=(0.1, 0.1), mouth=dict(w=0.31, smile=1.0, open=0.55, teeth=True, tongue=True), blush=0.5, headset=True, head=(-1, 4, 3), glow=(0.55, 0.78, 1.0))),
    'w_shocked':    ('woman', P(eye_size=1.14, pupil=0.7, brow_h=(1.0, 1.0), brow_tilt=(0.5, 0.5), look=(0.0, -0.4), mouth=dict(w=0.16, smile=-0.1, o=0.45), headset=True, head=(-5, 0, 0), glow=(0.5, 0.65, 1.0), exposure=0.9)),
    'w_speak':      ('woman', P(brow_h=(0.3, 0.3), mouth=dict(w=0.24, smile=0.35, open=0.55, teeth=True, tongue=True), headset=True, head=(0, 2, 2), glow=(0.5, 0.72, 1.0), exposure=0.95)),
    'w_speak_c':    ('woman', P(brow_h=(0.3, 0.3), mouth=dict(w=0.2, smile=0.3), headset=True, head=(0, 2, 2), glow=(0.5, 0.72, 1.0), exposure=0.95)),
    'w_hesitate':   ('woman', P(eye_open=0.85, brow_h=(0.5, 0.5), brow_tilt=(0.8, 0.8), look=(-0.7, 0.6), mouth=dict(w=0.15, smile=-0.35, open=0.15), headset=True, head=(2, -6, -4), glow=(0.45, 0.6, 1.0), exposure=0.9)),
    'w_frustrated': ('woman', P(closed=1.0, brow_h=(0.1, 0.1), brow_tilt=(-0.7, -0.7), mouth=dict(w=0.26, smile=-0.9, open=0.3, teeth=True), headset=True, head=(6, -4, -3), arms='forehead', glow=(0.45, 0.6, 1.0), exposure=0.9)),
    'w_discover':   ('woman', P(eye_size=1.16, pupil=1.15, brow_h=(1.0, 1.0), brow_tilt=(0.15, 0.15), look=(0.0, -0.15), mouth=dict(w=0.27, smile=0.9, open=0.75, teeth=True, tongue=True), blush=0.6, headset=True, head=(-2, 0, 0), glow=(1.0, 0.86, 0.6), glow_w=140)),
    'w_share':      ('woman', P(brow_h=(0.9, 0.9), brow_tilt=(0.2, 0.2), mouth=dict(w=0.27, smile=0.8, open=0.7, teeth=True, tongue=True), blush=0.5, headset=True, head=(-2, -6, -5), arms='wave', glow=(1.0, 0.9, 0.7), glow_w=120)),
    'w_share_c':    ('woman', P(brow_h=(0.9, 0.9), brow_tilt=(0.2, 0.2), mouth=dict(w=0.27, smile=0.9, open=0.16, teeth=True), blush=0.5, headset=True, head=(-2, -6, -5), arms='wave', glow=(1.0, 0.9, 0.7), glow_w=120)),
    'w_name':       ('woman', P(arcs=1.0, brow_h=(1.0, 1.0), mouth=dict(w=0.33, smile=1.0, open=1.0, teeth=True, tongue=True), blush=0.8, headset=True, head=(-8, 0, 0), arms='up', glow=(1.0, 0.9, 0.7), glow_w=130)),
    'w_confident':  ('woman', P(brow_h=(0.35, 0.35), mouth=dict(w=0.25, smile=0.7, open=0.5, teeth=True, tongue=True), blush=0.3, headset=True, head=(-3, 2, 2), glow=(1.0, 0.92, 0.75), glow_w=70)),
    'w_confident_c': ('woman', P(brow_h=(0.35, 0.35), mouth=dict(w=0.24, smile=0.8), blush=0.3, headset=True, head=(-3, 2, 2), glow=(1.0, 0.92, 0.75), glow_w=70)),
    'w_happy':      ('woman', P(arcs=1.0, brow_h=(0.7, 0.7), mouth=dict(w=0.34, smile=1.0, open=0.85, teeth=True, tongue=True), blush=0.8, headset=True, head=(-4, -4, -3), glow=(1.0, 0.92, 0.75), glow_w=70)),
    'w_cheer':      ('woman', P(arcs=1.0, brow_h=(0.8, 0.8), mouth=dict(w=0.34, smile=1.0, open=0.85, teeth=True, tongue=True), blush=0.8, headset=True, head=(-8, 3, 3), arms='up', glow=(1.0, 0.92, 0.75), glow_w=70)),
}

def render(name, out_dir, W, H, samples):
    char, E = POSES[name]; C = CHARS[char]
    sc = fresh_scene(W, H, samples)
    mats = make_mats(C, E)
    build_person(C, E, mats); build_laptop(mats); add_lights(E); add_camera(W, H)
    sc.render.filepath = os.path.join(out_dir, name + '.png')
    t0 = time.time(); bpy.ops.render.render(write_still=True)
    print(f'{name}: {time.time() - t0:.0f} s', flush=True)

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    opt = dict(a[2:].split('=', 1) if '=' in a else (a[2:], '1') for a in sys.argv[1:] if a.startswith('--'))
    if 'list' in opt: print(' '.join(POSES)); sys.exit()
    out_dir = args[0]; os.makedirs(out_dir, exist_ok=True)
    W, H = [int(v) for v in opt.get('res', '1500x1260').split('x')]
    for name in (opt['only'].split(',') if 'only' in opt else POSES):
        render(name, out_dir, W, H, int(opt.get('samples', 48)))
