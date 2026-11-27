//! Unified keyboard input arbitration for Title, InRun, and modal overlays.

use bevy::prelude::*;
use cyber_core::{
    ActiveSession, AppState, FireSlotIntent, NextSectorIntent, OverlayState, RestartRunIntent,
    RunPhase, SetOverlayIntent, StartRunIntent, ToggleHintIntent, ToggleMuteIntent,
    TogglePauseIntent,
};

/// Handles keyboard shortcuts on the [`AppState::Title`] screen.
pub fn title_keyboard_input(
    keys: Res<ButtonInput<KeyCode>>,
    session: Option<Res<ActiveSession>>,
    mut start_events: EventWriter<StartRunIntent>,
) {
    if keys.just_pressed(KeyCode::Enter) || keys.just_pressed(KeyCode::Space) {
        let sector_index = session.map(|s| s.selected_sector);
        start_events.send(StartRunIntent { sector_index });
    }
}

/// Handles `Enter`/`Space` advancement on [`RunPhase::SectorClear`].
pub fn sector_clear_keyboard_input(
    keys: Res<ButtonInput<KeyCode>>,
    mut next_sector_events: EventWriter<NextSectorIntent>,
) {
    if keys.just_pressed(KeyCode::Enter) || keys.just_pressed(KeyCode::Space) {
        next_sector_events.send(NextSectorIntent);
    }
}

/// Handles global in-run utility & overlay shortcuts (`Escape`, `P`, `M`, `Q`,
/// `B`, `H`, `R`).
#[allow(clippy::too_many_arguments)]
pub fn in_run_utility_keyboard_input(
    keys: Res<ButtonInput<KeyCode>>,
    session: Option<Res<ActiveSession>>,
    run_phase: Option<Res<State<RunPhase>>>,
    overlay: Option<Res<State<OverlayState>>>,
    mut overlay_events: EventWriter<SetOverlayIntent>,
    mut pause_events: EventWriter<TogglePauseIntent>,
    mut mute_events: EventWriter<ToggleMuteIntent>,
    mut hint_events: EventWriter<ToggleHintIntent>,
    mut restart_events: EventWriter<RestartRunIntent>,
) {
    let active_overlay = overlay
        .as_deref()
        .map(State::get)
        .copied()
        .unwrap_or(OverlayState::None);
    let active_phase = run_phase
        .as_deref()
        .map(State::get)
        .copied()
        .unwrap_or(RunPhase::Playing);

    if keys.just_pressed(KeyCode::Escape) {
        if active_overlay != OverlayState::None {
            overlay_events.send(SetOverlayIntent(OverlayState::None));
        } else if matches!(active_phase, RunPhase::Playing | RunPhase::Paused) {
            pause_events.send(TogglePauseIntent);
        }
        return;
    }

    if keys.just_pressed(KeyCode::KeyP)
        && active_overlay == OverlayState::None
        && matches!(active_phase, RunPhase::Playing | RunPhase::Paused)
    {
        pause_events.send(TogglePauseIntent);
    }

    if keys.just_pressed(KeyCode::KeyM) {
        mute_events.send(ToggleMuteIntent);
    }

    if keys.just_pressed(KeyCode::KeyQ)
        && matches!(active_phase, RunPhase::Playing | RunPhase::Paused)
    {
        let next = if active_overlay == OverlayState::ExamLedger {
            OverlayState::None
        } else {
            OverlayState::ExamLedger
        };
        overlay_events.send(SetOverlayIntent(next));
    }

    if keys.just_pressed(KeyCode::KeyB)
        && matches!(active_phase, RunPhase::Playing | RunPhase::Paused)
    {
        let has_diagram = session
            .as_deref()
            .and_then(|s| s.state.puzzle.diagram_id.as_ref())
            .is_some();
        if active_overlay == OverlayState::BlueprintZoom {
            overlay_events.send(SetOverlayIntent(OverlayState::None));
        } else if has_diagram {
            overlay_events.send(SetOverlayIntent(OverlayState::BlueprintZoom));
        }
    }

    if keys.just_pressed(KeyCode::KeyH)
        && active_overlay == OverlayState::None
        && active_phase == RunPhase::Playing
    {
        hint_events.send(ToggleHintIntent);
    }

    if keys.just_pressed(KeyCode::KeyR) && active_overlay == OverlayState::None {
        restart_events.send(RestartRunIntent);
    }
}

/// Handles `Digit1..=Digit6` slot firing.
///
/// MUST be gated with [`cyber_core::gameplay_input_active`] so modal overlays
/// and paused states can never leak slot-fire intents.
pub fn gameplay_slot_keyboard_input(
    keys: Res<ButtonInput<KeyCode>>,
    mut fire_events: EventWriter<FireSlotIntent>,
) {
    const SLOT_KEYS: [(KeyCode, usize); 6] = [
        (KeyCode::Digit1, 0),
        (KeyCode::Digit2, 1),
        (KeyCode::Digit3, 2),
        (KeyCode::Digit4, 3),
        (KeyCode::Digit5, 4),
        (KeyCode::Digit6, 5),
    ];

    for (code, slot_index) in SLOT_KEYS {
        if keys.just_pressed(code) {
            fire_events.send(FireSlotIntent(slot_index));
            break;
        }
    }
}
