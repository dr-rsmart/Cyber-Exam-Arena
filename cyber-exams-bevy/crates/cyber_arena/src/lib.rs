//! 3D arena rendering, PBR target nodes, picking, gizmos, and spatial VFX.
//!
//! Observes `cyber_core` state and events to drive the Bevy 3D scene while
//! keeping all gameplay rules strictly inside `cyber_domain` and `cyber_core`.

pub mod atmosphere;
pub mod audio;
pub mod camera;
pub mod lighting;
pub mod nodes;
pub mod vfx;
pub mod world;

use bevy::picking::mesh_picking::MeshPickingPlugin;
use bevy::prelude::*;
use cyber_core::{gameplay_input_active, AppState, FixedSimSet, UpdateSet};

pub use atmosphere::{CityDrone, SkylineNeonSign};
pub use audio::{AudioCue, AudioSynthBackend, AudioSynthResource, CyberAudioPlugin};
pub use lighting::{
    parse_hex_color, ArenaKeyLight, SceneColorFlash, SectorAccentLight, MAX_ACCENT_POINT_LIGHTS,
};
pub use nodes::{NodeMaterialPalette, NODE_POSITIONS};
pub use vfx::{LaserPulse, Lifetime, ShockwaveRing, SparkParticle, Velocity};
pub use world::ArenaAssets;

/// Plugin responsible for the 3D Cyber Arena scene, interactive target nodes,
/// orbital scanner camera, spatial VFX, and procedural audio cues.
pub struct CyberArenaPlugin;

impl Plugin for CyberArenaPlugin {
    fn build(&self, app: &mut App) {
        if !app.is_plugin_added::<MeshPickingPlugin>() {
            app.add_plugins(MeshPickingPlugin);
        }

        app.add_plugins(CyberAudioPlugin)
            .init_resource::<SceneColorFlash>()
            .add_systems(
                Startup,
                (
                    lighting::setup_arena_lighting,
                    world::setup_arena_world,
                    atmosphere::setup_living_city_atmosphere,
                    nodes::spawn_energy_nodes,
                    camera::setup_arena_camera,
                ),
            )
            .add_systems(
                Update,
                (
                    camera::title_camera_orbit.run_if(in_state(AppState::Title)),
                    camera::gameplay_camera_input.run_if(gameplay_input_active),
                )
                    .in_set(UpdateSet::InputGather),
            )
            .add_systems(
                Update,
                vfx::spawn_vfx_on_domain_outcome.in_set(UpdateSet::EventFanout),
            )
            .add_systems(
                Update,
                (
                    lighting::sync_sector_lighting,
                    lighting::animate_scene_color_flash,
                    world::sync_harmonic_gate_palette,
                    nodes::sync_nodes_from_session,
                    nodes::sync_node_hover_and_flash_materials,
                )
                    .chain()
                    .in_set(UpdateSet::PresentationSync),
            )
            .add_systems(
                FixedUpdate,
                (
                    vfx::fixed_physics_and_particles,
                    atmosphere::animate_living_city_atmosphere,
                )
                    .in_set(FixedSimSet::PhysicsAndParticles),
            )
            .add_systems(
                FixedUpdate,
                camera::fixed_camera_damping.in_set(FixedSimSet::CameraDamping),
            );

        tracing::info!("CyberArenaPlugin initialized");
    }
}
