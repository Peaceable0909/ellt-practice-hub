# The three glossy 3D words of the end card ("Prepare." "Practise." "Progress."), each on a transparent background.
#   python3 words.py <out-dir> <font.ttf> [--res=1400x420] [--samples=48] [--only=progress]
import bpy, os, sys, math, time

out_dir, font_path = sys.argv[1], sys.argv[2]
opt = dict(a[2:].split('=', 1) for a in sys.argv[3:] if a.startswith('--') and '=' in a)
W, H = [int(v) for v in opt.get('res', '1400x420').split('x')]
SAMPLES = int(opt.get('samples', 48))
ONLY = [w for w in opt.get('only', '').split(',') if w]       # draw just these words (prepare, practise, progress); all three if not given

def hexc(h):
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1.0,)

WORDS = [('Prepare.', '#FFFFFF', 0.30, 0.55), ('Practise.', '#FFC800', 0.35, 0.45), ('Progress.', '#2A4BD7', 0.32, 0.50)]   # text, colour, roughness, coat

def principled(name, color, rough, coat):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = color; b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.12
    return m

for text, colour, rough, coat in WORDS:
    if ONLY and text.lower().rstrip('.') not in ONLY: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try: bpy.ops.preferences.addon_enable(module='cycles')
    except Exception as e: print('cycles addon:', e)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
    try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception: pass
    sc.cycles.max_bounces = 5
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    font = bpy.data.fonts.load(font_path)
    c = bpy.data.curves.new(text, 'FONT'); c.body = text; c.font = font; c.size = 1.0
    c.extrude = 0.10; c.bevel_depth = 0.035; c.bevel_resolution = 4; c.align_x = 'CENTER'; c.align_y = 'CENTER'
    o = bpy.data.objects.new(text, c); bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(principled('w', hexc(colour), rough, coat))
    o.rotation_euler = (math.radians(90 - 7), math.radians(-3), math.radians(-5)); o.location = (0, 0, 0)     # stood up to face the camera, a little tilted
    # light: big soft key from the upper left, cool fill, a rim light from behind, and a soft sky
    def area(name, loc, size, energy, col=(1, 1, 1)):
        l = bpy.data.lights.new(name, 'AREA'); l.size = size; l.energy = energy; l.color = col
        ob = bpy.data.objects.new(name, l); bpy.context.scene.collection.objects.link(ob); ob.location = loc; ob.visible_camera = False
        ob.rotation_euler = (__import__('mathutils').Vector((0, 0, 0)) - __import__('mathutils').Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    area('key', (-4, -8, 6), 5, 900, (1.0, 0.96, 0.9)); area('fill', (6, -6, 1), 6, 260, (0.85, 0.92, 1.0)); area('rim', (2, 5, 4), 4, 500)
    w = bpy.data.worlds.new('w'); w.use_nodes = True; bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.9, 0.95, 1.0, 1); bg.inputs['Strength'].default_value = 0.6; sc.world = w
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = 5.2
    co = bpy.data.objects.new('cam', cam); bpy.context.scene.collection.objects.link(co); sc.camera = co
    co.location = (0, -10, 0); co.rotation_euler = (math.radians(90), 0, 0)
    sc.render.filepath = os.path.join(out_dir, text.lower().rstrip('.') + '.png')
    t0 = time.time(); bpy.ops.render.render(write_still=True)
    print(f'{text}: {time.time() - t0:.0f} s', flush=True)
