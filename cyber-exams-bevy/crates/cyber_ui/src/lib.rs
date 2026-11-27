//! Pure Bevy UI HUD, campaign overlays, hint drawers, and SVG diagram pipeline.
//!
//! Uses `resvg` and `tiny-skia` to rasterize vector exam diagrams into GPU
//! `Image` assets rendered natively inside Bevy UI nodes.

pub mod hud;
pub mod keyboard;
pub mod modals;
pub mod node_plates;
pub mod responsive;
pub mod svg_loader;
pub mod theme;
pub mod title_screen;

use bevy::prelude::*;
use cyber_core::{gameplay_input_active, AppState, OverlayState, RunPhase, UpdateSet};

use crate::hud::{
    handle_hud_interactions, spawn_hud, sync_hud_from_session, sync_responsive_hud,
    ActiveBlueprintCache,
};
use crate::keyboard::{
    gameplay_slot_keyboard_input, in_run_utility_keyboard_input, sector_clear_keyboard_input,
    title_keyboard_input,
};
use crate::modals::{
    handle_modal_interactions, spawn_blueprint_zoom_modal, spawn_exam_ledger_drawer,
    spawn_game_over_modal, spawn_paused_modal, spawn_sector_clear_modal, spawn_victory_modal,
};
use crate::node_plates::{handle_node_plate_clicks, spawn_node_plates, sync_node_plates};
use crate::responsive::{sync_viewport_profile, ViewportProfile};
use crate::svg_loader::{DiagramRegistry, SvgImageAssetLoader};
use crate::title_screen::{handle_title_interactions, rebuild_sector_grid, spawn_title_screen};

/// Plugin responsible for all Bevy UI screens, HUD widgets, and exam diagrams.
pub struct CyberUiPlugin;

impl Plugin for CyberUiPlugin {
    fn build(&self, app: &mut App) {
        app.init_asset_loader::<SvgImageAssetLoader>()
            .insert_resource(DiagramRegistry::from_bundled_manifest())
            .init_resource::<ActiveBlueprintCache>()
            .init_resource::<ViewportProfile>()
            // State-scoped UI spawning
            .add_systems(OnEnter(AppState::Title), spawn_title_screen)
            .add_systems(OnEnter(AppState::InRun), (spawn_hud, spawn_node_plates))
            .add_systems(OnEnter(OverlayState::ExamLedger), spawn_exam_ledger_drawer)
            .add_systems(
                OnEnter(OverlayState::BlueprintZoom),
                spawn_blueprint_zoom_modal,
            )
            .add_systems(OnEnter(RunPhase::Paused), spawn_paused_modal)
            .add_systems(OnEnter(RunPhase::SectorClear), spawn_sector_clear_modal)
            .add_systems(OnEnter(RunPhase::Victory), spawn_victory_modal)
            .add_systems(OnEnter(RunPhase::GameOver), spawn_game_over_modal)
            // Unified keyboard input arbitration
            .add_systems(
                Update,
                (
                    title_keyboard_input.run_if(in_state(AppState::Title)),
                    sector_clear_keyboard_input.run_if(in_state(RunPhase::SectorClear)),
                    in_run_utility_keyboard_input.run_if(in_state(AppState::InRun)),
                    gameplay_slot_keyboard_input.run_if(gameplay_input_active),
                )
                    .in_set(UpdateSet::InputArbitration),
            )
            // UI button interaction handlers & responsive viewport tracking
            .add_systems(
                Update,
                (
                    sync_viewport_profile,
                    handle_title_interactions.run_if(in_state(AppState::Title)),
                    handle_hud_interactions.run_if(in_state(AppState::InRun)),
                    handle_node_plate_clicks.run_if(gameplay_input_active),
                    handle_modal_interactions.run_if(in_state(AppState::InRun)),
                )
                    .in_set(UpdateSet::InputGather),
            )
            // Presentation sync
            .add_systems(
                Update,
                (
                    rebuild_sector_grid.run_if(in_state(AppState::Title)),
                    sync_hud_from_session.run_if(in_state(AppState::InRun)),
                    sync_responsive_hud
                        .run_if(in_state(AppState::InRun).and(resource_changed::<ViewportProfile>)),
                    sync_node_plates.run_if(in_state(AppState::InRun)),
                )
                    .in_set(UpdateSet::PresentationSync),
            );

        tracing::info!("CyberUiPlugin initialized");
    }
}
