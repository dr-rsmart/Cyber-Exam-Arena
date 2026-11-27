//! Minimal single-writer ECS resources for `cyber_core`.

use bevy::prelude::*;
use cyber_domain::{CampaignCatalog, CommandLog, GameState, MasteryRecord};
use cyber_platform::{LaunchConfig, PersistencePort};

/// Storage key used to persist versioned [`cyber_domain::SaveData`].
pub const SAVE_STORAGE_KEY: &str = "cyber_exams_save_v1";

/// Validated campaign catalog resource.
#[derive(Resource, Debug, Clone, Default)]
pub struct CatalogResource(pub CampaignCatalog);

/// Single-writer active gameplay session resource.
#[derive(Resource, Debug, Clone)]
pub struct ActiveSession {
    /// Pure deterministic domain state.
    pub state: GameState,
    /// Currently selected 1-based starting sector on the title screen.
    pub selected_sector: usize,
    /// Whether audio output is muted.
    pub muted: bool,
    /// Per-puzzle mastery record for the active campaign.
    pub mastery: MasteryRecord,
    /// Deterministic command log for replay verification.
    pub command_log: CommandLog,
    /// Monotonic fixed-timestep simulation tick counter.
    pub fixed_tick: u64,
}

/// Remaining hitstop freeze duration in seconds (`<= 0.0` means inactive).
#[derive(Resource, Debug, Default, Clone, Copy, PartialEq)]
pub struct HitstopTimer(pub f32);

/// Platform-neutral persistence adapter resource.
#[derive(Resource)]
pub struct PersistenceResource(pub Box<dyn PersistencePort>);

/// Parsed launch configuration resource (CLI flags on native, URL query on WASM).
#[derive(Resource, Debug, Clone, Default, PartialEq, Eq)]
pub struct LaunchConfigResource(pub LaunchConfig);
