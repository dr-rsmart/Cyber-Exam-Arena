//! Application states, sub-states, and input gating run conditions.

use bevy::prelude::*;
use cyber_domain::GamePhase;

/// Top-level application lifecycle state.
#[derive(States, Default, Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum AppState {
    /// Initial asset and campaign catalog loading screen.
    #[default]
    Loading,
    /// Title screen and campaign/sector selection.
    Title,
    /// Active run container owning [`RunPhase`] and [`OverlayState`] sub-states.
    InRun,
}

/// Active run lifecycle sub-state, present only while [`AppState::InRun`].
#[derive(SubStates, Default, Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[source(AppState = AppState::InRun)]
pub enum RunPhase {
    /// Active puzzle-solving gameplay loop.
    #[default]
    Playing,
    /// Run temporarily paused.
    Paused,
    /// Intermission summary between sectors.
    SectorClear,
    /// Campaign completed successfully.
    Victory,
    /// Shield integrity depleted or fatal timeout.
    GameOver,
}

/// Modal overlay sub-state, present only while [`AppState::InRun`].
#[derive(SubStates, Default, Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[source(AppState = AppState::InRun)]
pub enum OverlayState {
    /// No modal overlay open; gameplay input is unobstructed.
    #[default]
    None,
    /// Exam ledger / question mastery browser overlay.
    ExamLedger,
    /// Enlarged geometric / graph blueprint viewer overlay.
    BlueprintZoom,
}

/// Run condition that returns `true` **only** when [`RunPhase::Playing`] and
/// [`OverlayState::None`] are active simultaneously.
///
/// Gating gameplay input systems with this condition structurally eliminates
/// modal input bleed when paused or inspecting an overlay.
#[must_use]
pub fn gameplay_input_active(
    run_phase: Option<Res<State<RunPhase>>>,
    overlay: Option<Res<State<OverlayState>>>,
) -> bool {
    matches!(
        (
            run_phase.as_deref().map(State::get),
            overlay.as_deref().map(State::get)
        ),
        (Some(RunPhase::Playing), Some(OverlayState::None))
    )
}

/// Synchronizes Bevy [`AppState`], [`RunPhase`], and [`OverlayState`] from a
/// pure [`cyber_domain::GamePhase`].
pub fn sync_states_from_phase(
    phase: GamePhase,
    next_app: &mut NextState<AppState>,
    next_run: &mut NextState<RunPhase>,
    next_overlay: &mut NextState<OverlayState>,
) {
    match phase {
        GamePhase::Title => {
            next_app.set(AppState::Title);
        }
        GamePhase::Playing => {
            next_app.set(AppState::InRun);
            next_run.set(RunPhase::Playing);
        }
        GamePhase::Paused => {
            next_app.set(AppState::InRun);
            next_run.set(RunPhase::Paused);
        }
        GamePhase::SectorClear => {
            next_app.set(AppState::InRun);
            next_run.set(RunPhase::SectorClear);
            next_overlay.set(OverlayState::None);
        }
        GamePhase::Victory => {
            next_app.set(AppState::InRun);
            next_run.set(RunPhase::Victory);
            next_overlay.set(OverlayState::None);
        }
        GamePhase::GameOver => {
            next_app.set(AppState::InRun);
            next_run.set(RunPhase::GameOver);
            next_overlay.set(OverlayState::None);
        }
    }
}
