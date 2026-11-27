//! Living cyber-city atmosphere: parallax flying drones, flickering neon skyline
//! signs, and harmonic heartbeat pulsing across the arena.

use bevy::prelude::*;

/// Ambient flying drone zipping across the distant skyline for parallax depth.
#[derive(Component, Debug, Clone, Copy)]
pub struct CityDrone {
    /// Orbital radius around the arena center.
    pub orbit_radius: f32,
    /// Cruising altitude above the arena floor.
    pub altitude: f32,
    /// Angular speed in radians per second.
    pub angular_speed: f32,
    /// Initial phase angle.
    pub phase: f32,
}

/// Flickering neon beacon mounted on distant skyscrapers.
#[derive(Component, Debug, Clone, Copy)]
pub struct SkylineNeonSign {
    /// Deterministic flicker frequency.
    pub freq: f32,
    /// Phase offset.
    pub phase: f32,
    /// Base HDR emissive color.
    pub base_emissive: LinearRgba,
}

/// Spawns ambient parallax drones and flickering rooftop neon signs on startup.
pub fn setup_living_city_atmosphere(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let drone_mesh = meshes.add(Cuboid::new(0.42, 0.14, 0.85));
    let drone_cyan = materials.add(StandardMaterial {
        base_color: Color::srgb(0.24, 0.9, 0.92),
        emissive: LinearRgba::new(0.4, 3.2, 3.4, 1.0),
        unlit: true,
        ..default()
    });
    let drone_gold = materials.add(StandardMaterial {
        base_color: Color::srgb(0.95, 0.78, 0.35),
        emissive: LinearRgba::new(3.4, 2.3, 0.5, 1.0),
        unlit: true,
        ..default()
    });

    for i in 0..10_usize {
        let f = i as f32;
        let orbit_radius = 26.0 + (i % 4) as f32 * 7.5;
        let altitude = 7.5 + (i % 5) as f32 * 3.8;
        let dir = if i % 2 == 0 { 1.0 } else { -1.0 };
        let angular_speed = dir * (0.14 + (i % 3) as f32 * 0.06);
        let phase = f * 0.63;
        let mat = if i % 3 == 0 {
            drone_gold.clone()
        } else {
            drone_cyan.clone()
        };

        commands.spawn((
            Name::new(format!("CityDrone_{i}")),
            CityDrone {
                orbit_radius,
                altitude,
                angular_speed,
                phase,
            },
            Mesh3d(drone_mesh.clone()),
            MeshMaterial3d(mat),
            Transform::from_xyz(
                orbit_radius * phase.cos(),
                altitude,
                orbit_radius * phase.sin(),
            ),
        ));
    }

    // Flickering distant neon skyline beacons
    let sign_mesh = meshes.add(Cuboid::new(1.8, 0.55, 0.25));
    for i in 0..12_usize {
        let side = if i % 2 == 0 { -1.0 } else { 1.0 };
        let row = (i / 2) as f32;
        let x = side * (22.0 + (i % 3) as f32 * 5.0);
        let y = 12.0 + (i % 4) as f32 * 4.2;
        let z = -8.0 - row * 7.5;
        let base_emissive = if i % 3 == 0 {
            LinearRgba::new(3.2, 2.1, 0.45, 1.0)
        } else {
            LinearRgba::new(0.25, 2.8, 3.1, 1.0)
        };
        let mat = materials.add(StandardMaterial {
            base_color: Color::srgb(0.9, 0.96, 1.0),
            emissive: base_emissive,
            unlit: true,
            ..default()
        });

        commands.spawn((
            Name::new(format!("SkylineNeonSign_{i}")),
            SkylineNeonSign {
                freq: 1.7 + (i % 5) as f32 * 0.9,
                phase: i as f32 * 1.37,
                base_emissive,
            },
            Mesh3d(sign_mesh.clone()),
            MeshMaterial3d(mat),
            Transform::from_xyz(x, y, z),
        ));
    }
}

/// Animates parallax city drones and organic neon skyline flicker.
pub fn animate_living_city_atmosphere(
    time: Res<Time>,
    mut drones: Query<(&CityDrone, &mut Transform)>,
    signs: Query<(&SkylineNeonSign, &MeshMaterial3d<StandardMaterial>)>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let t = time.elapsed_secs();

    for (drone, mut tf) in &mut drones {
        let angle = drone.phase + t * drone.angular_speed;
        let x = drone.orbit_radius * angle.cos();
        let z = drone.orbit_radius * angle.sin();
        let y = drone.altitude + (t * 1.4 + drone.phase).sin() * 0.65;
        tf.translation = Vec3::new(x, y, z);

        let next_angle = angle + drone.angular_speed * 0.1;
        let look_target = Vec3::new(
            drone.orbit_radius * next_angle.cos(),
            y,
            drone.orbit_radius * next_angle.sin(),
        );
        tf.look_at(look_target, Vec3::Y);
    }

    for (sign, mat_handle) in &signs {
        if let Some(mat) = materials.get_mut(&mat_handle.0) {
            let wave = (t * sign.freq + sign.phase).sin();
            let flicker = if wave > -0.78 {
                0.75 + 0.25 * (t * sign.freq * 2.3).cos().abs()
            } else {
                0.15
            };
            mat.emissive = sign.base_emissive * flicker;
        }
    }
}
