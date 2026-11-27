//! Event-driven 3D VFX (laser pulses, shockwave rings, spark particles) and
//! fixed-timestep physics/animation stepping.

use bevy::prelude::*;
use cyber_core::{
    CameraTrauma, DomainOutcomeEvent, EnergyNode, FloatBob, GateSurgeFlash, GyroRing, HitFlash,
    HitstopTimer, OrbitalCamera, RecoilSpring, SlotIndex,
};
use cyber_domain::GameEvent;

use crate::lighting::SceneColorFlash;
use crate::nodes::NODE_POSITIONS;
use crate::world::ArenaAssets;

/// Marker component for a transient laser beam pulse.
#[derive(Component, Debug, Default, Clone, Copy)]
pub struct LaserPulse;

/// Marker component for an expanding shockwave ring VFX entity.
#[derive(Component, Debug, Default, Clone, Copy)]
pub struct ShockwaveRing;

/// Marker component for a ballistic spark particle VFX entity.
#[derive(Component, Debug, Default, Clone, Copy)]
pub struct SparkParticle;

/// Remaining lifetime before a transient VFX entity is despawned.
#[derive(Component, Debug, Clone)]
pub struct Lifetime(pub Timer);

/// Linear velocity vector in world units per second.
#[derive(Component, Debug, Default, Clone, Copy)]
pub struct Velocity(pub Vec3);

/// Reacts to [`DomainOutcomeEvent`] in `UpdateSet::EventFanout` by spawning
/// spatial VFX and applying hit-flash, recoil, camera trauma, and hitstop.
#[allow(clippy::too_many_arguments)]
pub fn spawn_vfx_on_domain_outcome(
    mut commands: Commands,
    mut outcomes: EventReader<DomainOutcomeEvent>,
    assets: Option<Res<ArenaAssets>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    mut hitstop: Option<ResMut<HitstopTimer>>,
    mut color_flash: ResMut<SceneColorFlash>,
    mut cameras: Query<(&Transform, &mut CameraTrauma), With<OrbitalCamera>>,
    mut nodes: Query<(Entity, &SlotIndex, &mut RecoilSpring), With<EnergyNode>>,
    mut gates: Query<&mut GateSurgeFlash>,
) {
    let Some(assets) = assets else {
        return;
    };

    let camera_origin = cameras
        .get_single()
        .map_or(Vec3::new(0.0, 2.0, 12.0), |(t, _)| {
            t.translation + Vec3::new(0.0, -0.6, 0.0)
        });

    for outcome in outcomes.read() {
        match &outcome.0 {
            GameEvent::ShotFired { slot_index } => {
                if let Some(&target) = NODE_POSITIONS.get(*slot_index) {
                    spawn_laser_pulse(
                        &mut commands,
                        &assets,
                        &mut materials,
                        camera_origin,
                        target,
                    );
                }
            }
            GameEvent::RootLocked { slot_index, .. } => {
                trigger_node_impact(&mut commands, &mut nodes, *slot_index, 0.45, 0.16);
                if let Some(&pos) = NODE_POSITIONS.get(*slot_index) {
                    spawn_burst_vfx(
                        &mut commands,
                        &assets,
                        &mut materials,
                        pos,
                        LinearRgba::rgb(0.2, 3.2, 2.8),
                        12,
                    );
                }
                for mut flash in &mut gates {
                    flash.0 = flash.0.max(0.65);
                }
                color_flash.trigger_gold(0.45);
                add_camera_trauma(&mut cameras, 0.18);
            }
            GameEvent::PuzzleSolved { slot_index, .. } => {
                trigger_node_impact(&mut commands, &mut nodes, *slot_index, 0.65, 0.2);
                if let Some(&pos) = NODE_POSITIONS.get(*slot_index) {
                    spawn_burst_vfx(
                        &mut commands,
                        &assets,
                        &mut materials,
                        pos,
                        LinearRgba::rgb(0.4, 3.4, 1.8),
                        16,
                    );
                }
                for mut flash in &mut gates {
                    flash.0 = flash.0.max(0.85);
                }
                color_flash.trigger_gold(0.75);
                add_camera_trauma(&mut cameras, 0.28);
                if let Some(ref mut hs) = hitstop {
                    hs.0 = hs.0.max(0.04);
                }
            }
            GameEvent::SectorCleared { slot_index, .. } | GameEvent::Victory { slot_index, .. } => {
                trigger_node_impact(&mut commands, &mut nodes, *slot_index, 0.85, 0.25);
                if let Some(&pos) = NODE_POSITIONS.get(*slot_index) {
                    spawn_burst_vfx(
                        &mut commands,
                        &assets,
                        &mut materials,
                        pos,
                        LinearRgba::rgb(3.6, 2.5, 0.5),
                        22,
                    );
                }
                for mut flash in &mut gates {
                    flash.0 = 1.0;
                }
                color_flash.trigger_gold(1.0);
                add_camera_trauma(&mut cameras, 0.45);
                if let Some(ref mut hs) = hitstop {
                    hs.0 = hs.0.max(0.065);
                }
            }
            GameEvent::WrongHit {
                slot_index,
                is_game_over,
                ..
            } => {
                trigger_node_impact(&mut commands, &mut nodes, *slot_index, 0.75, 0.22);
                if let Some(&pos) = NODE_POSITIONS.get(*slot_index) {
                    spawn_burst_vfx(
                        &mut commands,
                        &assets,
                        &mut materials,
                        pos,
                        LinearRgba::rgb(3.4, 0.25, 0.3),
                        12,
                    );
                }
                color_flash.trigger_crimson_strobe(if *is_game_over { 1.0 } else { 0.75 });
                add_camera_trauma(&mut cameras, if *is_game_over { 0.85 } else { 0.45 });
                if let Some(ref mut hs) = hitstop {
                    hs.0 = hs.0.max(0.055);
                }
            }
            GameEvent::Timeout { is_game_over } => {
                for mut flash in &mut gates {
                    flash.0 = 1.0;
                }
                color_flash.trigger_crimson_strobe(if *is_game_over { 1.0 } else { 0.8 });
                add_camera_trauma(&mut cameras, if *is_game_over { 0.85 } else { 0.5 });
            }
            GameEvent::SurgeTick { .. } => {
                for mut flash in &mut gates {
                    flash.0 = flash.0.max(0.45);
                }
            }
        }
    }
}

fn trigger_node_impact(
    commands: &mut Commands,
    nodes: &mut Query<(Entity, &SlotIndex, &mut RecoilSpring), With<EnergyNode>>,
    slot_index: usize,
    recoil_impulse: f32,
    flash_secs: f32,
) {
    for (entity, slot, mut recoil) in nodes.iter_mut() {
        if usize::from(slot.0) == slot_index {
            recoil.0 = recoil_impulse;
            if let Some(mut entity_cmd) = commands.get_entity(entity) {
                entity_cmd.insert(HitFlash(Timer::from_seconds(flash_secs, TimerMode::Once)));
            }
        }
    }
}

fn add_camera_trauma(
    cameras: &mut Query<(&Transform, &mut CameraTrauma), With<OrbitalCamera>>,
    amount: f32,
) {
    for (_, mut trauma) in cameras.iter_mut() {
        trauma.0 = (trauma.0 + amount).clamp(0.0, 1.0);
    }
}

fn spawn_laser_pulse(
    commands: &mut Commands,
    assets: &ArenaAssets,
    materials: &mut Assets<StandardMaterial>,
    from: Vec3,
    to: Vec3,
) {
    let delta = to - from;
    let length = delta.length().max(0.1);
    let midpoint = (from + to) * 0.5;
    let rotation = Quat::from_rotation_arc(Vec3::Y, delta / length);

    let mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.2, 1.0, 0.95),
        emissive: LinearRgba::rgb(0.4, 3.5, 3.2),
        unlit: true,
        ..default()
    });

    commands.spawn((
        Name::new("LaserPulse"),
        LaserPulse,
        Lifetime(Timer::from_seconds(0.14, TimerMode::Once)),
        Mesh3d(assets.laser_cylinder.clone()),
        MeshMaterial3d(mat),
        Transform::from_translation(midpoint)
            .with_rotation(rotation)
            .with_scale(Vec3::new(1.0, length, 1.0)),
    ));
}

fn spawn_burst_vfx(
    commands: &mut Commands,
    assets: &ArenaAssets,
    materials: &mut Assets<StandardMaterial>,
    origin: Vec3,
    emissive: LinearRgba,
    spark_count: u32,
) {
    let mat = materials.add(StandardMaterial {
        base_color: Color::WHITE,
        emissive,
        unlit: true,
        ..default()
    });

    // Expanding shockwave ring
    commands.spawn((
        Name::new("ShockwaveRing"),
        ShockwaveRing,
        Lifetime(Timer::from_seconds(0.38, TimerMode::Once)),
        Mesh3d(assets.shockwave_torus.clone()),
        MeshMaterial3d(mat.clone()),
        Transform::from_translation(origin).with_scale(Vec3::splat(0.6)),
    ));

    // Deterministic radial spark burst
    for i in 0..spark_count {
        let angle = (i as f32 / spark_count as f32) * std::f32::consts::TAU;
        let elev = 1.8 + (i % 3) as f32 * 0.9;
        let speed = 3.2 + (i % 4) as f32 * 0.85;
        let velocity = Vec3::new(angle.cos() * speed, elev, angle.sin() * speed);

        commands.spawn((
            Name::new("SparkParticle"),
            SparkParticle,
            Velocity(velocity),
            Lifetime(Timer::from_seconds(0.55, TimerMode::Once)),
            Mesh3d(assets.spark_sphere.clone()),
            MeshMaterial3d(mat.clone()),
            Transform::from_translation(origin),
        ));
    }
}

/// Fixed-timestep animation, recoil damping, particle physics, and VFX cleanup.
#[allow(clippy::too_many_arguments)]
pub fn fixed_physics_and_particles(
    mut commands: Commands,
    time: Res<Time>,
    hitstop: Option<Res<HitstopTimer>>,
    mut nodes: Query<
        (&FloatBob, &mut RecoilSpring, &mut Transform),
        (
            With<EnergyNode>,
            Without<GyroRing>,
            Without<SparkParticle>,
            Without<ShockwaveRing>,
        ),
    >,
    mut gyros: Query<
        (&GyroRing, &mut Transform),
        (
            Without<EnergyNode>,
            Without<SparkParticle>,
            Without<ShockwaveRing>,
        ),
    >,
    mut flashes: Query<(Entity, &mut HitFlash)>,
    mut gates: Query<&mut GateSurgeFlash>,
    mut sparks: Query<
        (&mut Velocity, &mut Transform),
        (
            With<SparkParticle>,
            Without<EnergyNode>,
            Without<GyroRing>,
            Without<ShockwaveRing>,
        ),
    >,
    mut shockwaves: Query<
        &mut Transform,
        (
            With<ShockwaveRing>,
            Without<EnergyNode>,
            Without<GyroRing>,
            Without<SparkParticle>,
        ),
    >,
    mut lifetimes: Query<(Entity, &mut Lifetime)>,
) {
    if hitstop.as_deref().is_some_and(|hs| hs.0 > 0.0) {
        return;
    }

    let dt = time.delta_secs();
    let elapsed = time.elapsed_secs();

    // 1. FloatBob + RecoilSpring damping on EnergyNodes.
    let recoil_decay = (-10.0 * dt).exp();
    for (bob, mut recoil, mut transform) in &mut nodes {
        recoil.0 *= recoil_decay;
        if recoil.0.abs() < 0.001 {
            recoil.0 = 0.0;
        }
        let bob_y = bob.base_y + (elapsed * 2.1 + bob.phase).sin() * bob.amplitude;
        transform.translation.y = bob_y + recoil.0 * 0.35;
        let scale = 1.0 + recoil.0 * 0.22;
        transform.scale = Vec3::splat(scale);
    }

    // 2. Counter-rotating GyroRings.
    for (gyro, mut transform) in &mut gyros {
        let axis = gyro.axis.normalize_or_zero();
        if axis != Vec3::ZERO {
            transform.rotate_local_axis(Dir3::new_unchecked(axis), gyro.speed * dt);
        }
    }

    // 3. Decay GateSurgeFlash.
    for mut surge in &mut gates {
        surge.0 = (surge.0 - dt * 2.2).max(0.0);
    }

    // 4. Tick HitFlash timers and remove component when finished.
    for (entity, mut flash) in &mut flashes {
        flash.0.tick(time.delta());
        if flash.0.finished() {
            if let Some(mut entity_cmd) = commands.get_entity(entity) {
                entity_cmd.remove::<HitFlash>();
            }
        }
    }

    // 5. Ballistic gravity on SparkParticles.
    for (mut vel, mut transform) in &mut sparks {
        vel.0.y -= 9.8 * dt;
        transform.translation += vel.0 * dt;
    }

    // 6. Expand ShockwaveRings.
    for mut transform in &mut shockwaves {
        transform.scale += Vec3::splat(dt * 4.8);
    }

    // 7. Tick lifetimes and despawn expired VFX cleanly.
    for (entity, mut lifetime) in &mut lifetimes {
        lifetime.0.tick(time.delta());
        if lifetime.0.finished() {
            if let Some(entity_cmd) = commands.get_entity(entity) {
                entity_cmd.despawn_recursive();
            }
        }
    }
}
