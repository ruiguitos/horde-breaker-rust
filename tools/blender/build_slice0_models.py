"""Gera os modelos base estilizados low-poly do Slice 0 no Blender 5.2 e exporta .glb para o Bevy.

Executar via:
  blender -b --factory-startup --python tools/blender/build_slice0_models.py
"""
import math
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parents[2]
BLEND_DIR = ROOT / "tools" / "blender" / "src"
HERO_DIR = ROOT / "assets" / "models" / "heroes"
WEAPON_DIR = ROOT / "assets" / "models" / "weapons"
ENEMY_DIR = ROOT / "assets" / "models" / "enemies"

for d in (BLEND_DIR, HERO_DIR, WEAPON_DIR, ENEMY_DIR):
    d.mkdir(parents=True, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name: str, rgba: tuple[float, float, float, float], roughness: float = 0.72, metallic: float = 0.0, emission: tuple[float, float, float, float] | None = None, emission_strength: float = 0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(name: str, loc: tuple[float, float, float], scale: tuple[float, float, float], mat, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    # Aspeto low-poly facetado limpo (Opção 1)
    for poly in obj.data.polygons:
        poly.use_smooth = False
    return obj


def add_cyl(name: str, loc: tuple[float, float, float], radius: float, depth: float, verts: int, mat, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = False
    return obj


def export_glb(path: Path):
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        export_apply=True,
        export_materials="EXPORT",
        export_yup=True,
    )


def build_veteran():
    """Herói 01: O Veterano (Fita Vermelha) — Low-Poly Estilizado (1.85 m)."""
    reset_scene()
    m_skin = make_mat("skin", (0.78, 0.56, 0.42, 1.0), roughness=0.75)
    m_vest = make_mat("vest", (0.16, 0.21, 0.16, 1.0), roughness=0.85)
    m_pants = make_mat("pants", (0.19, 0.17, 0.14, 1.0), roughness=0.9)
    m_boots = make_mat("boots", (0.08, 0.07, 0.06, 1.0), roughness=0.65)
    m_band = make_mat("headband", (0.86, 0.12, 0.10, 1.0), roughness=0.55)
    m_hair = make_mat("hair", (0.09, 0.07, 0.06, 1.0), roughness=0.85)

    # Botas e pernas
    add_box("Boot_L", (-0.16, 0.04, 0.12), (0.18, 0.28, 0.24), m_boots)
    add_box("Boot_R", (0.16, 0.04, 0.12), (0.18, 0.28, 0.24), m_boots)
    add_box("Leg_L", (-0.16, 0.0, 0.52), (0.20, 0.22, 0.62), m_pants)
    add_box("Leg_R", (0.16, 0.0, 0.52), (0.20, 0.22, 0.62), m_pants)

    # Tronco + colete tático + cinturão
    add_box("Torso", (0.0, 0.0, 1.12), (0.54, 0.30, 0.62), m_vest)
    add_box("Belt", (0.0, 0.0, 0.82), (0.56, 0.32, 0.10), m_boots)
    add_box("Pouch_L", (-0.18, 0.17, 0.96), (0.14, 0.08, 0.16), m_pants)
    add_box("Pouch_R", (0.18, 0.17, 0.96), (0.14, 0.08, 0.16), m_pants)

    # Braços musculados em postura de combate
    add_box("Arm_L", (-0.37, 0.08, 1.14), (0.17, 0.18, 0.52), m_skin, rot=(0.35, 0.0, 0.08))
    add_box("Arm_R", (0.37, 0.10, 1.14), (0.17, 0.18, 0.52), m_skin, rot=(0.45, 0.0, -0.08))

    # Cabeça, cabelo e icónica fita vermelha com pontas ao vento
    add_box("Head", (0.0, 0.0, 1.62), (0.30, 0.30, 0.34), m_skin)
    add_box("Hair", (0.0, -0.02, 1.77), (0.32, 0.32, 0.12), m_hair)
    add_box("Headband", (0.0, 0.0, 1.71), (0.33, 0.33, 0.07), m_band)
    add_box("Headband_Tail1", (-0.06, -0.26, 1.68), (0.06, 0.28, 0.05), m_band, rot=(-0.30, 0.0, 0.22))
    add_box("Headband_Tail2", (0.05, -0.24, 1.65), (0.06, 0.24, 0.05), m_band, rot=(-0.42, 0.0, -0.18))

    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_DIR / "veteran.blend"))
    export_glb(HERO_DIR / "veteran.glb")


def build_heavy_mg():
    """Arma 01: Metralhadora Pesada estilizada com cano emissivo na boca."""
    reset_scene()
    m_steel = make_mat("steel", (0.14, 0.16, 0.19, 1.0), roughness=0.45, metallic=0.8)
    m_dark = make_mat("gunmetal", (0.07, 0.08, 0.10, 1.0), roughness=0.55, metallic=0.6)
    m_ammo = make_mat("ammo_box", (0.20, 0.28, 0.16, 1.0), roughness=0.75)
    m_brass = make_mat("brass", (0.85, 0.65, 0.22, 1.0), roughness=0.35, metallic=0.9)

    add_box("Receiver", (0.0, 0.10, 0.0), (0.14, 0.56, 0.18), m_steel)
    add_box("Stock", (0.0, -0.32, -0.03), (0.10, 0.30, 0.14), m_dark)
    add_box("Grip", (0.0, -0.08, -0.15), (0.08, 0.10, 0.18), m_dark, rot=(0.25, 0.0, 0.0))
    add_box("AmmoBox", (-0.11, 0.14, -0.12), (0.12, 0.20, 0.16), m_ammo)
    add_box("AmmoBelt", (-0.07, 0.14, -0.02), (0.06, 0.10, 0.06), m_brass)
    add_cyl("Barrel_Main", (0.0, 0.62, 0.03), 0.032, 0.52, 8, m_dark, rot=(math.pi / 2.0, 0.0, 0.0))
    add_cyl("Barrel_Shroud", (0.0, 0.48, 0.03), 0.048, 0.26, 8, m_steel, rot=(math.pi / 2.0, 0.0, 0.0))
    add_cyl("Muzzle", (0.0, 0.90, 0.03), 0.042, 0.08, 8, m_dark, rot=(math.pi / 2.0, 0.0, 0.0))

    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_DIR / "heavy_mg.blend"))
    export_glb(WEAPON_DIR / "heavy_mg.glb")


def build_zombie_basic():
    """Inimigo base da horda: ultra low-poly (<120 triângulos) com olhos emissivos para 5 000+ instâncias."""
    reset_scene()
    m_skin = make_mat("z_skin", (0.34, 0.46, 0.34, 1.0), roughness=0.85)
    m_cloth = make_mat("z_cloth", (0.20, 0.18, 0.22, 1.0), roughness=0.92)
    m_eyes = make_mat("z_eyes", (1.0, 0.35, 0.08, 1.0), roughness=0.2, emission=(1.0, 0.35, 0.08, 1.0), emission_strength=4.0)

    add_box("Z_Leg_L", (-0.14, 0.0, 0.42), (0.16, 0.18, 0.84), m_cloth)
    add_box("Z_Leg_R", (0.14, 0.0, 0.42), (0.16, 0.18, 0.84), m_cloth)
    add_box("Z_Torso", (0.0, 0.05, 1.08), (0.44, 0.26, 0.56), m_cloth, rot=(0.18, 0.0, 0.0))
    add_box("Z_Arm_L", (-0.30, 0.28, 1.18), (0.13, 0.54, 0.13), m_skin, rot=(0.15, 0.0, 0.08))
    add_box("Z_Arm_R", (0.30, 0.28, 1.18), (0.13, 0.54, 0.13), m_skin, rot=(0.10, 0.0, -0.08))
    add_box("Z_Head", (0.0, 0.14, 1.54), (0.28, 0.28, 0.30), m_skin, rot=(0.12, 0.0, 0.05))
    add_box("Z_Eyes", (0.0, 0.285, 1.56), (0.16, 0.02, 0.04), m_eyes)

    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_DIR / "zombie_basic.blend"))
    export_glb(ENEMY_DIR / "zombie_basic.glb")


if __name__ == "__main__":
    build_veteran()
    build_heavy_mg()
    build_zombie_basic()
    print("BLENDER_EXPORT_OK")
