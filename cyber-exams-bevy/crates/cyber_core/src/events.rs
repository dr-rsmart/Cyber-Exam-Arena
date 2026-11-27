//! Bidirectional ECS event bus decoupling adapters from domain rules.

use bevy::prelude::*;
use cyber_domain::{GameEvent, QuestionMastery};

use crate::states::OverlayState;

// ---------------------------------------------------------------------------
// Inbound Intent Events (Adapters -> Core)
// ---------------------------------------------------------------------------

/// Player fired at an arena answer slot (`0..6`).
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct FireSlotIntent(pub usize);

/// Start a new run, optionally targeting a specific 1-based sector index.
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct StartRunIntent {
    /// Optional 1-based sector index to start from.
    pub sector_index: Option<usize>,
}

/// Advance from [`crate::RunPhase::SectorClear`] to the next sector.
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct NextSectorIntent;

/// Restart the current run from the active campaign and selected sector.
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct RestartRunIntent;

/// Return to [`crate::AppState::Title`].
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct ReturnTitleIntent;

/// Select a campaign by canonical ID or case-insensitive alias.
#[derive(Event, Debug, Clone, PartialEq, Eq)]
pub struct SelectCampaignIntent(pub String);

/// Toggle sector surge timers on or off.
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct ToggleTimerIntent;

/// Toggle visibility of the hint protocol drawer.
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct ToggleHintIntent;

/// Reveal the next progressive hint step for the active puzzle.
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct RevealNextHintStepIntent;

/// Jump directly to a specific sector and 0-based puzzle index.
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct JumpToPuzzleIntent {
    /// Target 1-based sector index.
    pub sector_index: usize,
    /// Target 0-based puzzle index within the sector.
    pub puzzle_index: usize,
}

/// Toggle pause state between [`crate::RunPhase::Playing`] and [`crate::RunPhase::Paused`].
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct TogglePauseIntent;

/// Open or close a modal [`OverlayState`].
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct SetOverlayIntent(pub OverlayState);

/// Toggle global audio mute state.
#[derive(Event, Debug, Clone, Copy, PartialEq, Eq)]
pub struct ToggleMuteIntent;

// ---------------------------------------------------------------------------
// Outbound Outcome Events (Core -> Arena, UI, Audio, Telemetry)
// ---------------------------------------------------------------------------

/// Domain outcome event emitted by pure `cyber_domain` state transitions.
#[derive(Event, Debug, Clone, PartialEq, Eq)]
pub struct DomainOutcomeEvent(pub GameEvent);

/// Emitted whenever the active campaign changes.
#[derive(Event, Debug, Clone, PartialEq, Eq)]
pub struct CampaignChangedEvent {
    /// Canonical identifier of the newly selected campaign.
    pub campaign_id: String,
}

/// Emitted whenever a puzzle's mastery record is updated.
#[derive(Event, Debug, Clone, PartialEq, Eq)]
pub struct MasteryUpdatedEvent {
    /// Canonical campaign identifier.
    pub campaign_id: String,
    /// Puzzle identifier within the campaign.
    pub puzzle_id: String,
    /// Newly recorded mastery status.
    pub status: QuestionMastery,
}
