//! Binary composition root for Cyber Exams (Bevy ECS).
//!
//! Wires `cyber_domain`, `cyber_platform`, `cyber_core`, `cyber_arena`, and
//! `cyber_ui` into a single Native Desktop or WebAssembly (`wasm32`) Bevy
//! application with embedded campaign/diagram bootstrap data so both targets
//! boot instantly without filesystem panics.

#[cfg(feature = "dev-tools")]
use bevy::diagnostic::LogDiagnosticsPlugin;
use bevy::diagnostic::{EntityCountDiagnosticsPlugin, FrameTimeDiagnosticsPlugin};
use bevy::log::{Level, LogPlugin};
use bevy::prelude::*;
use cyber_arena::CyberArenaPlugin;
use cyber_core::{
    ActiveSession, AppState, CatalogResource, CyberCorePlugin, LaunchConfigResource,
    PersistenceResource, SAVE_STORAGE_KEY,
};
use cyber_domain::{
    create_initial_game_state, deserialize_save_or_default, CampaignCatalog, CommandLog,
    InitialStateOptions,
};
use cyber_platform::{default_persistence, load_launch_config, LaunchConfig, PersistencePort};
use cyber_ui::svg_loader::DiagramRegistry;
use cyber_ui::CyberUiPlugin;

/// Bundled Classic campaign JSON embedded at compile time for zero-latency
/// bootstrap on both Native Desktop and Web WASM.
const BUNDLED_CLASSIC_JSON: &str = include_str!("../../../assets/campaigns/classic.json");

/// Bundled NSC 2025 Paper 1 campaign JSON embedded at compile time.
const BUNDLED_NSC_P1_JSON: &str = include_str!("../../../assets/campaigns/nsc-2025-p1.json");

/// Bundled NSC 2025 Paper 2 campaign JSON embedded at compile time.
const BUNDLED_NSC_P2_JSON: &str = include_str!("../../../assets/campaigns/nsc-2025-p2.json");

fn main() {
    let mut app = build_app();
    app.run();
}

/// Constructs and wires the full Bevy application for Native and WASM targets.
fn build_app() -> App {
    let persistence = default_persistence();
    let launch_config = load_launch_config();
    let catalog = load_bundled_catalog();
    let active_session = build_initial_session(&catalog, persistence.as_ref(), &launch_config);

    let mut app = App::new();

    app.add_plugins(
        DefaultPlugins
            .set(WindowPlugin {
                primary_window: Some(Window {
                    title: "The Quadratic City — Cyber-Math Arena".into(),
                    canvas: Some("#cyber-exams-canvas".into()),
                    fit_canvas_to_parent: true,
                    prevent_default_event_handling: true,
                    ..default()
                }),
                ..default()
            })
            .set(LogPlugin {
                level: Level::INFO,
                filter: "wgpu=error,naga=warn,cyber_app=info,cyber_core=info,cyber_arena=info,cyber_ui=info"
                    .into(),
                ..default()
            }),
    )
    .add_plugins((
        FrameTimeDiagnosticsPlugin,
        EntityCountDiagnosticsPlugin,
    ))
    .insert_resource(CatalogResource(catalog))
    .insert_resource(PersistenceResource(persistence))
    .insert_resource(LaunchConfigResource(launch_config))
    .insert_resource(DiagramRegistry::from_bundled_manifest())
    .add_plugins((CyberCorePlugin, CyberArenaPlugin, CyberUiPlugin))
    .add_systems(OnEnter(AppState::Loading), complete_bootstrap_loading);

    if let Some(session) = active_session {
        app.insert_resource(session);
    }

    #[cfg(feature = "dev-tools")]
    {
        app.add_plugins(LogDiagnosticsPlugin::default())
            .add_systems(Startup, log_dev_tools_enabled);
    }

    app
}

/// Loads all bundled campaign packs embedded via `include_str!`.
fn load_bundled_catalog() -> CampaignCatalog {
    let mut catalog = CampaignCatalog::new();
    for (name, raw_json) in [
        ("classic", BUNDLED_CLASSIC_JSON),
        ("nsc-2025-p1", BUNDLED_NSC_P1_JSON),
        ("nsc-2025-p2", BUNDLED_NSC_P2_JSON),
    ] {
        if let Err(err) = catalog.register_json(raw_json) {
            tracing::error!(campaign = name, error = %err, "Failed to register bundled campaign");
        }
    }
    catalog
}

/// Initializes [`ActiveSession`] from persisted [`cyber_domain::SaveData`] and
/// the parsed [`LaunchConfig`], falling back cleanly if a launch hint is invalid.
fn build_initial_session(
    catalog: &CampaignCatalog,
    persistence: &dyn PersistencePort,
    launch: &LaunchConfig,
) -> Option<ActiveSession> {
    let save = match persistence.read_string(SAVE_STORAGE_KEY) {
        Ok(Some(raw)) => deserialize_save_or_default(&raw),
        Ok(None) => deserialize_save_or_default(""),
        Err(err) => {
            tracing::warn!(error = %err, "Failed to read persisted save data on startup");
            deserialize_save_or_default("")
        }
    };

    let resolved_campaign_id = launch
        .campaign_hint
        .as_deref()
        .and_then(|hint| catalog.resolve_campaign_id(hint))
        .unwrap_or("classic")
        .to_owned();

    let best_score = save
        .best_scores
        .get(&resolved_campaign_id)
        .copied()
        .unwrap_or(0);
    let highest_unlocked_sector = save.unlocked_sectors.get(&resolved_campaign_id).copied();
    let mastery = save
        .mastery
        .get(&resolved_campaign_id)
        .cloned()
        .unwrap_or_default();

    let primary_options = InitialStateOptions {
        campaign_id: Some(resolved_campaign_id.clone()),
        start_sector: launch.start_sector,
        best_score,
        highest_unlocked_sector,
        timer_enabled: Some(!launch.untimed),
        autostart: launch.autostart,
        seed_offset: 0,
    };

    let state = match create_initial_game_state(catalog, primary_options) {
        Ok(state) => state,
        Err(err) => {
            tracing::warn!(
                error = %err,
                campaign = %resolved_campaign_id,
                start_sector = ?launch.start_sector,
                "Falling back to default campaign bootstrap state"
            );
            let fallback_options = InitialStateOptions {
                campaign_id: None,
                start_sector: None,
                best_score: save.best_scores.get("classic").copied().unwrap_or(0),
                highest_unlocked_sector: save.unlocked_sectors.get("classic").copied(),
                timer_enabled: Some(!launch.untimed),
                autostart: launch.autostart,
                seed_offset: 0,
            };
            match create_initial_game_state(catalog, fallback_options) {
                Ok(state) => state,
                Err(fallback_err) => {
                    tracing::error!(
                        error = %fallback_err,
                        "Failed to initialize fallback game state"
                    );
                    return None;
                }
            }
        }
    };

    let selected_sector = state.sector_index;

    Some(ActiveSession {
        state,
        selected_sector,
        muted: false,
        mastery,
        command_log: CommandLog::new(),
        fixed_tick: 0,
    })
}

/// Transitions out of [`AppState::Loading`] into [`AppState::Title`], or
/// directly into [`AppState::InRun`] when `launch.autostart` is enabled.
fn complete_bootstrap_loading(
    launch: Res<LaunchConfigResource>,
    catalog: Res<CatalogResource>,
    diagrams: Res<DiagramRegistry>,
    mut next_app: ResMut<NextState<AppState>>,
) {
    let target_state = if launch.0.autostart {
        AppState::InRun
    } else {
        AppState::Title
    };

    tracing::info!(
        target_platform = cyber_platform::platform_target_name(),
        campaigns = catalog.0.campaigns().len(),
        diagrams = diagrams.len(),
        autostart = launch.0.autostart,
        "Bootstrap complete; transitioning to {:?}",
        target_state
    );

    next_app.set(target_state);
}

#[cfg(feature = "dev-tools")]
fn log_dev_tools_enabled() {
    tracing::info!("Dev tools enabled: FrameTime, EntityCount, and LogDiagnosticsPlugin active");
}
