//! Horde Breaker (Rust + Bevy) — Slice 0
//! Opção 1: Câmara Isométrica 3D + Low-Poly Estilizado ao Pôr-do-Sol + 2 000 inimigos em Flow Field.

use bevy::{
    core_pipeline::{bloom::Bloom, tonemapping::Tonemapping},
    diagnostic::{DiagnosticsStore, FrameTimeDiagnosticsPlugin},
    pbr::{DistanceFog, FogFalloff},
    prelude::*,
};
use hb_sim::HordeSim;
use std::path::Path;

const HORDE_COUNT: usize = 2000;
const ISLAND_RADIUS: f32 = 62.0;

#[derive(Resource)]
struct SimResource(HordeSim);

#[derive(Resource)]
struct GameState {
    fire_cooldown: f32,
    shake: f32,
    aim_world: Vec3,
    muzzle_flash_timer: f32,
}

#[derive(Component)]
struct Player;

#[derive(Component)]
struct MuzzleFlash;

#[derive(Component)]
struct IsoCamera;

#[derive(Component)]
struct EnemyVisual {
    index: usize,
}

#[derive(Component)]
struct Tracer {
    life: f32,
}

#[derive(Component)]
struct OceanSurface;

#[derive(Component)]
struct HudText;

fn resolve_assets_path() -> String {
    if Path::new("assets").exists() {
        "assets".to_string()
    } else {
        "../../assets".to_string()
    }
}

fn main() {
    App::new()
        .insert_resource(ClearColor(Color::srgb(0.11, 0.21, 0.28)))
        .insert_resource(AmbientLight {
            color: Color::srgb(0.45, 0.65, 0.78),
            brightness: 420.0,
        })
        .insert_resource(GameState {
            fire_cooldown: 0.0,
            shake: 0.0,
            aim_world: Vec3::new(0.0, 0.0, 5.0),
            muzzle_flash_timer: 0.0,
        })
        .add_plugins((
            DefaultPlugins
                .set(WindowPlugin {
                    primary_window: Some(Window {
                        title: "Horde Breaker (Rust + Bevy) — Slice 0 · 2 000 Inimigos".into(),
                        resolution: (1600.0, 900.0).into(),
                        ..default()
                    }),
                    ..default()
                })
                .set(AssetPlugin {
                    file_path: resolve_assets_path(),
                    ..default()
                }),
            FrameTimeDiagnosticsPlugin,
        ))
        .add_systems(Startup, setup_world)
        .add_systems(
            Update,
            (
                player_movement_and_aim,
                weapon_firing,
                step_horde_and_sync,
                update_tracers_and_flash,
                animate_ocean,
                update_camera,
                update_hud,
            )
                .chain(),
        )
        .run();
}

fn setup_world(
    mut commands: Commands,
    asset_server: Res<AssetServer>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    // 1. Inicializar simulação da horda (2 000 inimigos)
    let mut sim = HordeSim::new(HORDE_COUNT, ISLAND_RADIUS, 20261228);

    // 2. Ilha Low-Poly (praia + platô interior + falésias rochosas)
    let sand_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.86, 0.70, 0.45),
        perceptual_roughness: 0.92,
        ..default()
    });
    let grass_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.32, 0.48, 0.28),
        perceptual_roughness: 0.9,
        ..default()
    });
    let rock_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.34, 0.31, 0.30),
        perceptual_roughness: 0.95,
        ..default()
    });
    let wood_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.42, 0.27, 0.16),
        perceptual_roughness: 0.85,
        ..default()
    });
    let flare_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.15, 1.0, 0.45),
        emissive: LinearRgba::rgb(0.4, 6.0, 1.6),
        ..default()
    });

    // Praia base
    commands.spawn((
        Mesh3d(meshes.add(Cylinder::new(ISLAND_RADIUS, 2.2))),
        MeshMaterial3d(sand_mat),
        Transform::from_xyz(0.0, -1.1, 0.0),
    ));
    // Platô interior verde
    commands.spawn((
        Mesh3d(meshes.add(Cylinder::new(ISLAND_RADIUS * 0.62, 0.35))),
        MeshMaterial3d(grass_mat.clone()),
        Transform::from_xyz(0.0, -0.05, 0.0),
    ));

    // Mar estilizado ao redor
    commands.spawn((
        Mesh3d(meshes.add(Plane3d::default().mesh().size(520.0, 520.0))),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgb(0.07, 0.34, 0.44),
            perceptual_roughness: 0.22,
            metallic: 0.15,
            ..default()
        })),
        Transform::from_xyz(0.0, -0.65, 0.0),
        OceanSurface,
    ));

    // Falésias / rochas táticas (registadas no FlowField para a horda contornar!)
    let rock_mesh = meshes.add(Cuboid::new(1.0, 1.0, 1.0));
    let rocks = [
        (-16.0, -10.0, 5.0, 4.5),
        (18.0, -14.0, 5.5, 5.0),
        (-22.0, 15.0, 6.0, 4.0),
        (20.0, 16.0, 5.0, 5.5),
        (0.0, -26.0, 7.0, 6.0),
        (-34.0, -2.0, 6.5, 5.0),
        (34.0, 4.0, 6.0, 6.0),
    ];
    for (rx, rz, rad, h) in rocks {
        sim.flow.block_circle(rx, rz, rad * 0.62);
        commands.spawn((
            Mesh3d(rock_mesh.clone()),
            MeshMaterial3d(rock_mat.clone()),
            Transform::from_xyz(rx, h * 0.45, rz)
                .with_scale(Vec3::new(rad, h, rad * 0.85))
                .with_rotation(Quat::from_rotation_y(rx * 0.2)),
        ));
    }

    // Cais de extração + sinalizador verde a norte
    commands.spawn((
        Mesh3d(meshes.add(Cuboid::new(6.0, 0.5, 18.0))),
        MeshMaterial3d(wood_mat.clone()),
        Transform::from_xyz(0.0, 0.15, -ISLAND_RADIUS - 4.0),
    ));
    commands.spawn((
        Mesh3d(meshes.add(Cylinder::new(0.45, 3.2))),
        MeshMaterial3d(flare_mat),
        Transform::from_xyz(0.0, 1.8, -ISLAND_RADIUS - 11.0),
    ));

    // Palmeiras estilizadas
    let trunk_mesh = meshes.add(Cylinder::new(0.28, 5.2));
    let crown_mesh = meshes.add(Cone::new(2.2, 1.8));
    for i in 0..14 {
        let a = (i as f32) * std::f32::consts::TAU / 14.0 + 0.25;
        let r = 30.0 + ((i * 7) % 16) as f32;
        let px = a.cos() * r;
        let pz = a.sin() * r;
        commands.spawn((
            Mesh3d(trunk_mesh.clone()),
            MeshMaterial3d(wood_mat.clone()),
            Transform::from_xyz(px, 2.5, pz).with_rotation(Quat::from_rotation_z(0.12)),
        ));
        commands.spawn((
            Mesh3d(crown_mesh.clone()),
            MeshMaterial3d(grass_mat.clone()),
            Transform::from_xyz(px - 0.3, 5.2, pz),
        ));
    }

    // 3. Herói 01: O Veterano (modelo GLB do Blender + Metralhadora Pesada)
    let hero_scene = asset_server.load(GltfAssetLabel::Scene(0).from_asset("models/heroes/veteran.glb"));
    let weapon_scene = asset_server.load(GltfAssetLabel::Scene(0).from_asset("models/weapons/heavy_mg.glb"));

    commands
        .spawn((
            Transform::from_xyz(0.0, 0.0, 0.0),
            Visibility::default(),
            Player,
        ))
        .with_children(|parent| {
            parent.spawn((
                SceneRoot(hero_scene),
                Transform::from_xyz(0.0, 0.0, 0.0),
            ));
            parent.spawn((
                SceneRoot(weapon_scene),
                Transform::from_xyz(0.28, 1.12, 0.42),
            ));
            // Luz do clarão de disparo (Muzzle Flash)
            parent.spawn((
                PointLight {
                    color: Color::srgb(1.0, 0.62, 0.18),
                    intensity: 0.0,
                    range: 14.0,
                    ..default()
                },
                Transform::from_xyz(0.28, 1.18, 1.35),
                MuzzleFlash,
            ));
        });

    // 4. Horda Gigante: 2 000 inimigos partilhando 1 mesh + 1 material (auto-batched no GPU!)
    sim.spawn_ring(HORDE_COUNT, 15.0, ISLAND_RADIUS - 3.0);
    let enemy_mesh = meshes.add(Cuboid::new(0.72, 1.55, 0.52));
    let enemy_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.32, 0.48, 0.33),
        emissive: LinearRgba::rgb(0.12, 0.04, 0.01),
        perceptual_roughness: 0.85,
        ..default()
    });

    for (index, e) in sim.enemies.iter().enumerate() {
        commands.spawn((
            Mesh3d(enemy_mesh.clone()),
            MeshMaterial3d(enemy_mat.clone()),
            Transform::from_xyz(e.x, 0.8, e.z).with_rotation(Quat::from_rotation_y(e.yaw)),
            EnemyVisual { index },
        ));
    }

    commands.insert_resource(SimResource(sim));

    // 5. Sol Pôr-do-Sol (Teal & Orange — Opção 1)
    commands.spawn((
        DirectionalLight {
            color: Color::srgb(1.0, 0.68, 0.38),
            illuminance: 22_000.0,
            shadows_enabled: true,
            ..default()
        },
        Transform::from_xyz(42.0, 32.0, 28.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));

    // 6. Câmara Isométrica 3D com HDR + Bloom + AgX + Névoa Atmosférica
    commands.spawn((
        Camera3d::default(),
        Camera {
            hdr: true,
            ..default()
        },
        Tonemapping::AgX,
        Bloom {
            intensity: 0.28,
            ..default()
        },
        DistanceFog {
            color: Color::srgba(0.16, 0.28, 0.35, 1.0),
            falloff: FogFalloff::Exponential { density: 0.0065 },
            ..default()
        },
        Transform::from_xyz(0.0, 28.0, 24.0).looking_at(Vec3::ZERO, Vec3::Y),
        IsoCamera,
    ));

    // 7. HUD minimalista
    commands.spawn((
        Text::new("Horde Breaker Rust · Slice 0"),
        TextFont {
            font_size: 18.0,
            ..default()
        },
        TextColor(Color::srgb(0.95, 0.96, 0.98)),
        Node {
            position_type: PositionType::Absolute,
            top: Val::Px(14.0),
            left: Val::Px(16.0),
            ..default()
        },
        HudText,
    ));
}

fn player_movement_and_aim(
    time: Res<Time>,
    keys: Res<ButtonInput<KeyCode>>,
    windows: Query<&Window>,
    camera_q: Query<(&Camera, &GlobalTransform), With<IsoCamera>>,
    mut player_q: Query<&mut Transform, With<Player>>,
    mut state: ResMut<GameState>,
    mut sim: ResMut<SimResource>,
) {
    let dt = time.delta_secs();
    let Ok(mut p_tf) = player_q.get_single_mut() else {
        return;
    };

    // Reiniciar horda com R
    if keys.just_pressed(KeyCode::KeyR) {
        p_tf.translation = Vec3::ZERO;
        sim.0.enemies.clear();
        sim.0.kills = 0;
        sim.0.spawn_ring(HORDE_COUNT, 15.0, ISLAND_RADIUS - 3.0);
    }

    let mut move_dir = Vec3::ZERO;
    if keys.pressed(KeyCode::KeyW) || keys.pressed(KeyCode::ArrowUp) {
        move_dir.z -= 1.0;
    }
    if keys.pressed(KeyCode::KeyS) || keys.pressed(KeyCode::ArrowDown) {
        move_dir.z += 1.0;
    }
    if keys.pressed(KeyCode::KeyA) || keys.pressed(KeyCode::ArrowLeft) {
        move_dir.x -= 1.0;
    }
    if keys.pressed(KeyCode::KeyD) || keys.pressed(KeyCode::ArrowRight) {
        move_dir.x += 1.0;
    }

    if move_dir.length_squared() > 0.01 {
        let speed = if keys.pressed(KeyCode::ShiftLeft) { 12.5 } else { 9.2 };
        let candidate = p_tf.translation + move_dir.normalize() * speed * dt;
        let r = Vec2::new(candidate.x, candidate.z).length();
        if r < ISLAND_RADIUS - 2.0 && !sim.0.flow.is_blocked_world(candidate.x, candidate.z) {
            p_tf.translation.x = candidate.x;
            p_tf.translation.z = candidate.z;
        }
    }

    // Mira 360° pelo rato no plano Y = 0
    if let (Ok(win), Ok((cam, cam_gt))) = (windows.get_single(), camera_q.get_single()) {
        if let Some(cursor) = win.cursor_position() {
            if let Ok(ray) = cam.viewport_to_world(cam_gt, cursor) {
                if ray.direction.y.abs() > 1e-4 {
                    let t = -ray.origin.y / ray.direction.y;
                    if t > 0.0 {
                        let hit = ray.origin + ray.direction * t;
                        state.aim_world = Vec3::new(hit.x, 0.0, hit.z);
                        let look = state.aim_world - p_tf.translation;
                        if look.length_squared() > 0.01 {
                            let yaw = look.x.atan2(look.z);
                            p_tf.rotation = Quat::from_rotation_y(yaw);
                        }
                    }
                }
            }
        }
    }
}

fn weapon_firing(
    time: Res<Time>,
    mouse: Res<ButtonInput<MouseButton>>,
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    player_q: Query<&Transform, With<Player>>,
    mut state: ResMut<GameState>,
    mut sim: ResMut<SimResource>,
) {
    let dt = time.delta_secs();
    state.fire_cooldown = (state.fire_cooldown - dt).max(0.0);
    if !mouse.pressed(MouseButton::Left) || state.fire_cooldown > 0.0 {
        return;
    }
    let Ok(p_tf) = player_q.get_single() else {
        return;
    };

    // Metralhadora Pesada: 12 tiros/seg, perfura até 3 inimigos
    state.fire_cooldown = 1.0 / 12.0;
    state.shake = (state.shake + 0.22).min(0.75);
    state.muzzle_flash_timer = 0.045;

    let forward = (state.aim_world - p_tf.translation).normalize_or(Vec3::Z);
    let range = 42.0;
    let hits = sim.0.fire_ray(
        p_tf.translation.x,
        p_tf.translation.z,
        forward.x,
        forward.z,
        range,
        24.0,
        3,
    );

    let tracer_len = if let Some(last) = hits.last() {
        Vec2::new(last.x - p_tf.translation.x, last.z - p_tf.translation.z)
            .length()
            .clamp(3.0, range)
    } else {
        range
    };

    let start = p_tf.translation + Vec3::new(0.0, 1.15, 0.0) + forward * 1.1;
    let mid = start + forward * (tracer_len * 0.5);
    let yaw = forward.x.atan2(forward.z);

    commands.spawn((
        Mesh3d(meshes.add(Cuboid::new(0.11, 0.11, tracer_len))),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgb(1.0, 0.72, 0.2),
            emissive: LinearRgba::rgb(12.0, 4.5, 0.6),
            unlit: true,
            ..default()
        })),
        Transform::from_translation(mid).with_rotation(Quat::from_rotation_y(yaw)),
        Tracer { life: 0.055 },
    ));
}

fn step_horde_and_sync(
    time: Res<Time>,
    player_q: Query<&Transform, With<Player>>,
    mut sim: ResMut<SimResource>,
    mut enemies_q: Query<(&EnemyVisual, &mut Transform, &mut Visibility), Without<Player>>,
) {
    let dt = time.delta_secs().min(0.05);
    let t = time.elapsed_secs();
    let Ok(p_tf) = player_q.get_single() else {
        return;
    };

    sim.0.step(p_tf.translation.x, p_tf.translation.z, dt);
    sim.0.respawn_dead_on_coast(p_tf.translation.x, p_tf.translation.z, 24);

    for (ev, mut tf, mut vis) in &mut enemies_q {
        if let Some(e) = sim.0.enemies.get(ev.index) {
            if e.alive {
                *vis = Visibility::Visible;
                // Marcha/balanço procedural leve (zero esqueletos CPU!)
                let bob = (t * 8.5 + e.phase).sin().abs() * 0.16;
                let lean = (t * 8.5 + e.phase).cos() * 0.10;
                tf.translation = Vec3::new(e.x, 0.78 + bob, e.z);
                tf.rotation = Quat::from_rotation_y(e.yaw) * Quat::from_rotation_z(lean);
            } else {
                *vis = Visibility::Hidden;
            }
        }
    }
}

fn update_tracers_and_flash(
    time: Res<Time>,
    mut commands: Commands,
    mut state: ResMut<GameState>,
    mut tracers: Query<(Entity, &mut Tracer)>,
    mut flash_q: Query<&mut PointLight, With<MuzzleFlash>>,
) {
    let dt = time.delta_secs();
    for (ent, mut tr) in &mut tracers {
        tr.life -= dt;
        if tr.life <= 0.0 {
            commands.entity(ent).despawn();
        }
    }
    state.muzzle_flash_timer = (state.muzzle_flash_timer - dt).max(0.0);
    if let Ok(mut light) = flash_q.get_single_mut() {
        light.intensity = if state.muzzle_flash_timer > 0.0 { 45_000.0 } else { 0.0 };
    }
}

fn animate_ocean(time: Res<Time>, mut q: Query<&mut Transform, With<OceanSurface>>) {
    if let Ok(mut tf) = q.get_single_mut() {
        tf.translation.y = -0.68 + (time.elapsed_secs() * 1.4).sin() * 0.12;
    }
}

fn update_camera(
    time: Res<Time>,
    mut state: ResMut<GameState>,
    player_q: Query<&Transform, With<Player>>,
    mut cam_q: Query<&mut Transform, (With<IsoCamera>, Without<Player>)>,
) {
    let dt = time.delta_secs();
    let Ok(p_tf) = player_q.get_single() else {
        return;
    };
    let Ok(mut c_tf) = cam_q.get_single_mut() else {
        return;
    };

    // Camera Look-Ahead suave na direção da mira
    let aim_offset = (state.aim_world - p_tf.translation).clamp_length_max(12.0) * 0.25;
    let target = p_tf.translation + aim_offset;

    state.shake = (state.shake - dt * 2.8).max(0.0);
    let shake_vec = if state.shake > 0.01 {
        let t = time.elapsed_secs() * 48.0;
        Vec3::new(t.sin(), 0.0, (t * 1.3).cos()) * state.shake * 0.45
    } else {
        Vec3::ZERO
    };

    let desired_pos = target + Vec3::new(0.0, 28.0, 24.0) + shake_vec;
    c_tf.translation = c_tf.translation.lerp(desired_pos, (dt * 7.5).min(1.0));
    c_tf.look_at(target, Vec3::Y);
}

fn update_hud(
    diagnostics: Res<DiagnosticsStore>,
    sim: Res<SimResource>,
    mut q: Query<&mut Text, With<HudText>>,
) {
    let fps = diagnostics
        .get(&FrameTimeDiagnosticsPlugin::FPS)
        .and_then(|d| d.smoothed())
        .unwrap_or(0.0);
    if let Ok(mut text) = q.get_single_mut() {
        text.0 = format!(
            "HORDE BREAKER (RUST + BEVY) · SLICE 0\nFPS: {:>5.1}  |  Horda Viva: {}  |  Abates: {}\nWASD: Mover  ·  Shift: Correr  ·  Rato: Apontar  ·  Clique Esq.: Disparar  ·  R: Reiniciar",
            fps,
            sim.0.alive_count(),
            sim.0.kills
        );
    }
}
