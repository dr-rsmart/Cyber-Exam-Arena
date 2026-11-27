//! Orbital scanner camera rig with title-screen scenic tour, gameplay controls,
//! fixed-timestep damping, and trauma-squared shake.

use bevy::core_pipeline::bloom::Bloom;
use bevy::core_pipeline::tonemapping::Tonemapping;
use bevy::input::mouse::{MouseMotion, MouseWheel};
use bevy::pbr::{DistanceFog, FogFalloff};
use bevy::prelude::*;
use cyber_core::{CameraTrauma, HoveredNode, OrbitalCamera};

const CAMERA_FOCUS: Vec3 = Vec3::new(0.0, 2.2, -2.5);
const MIN_PITCH: f32 = 0.18;
const MAX_PITCH: f32 = 1.15;
const MIN_DIST: f32 = 10.0;
const MAX_DIST: f32 = 28.0;
const BASE_FOV_DEG: f32 = 46.0;
const FOCUS_FOV_DEG: f32 = 41.0;

/// Spawns the primary 3D orbital scanner camera on startup with HDR Bloom,
/// ACES Filmic tonemapping, and atmospheric cyber-mist fog.
pub fn setup_arena_camera(mut commands: Commands) {
    let initial = OrbitalCamera {
        yaw: 0.0,
        pitch: 0.34,
        dist: 17.5,
        target_yaw: 0.0,
        target_pitch: 0.34,
        target_dist: 17.5,
    };
    let pos = spherical_offset(initial.yaw, initial.pitch, initial.dist) + CAMERA_FOCUS;

    commands.spawn((
        Name::new("OrbitalScannerCamera"),
        Camera3d::default(),
        Camera {
            hdr: true,
            ..default()
        },
        Tonemapping::AcesFitted,
        Bloom::NATURAL,
        DistanceFog {
            color: Color::srgba(0.02, 0.08, 0.16, 1.0),
            falloff: FogFalloff::ExponentialSquared { density: 0.014 },
            ..default()
        },
        Projection::Perspective(PerspectiveProjection {
            fov: BASE_FOV_DEG.to_radians(),
            ..default()
        }),
        initial,
        CameraTrauma(0.0),
        Transform::from_translation(pos).looking_at(CAMERA_FOCUS, Vec3::Y),
    ));
}

/// Smooth scenic orbit tour active on [`cyber_core::AppState::Title`].
pub fn title_camera_orbit(time: Res<Time>, mut cameras: Query<&mut OrbitalCamera>) {
    let dt = time.delta_secs();
    for mut cam in &mut cameras {
        cam.target_yaw += dt * 0.14;
        cam.target_pitch = 0.36 + (time.elapsed_secs() * 0.25).sin() * 0.05;
        cam.target_dist = 18.5;
    }
}

/// Gameplay camera input: WASD/Arrow keys, right/middle mouse drag, wheel zoom,
/// plus mobile/tablet single-finger drag orbit and two-finger pinch-to-zoom.
///
/// Gated by [`cyber_core::gameplay_input_active`] so modals and pause screens
/// never bleed input into the camera rig.
pub fn gameplay_camera_input(
    time: Res<Time>,
    keys: Res<ButtonInput<KeyCode>>,
    mouse_buttons: Res<ButtonInput<MouseButton>>,
    touches: Res<Touches>,
    mut motion_events: EventReader<MouseMotion>,
    mut wheel_events: EventReader<MouseWheel>,
    mut cameras: Query<&mut OrbitalCamera>,
) {
    let dt = time.delta_secs();
    let mut yaw_delta = 0.0_f32;
    let mut pitch_delta = 0.0_f32;
    let mut dist_delta = 0.0_f32;

    if keys.pressed(KeyCode::KeyA) || keys.pressed(KeyCode::ArrowLeft) {
        yaw_delta -= 1.35 * dt;
    }
    if keys.pressed(KeyCode::KeyD) || keys.pressed(KeyCode::ArrowRight) {
        yaw_delta += 1.35 * dt;
    }
    if keys.pressed(KeyCode::KeyW) || keys.pressed(KeyCode::ArrowUp) {
        pitch_delta += 1.0 * dt;
    }
    if keys.pressed(KeyCode::KeyS) || keys.pressed(KeyCode::ArrowDown) {
        pitch_delta -= 1.0 * dt;
    }

    if mouse_buttons.pressed(MouseButton::Left)
        || mouse_buttons.pressed(MouseButton::Right)
        || mouse_buttons.pressed(MouseButton::Middle)
    {
        for ev in motion_events.read() {
            yaw_delta -= ev.delta.x * 0.0055;
            pitch_delta += ev.delta.y * 0.0045;
        }
    } else {
        motion_events.clear();
    }

    // Mobile & tablet touch gestures: 1-finger drag orbits, 2-finger pinch zooms
    let active_touches: Vec<_> = touches.iter().collect();
    if active_touches.len() == 1 {
        let delta = active_touches[0].delta();
        if delta.length_squared() > 0.25 {
            yaw_delta -= delta.x * 0.0065;
            pitch_delta += delta.y * 0.005;
        }
    } else if active_touches.len() >= 2 {
        let t0 = active_touches[0];
        let t1 = active_touches[1];
        let cur_dist = t0.position().distance(t1.position());
        let prev_dist = t0.previous_position().distance(t1.previous_position());
        let pinch_delta = cur_dist - prev_dist;
        if pinch_delta.abs() > 0.5 {
            dist_delta -= pinch_delta * 0.045;
        }
    }

    for ev in wheel_events.read() {
        dist_delta -= ev.y * 0.85;
    }

    if yaw_delta == 0.0 && pitch_delta == 0.0 && dist_delta == 0.0 {
        return;
    }

    for mut cam in &mut cameras {
        cam.target_yaw += yaw_delta;
        cam.target_pitch = (cam.target_pitch + pitch_delta).clamp(MIN_PITCH, MAX_PITCH);
        cam.target_dist = (cam.target_dist + dist_delta).clamp(MIN_DIST, MAX_DIST);
    }
}

/// Fixed-timestep exponential damping, portrait-aspect framing compensation,
/// dynamic focus FOV, and trauma-squared camera shake.
pub fn fixed_camera_damping(
    time: Res<Time>,
    windows: Query<&Window, With<bevy::window::PrimaryWindow>>,
    hovered_nodes: Query<(), With<HoveredNode>>,
    mut cameras: Query<(
        &mut OrbitalCamera,
        &mut CameraTrauma,
        &mut Transform,
        &mut Projection,
    )>,
) {
    let dt = time.delta_secs();
    let alpha = 1.0 - (-8.5 * dt).exp();
    let fov_alpha = 1.0 - (-5.5 * dt).exp();
    let t = time.elapsed_secs();
    let target_fov = if !hovered_nodes.is_empty() {
        FOCUS_FOV_DEG.to_radians()
    } else {
        BASE_FOV_DEG.to_radians()
    };

    // Pull camera back gently on narrow portrait phones/tablets so all 6 nodes fit cleanly
    let portrait_pullback = windows
        .get_single()
        .ok()
        .filter(|w| w.height() > 0.0)
        .map(|w| {
            let aspect = w.width() / w.height();
            if aspect < 0.85 {
                ((0.85 - aspect) * 14.0).clamp(0.0, 6.5)
            } else {
                0.0
            }
        })
        .unwrap_or(0.0);

    for (mut cam, mut trauma, mut transform, mut projection) in &mut cameras {
        cam.yaw += (cam.target_yaw - cam.yaw) * alpha;
        cam.pitch += (cam.target_pitch - cam.pitch) * alpha;
        cam.dist += ((cam.target_dist + portrait_pullback) - cam.dist) * alpha;

        if let Projection::Perspective(ref mut persp) = *projection {
            persp.fov += (target_fov - persp.fov) * fov_alpha;
        }

        trauma.0 = (trauma.0 - dt * 1.65).max(0.0);
        let shake = trauma.0 * trauma.0;

        let shake_offset = if shake > 0.0001 {
            Vec3::new(
                (t * 43.0).sin() * 0.45 * shake,
                (t * 59.0).cos() * 0.35 * shake,
                (t * 37.0).sin() * 0.25 * shake,
            )
        } else {
            Vec3::ZERO
        };

        let eye = CAMERA_FOCUS + spherical_offset(cam.yaw, cam.pitch, cam.dist) + shake_offset;
        let target = CAMERA_FOCUS + shake_offset * 0.35;
        *transform = Transform::from_translation(eye).looking_at(target, Vec3::Y);
    }
}

fn spherical_offset(yaw: f32, pitch: f32, dist: f32) -> Vec3 {
    let cos_p = pitch.cos();
    Vec3::new(
        dist * cos_p * yaw.sin(),
        dist * pitch.sin(),
        dist * cos_p * yaw.cos(),
    )
}
