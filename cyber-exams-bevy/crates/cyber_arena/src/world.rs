//! 3D Cyber Arena geometry: octagonal dais, perimeter pylons, deterministic
//! cyber-city skyline, and the Harmonic Gate boss core assembly.

use bevy::prelude::*;
use cyber_core::{
    ActiveSession, BossCoreHealth, CatalogResource, GateSurgeFlash, GyroRing, HarmonicGate,
};

use crate::lighting::{parse_hex_color, PPS_NAVY, SOVEREIGN_TURQUOISE};

/// Shared GPU asset handles reused across arena geometry and VFX.
///
/// Relying on Bevy `Handle<T>` reference counting avoids all manual GPU
/// disposal tracking.
#[derive(Resource, Debug, Clone)]
pub struct ArenaAssets {
    /// Shared unit cube mesh reused for skyline towers and pylons.
    pub unit_cube: Handle<Mesh>,
    /// Shared sphere mesh reused for sparks and energy cores.
    pub spark_sphere: Handle<Mesh>,
    /// Shared torus mesh reused for shockwave rings.
    pub shockwave_torus: Handle<Mesh>,
    /// Shared cylinder mesh reused for laser pulse beams.
    pub laser_cylinder: Handle<Mesh>,
    /// Shared dark architectural material for skyline towers.
    pub tower_material: Handle<StandardMaterial>,
    /// Shared emissive trim material for arena accents.
    pub accent_trim_material: Handle<StandardMaterial>,
    /// Shared portal disc material on the Harmonic Gate.
    pub gate_portal_material: Handle<StandardMaterial>,
}

/// Deterministic linear congruential generator for procedural skyline placement.
struct DetRng(u64);

impl DetRng {
    fn new(seed: u64) -> Self {
        Self(seed)
    }

    fn next_u32(&mut self) -> u32 {
        self.0 = self
            .0
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        (self.0 >> 32) as u32
    }

    fn next_f32(&mut self) -> f32 {
        let bits = self.next_u32() >> 8;
        bits as f32 / (1u32 << 24) as f32
    }

    fn range(&mut self, min: f32, max: f32) -> f32 {
        min + (max - min) * self.next_f32()
    }
}

/// Spawns the central octagonal dais, 4 perimeter pylons, deterministic
/// cyber-city skyline, and the Harmonic Gate on startup.
pub fn setup_arena_world(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let unit_cube = meshes.add(Cuboid::new(1.0, 1.0, 1.0));
    let spark_sphere = meshes.add(Sphere::new(0.12));
    let shockwave_torus = meshes.add(Torus::new(0.35, 0.45));
    let laser_cylinder = meshes.add(Cylinder::new(0.06, 1.0));

    let dais_material = materials.add(StandardMaterial {
        base_color: PPS_NAVY,
        metallic: 0.72,
        perceptual_roughness: 0.32,
        ..default()
    });
    let tower_material = materials.add(StandardMaterial {
        base_color: Color::srgb(0.055, 0.095, 0.19),
        metallic: 0.55,
        perceptual_roughness: 0.48,
        ..default()
    });
    let accent_trim_material = materials.add(StandardMaterial {
        base_color: SOVEREIGN_TURQUOISE,
        emissive: LinearRgba::rgb(0.0, 1.8, 1.6),
        metallic: 0.3,
        perceptual_roughness: 0.25,
        ..default()
    });
    let gate_portal_material = materials.add(StandardMaterial {
        base_color: Color::srgba(0.0, 0.85, 0.8, 0.75),
        emissive: LinearRgba::rgb(0.0, 2.2, 2.0),
        alpha_mode: AlphaMode::Blend,
        unlit: false,
        ..default()
    });

    commands.insert_resource(ArenaAssets {
        unit_cube: unit_cube.clone(),
        spark_sphere,
        shockwave_torus,
        laser_cylinder,
        tower_material: tower_material.clone(),
        accent_trim_material: accent_trim_material.clone(),
        gate_portal_material: gate_portal_material.clone(),
    });

    // 1. Central octagonal arena dais + luminous trim ring.
    let dais_mesh = meshes.add(Cylinder::new(10.5, 0.7).mesh().resolution(8));
    commands.spawn((
        Name::new("ArenaOctagonalDais"),
        Mesh3d(dais_mesh),
        MeshMaterial3d(dais_material.clone()),
        Transform::from_xyz(0.0, -0.35, -1.0),
    ));

    let trim_ring_mesh = meshes.add(Torus::new(10.35, 10.6));
    commands.spawn((
        Name::new("ArenaDaisTrimRing"),
        Mesh3d(trim_ring_mesh),
        MeshMaterial3d(accent_trim_material.clone()),
        Transform::from_xyz(0.0, 0.02, -1.0),
    ));

    // 2. Four perimeter pylons around the dais.
    let pylon_coords = [
        Vec3::new(-8.2, 2.4, -7.2),
        Vec3::new(8.2, 2.4, -7.2),
        Vec3::new(-8.2, 2.4, 5.2),
        Vec3::new(8.2, 2.4, 5.2),
    ];
    for (idx, pos) in pylon_coords.iter().enumerate() {
        commands.spawn((
            Name::new(format!("PerimeterPylon_{idx}")),
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(dais_material.clone()),
            Transform::from_translation(*pos).with_scale(Vec3::new(0.85, 4.8, 0.85)),
        ));
    }

    // 3. Deterministic procedural cyber-city skyline flanking towers.
    let mut rng = DetRng::new(0xC7B3_E5A1_0001);
    for i in 0..24u32 {
        let side = if i % 2 == 0 { -1.0 } else { 1.0 };
        let x = side * rng.range(16.0, 42.0);
        let z = rng.range(-48.0, 12.0);
        let width = rng.range(2.2, 5.5);
        let depth = rng.range(2.2, 5.5);
        let height = rng.range(8.0, 34.0);

        commands.spawn((
            Name::new(format!("SkylineTower_{i}")),
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(tower_material.clone()),
            Transform::from_xyz(x, height * 0.5 - 6.0, z)
                .with_scale(Vec3::new(width, height, depth)),
        ));
    }

    // 4. Harmonic Gate assembly (pedestal, twin pylons, 3 gyro rings, portal disc, boss core).
    let gate_origin = Vec3::new(0.0, 0.0, -9.5);
    let ring_outer = meshes.add(Torus::new(3.15, 3.32));
    let ring_mid = meshes.add(Torus::new(2.55, 2.7));
    let ring_inner = meshes.add(Torus::new(1.95, 2.08));
    let portal_disc = meshes.add(Cylinder::new(1.85, 0.08));
    let boss_prism = meshes.add(
        Sphere::new(0.95)
            .mesh()
            .ico(0)
            .unwrap_or_else(|_| Mesh::from(Sphere::new(0.95))),
    );

    commands
        .spawn((
            Name::new("HarmonicGate"),
            HarmonicGate,
            GateSurgeFlash(0.0),
            Transform::from_translation(gate_origin),
            Visibility::default(),
        ))
        .with_children(|parent| {
            // Pedestal
            parent.spawn((
                Name::new("GatePedestal"),
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(dais_material.clone()),
                Transform::from_xyz(0.0, 0.4, 0.0).with_scale(Vec3::new(7.4, 0.8, 2.4)),
            ));

            // Twin pylons
            for side in [-1.0_f32, 1.0_f32] {
                parent.spawn((
                    Name::new(if side < 0.0 {
                        "GatePylonLeft"
                    } else {
                        "GatePylonRight"
                    }),
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(dais_material.clone()),
                    Transform::from_xyz(side * 3.8, 3.6, 0.0).with_scale(Vec3::new(0.75, 6.4, 1.1)),
                ));
            }

            // 3 counter-rotating GyroRings
            let gyro_center = Vec3::new(0.0, 4.1, 0.0);
            parent.spawn((
                Name::new("GyroRingOuter"),
                GyroRing {
                    axis: Vec3::Z,
                    speed: 0.45,
                },
                Mesh3d(ring_outer),
                MeshMaterial3d(accent_trim_material.clone()),
                Transform::from_translation(gyro_center)
                    .with_rotation(Quat::from_rotation_x(std::f32::consts::FRAC_PI_2)),
            ));
            parent.spawn((
                Name::new("GyroRingMid"),
                GyroRing {
                    axis: Vec3::Y,
                    speed: -0.72,
                },
                Mesh3d(ring_mid),
                MeshMaterial3d(accent_trim_material.clone()),
                Transform::from_translation(gyro_center),
            ));
            parent.spawn((
                Name::new("GyroRingInner"),
                GyroRing {
                    axis: Vec3::X,
                    speed: 1.05,
                },
                Mesh3d(ring_inner),
                MeshMaterial3d(accent_trim_material.clone()),
                Transform::from_translation(gyro_center),
            ));

            // Portal disc
            parent.spawn((
                Name::new("GatePortalDisc"),
                Mesh3d(portal_disc),
                MeshMaterial3d(gate_portal_material),
                Transform::from_translation(gyro_center)
                    .with_rotation(Quat::from_rotation_x(std::f32::consts::FRAC_PI_2)),
            ));

            // BossCoreHealth icosahedron prism
            parent.spawn((
                Name::new("BossCorePrism"),
                BossCoreHealth { current: 5, max: 5 },
                GyroRing {
                    axis: Vec3::new(0.4, 1.0, 0.25).normalize_or_zero(),
                    speed: 0.85,
                },
                Mesh3d(boss_prism),
                MeshMaterial3d(accent_trim_material),
                Transform::from_translation(gyro_center),
            ));
        });
}

/// Reactively updates the Harmonic Gate accent and portal materials when the
/// active sector changes.
pub fn sync_harmonic_gate_palette(
    session: Option<Res<ActiveSession>>,
    catalog: Option<Res<CatalogResource>>,
    assets: Option<Res<ArenaAssets>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let (Some(session), Some(catalog), Some(assets)) = (session, catalog, assets) else {
        return;
    };
    if !session.is_changed() && !catalog.is_changed() {
        return;
    }

    let Some(campaign) = catalog.0.get(&session.state.campaign_id) else {
        return;
    };
    let Some(sector) = campaign
        .sectors
        .iter()
        .find(|s| s.index == session.state.sector_index)
    else {
        return;
    };

    let primary = parse_hex_color(&sector.accent_hex);
    let linear = LinearRgba::from(primary);

    if let Some(mat) = materials.get_mut(&assets.accent_trim_material) {
        mat.base_color = primary;
        mat.emissive = LinearRgba::rgb(linear.red * 2.0, linear.green * 2.0, linear.blue * 2.0);
    }
    if let Some(mat) = materials.get_mut(&assets.gate_portal_material) {
        mat.base_color = primary.with_alpha(0.7);
        mat.emissive = LinearRgba::rgb(linear.red * 2.4, linear.green * 2.4, linear.blue * 2.4);
    }
}
