//! Event-driven procedural audio cue dispatcher.
//!
//! Listens to [`DomainOutcomeEvent`] in [`UpdateSet::EventFanout`], respects
//! [`ActiveSession::muted`], and delegates to a pluggable [`AudioSynthBackend`]
//! trait so native or WebAudio synthesizers can be attached without panicking.

use bevy::prelude::*;
use cyber_core::{ActiveSession, DomainOutcomeEvent, UpdateSet};
use cyber_domain::GameEvent;

/// High-level procedural audio cues emitted in response to domain outcomes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AudioCue {
    /// Laser discharge sound.
    ShotFired,
    /// Multi-root partial lock chime.
    RootLocked {
        /// Current combo multiplier for pitch scaling.
        combo: u32,
    },
    /// Puzzle solved harmonic chord.
    PuzzleSolved {
        /// Current combo multiplier for pitch scaling.
        combo: u32,
    },
    /// Distractor hit buzz or fatal shield shatter.
    WrongHit {
        /// Whether this hit caused game over.
        fatal: bool,
    },
    /// Sector clear fanfare.
    SectorCleared,
    /// Campaign victory fanfare.
    Victory,
    /// Final-countdown surge warning tick.
    SurgeTick {
        /// Whole seconds remaining.
        seconds_left: u32,
    },
    /// Surge timer expiration alarm.
    Timeout {
        /// Whether this timeout caused game over.
        fatal: bool,
    },
}

/// Pluggable procedural audio synthesizer backend.
pub trait AudioSynthBackend: Send + Sync + 'static {
    /// Dispatches a single procedural [`AudioCue`]. Must never panic.
    fn play_cue(&self, cue: AudioCue);
}

/// Default no-panic tracing backend used when no hardware synth is attached.
#[derive(Debug, Default)]
pub struct LoggingSynthBackend;

impl AudioSynthBackend for LoggingSynthBackend {
    fn play_cue(&self, cue: AudioCue) {
        tracing::debug!(?cue, "procedural audio cue dispatched");
    }
}

/// ECS resource holding the active [`AudioSynthBackend`].
#[derive(Resource)]
pub struct AudioSynthResource(pub Box<dyn AudioSynthBackend>);

impl Default for AudioSynthResource {
    fn default() -> Self {
        Self(Box::new(LoggingSynthBackend))
    }
}

/// Plugin registering procedural audio cue dispatch into [`UpdateSet::EventFanout`].
pub struct CyberAudioPlugin;

impl Plugin for CyberAudioPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<AudioSynthResource>()
            .add_systems(Update, dispatch_audio_cues.in_set(UpdateSet::EventFanout));
    }
}

/// Maps [`DomainOutcomeEvent`]s to [`AudioCue`]s when [`ActiveSession::muted`] is `false`.
pub fn dispatch_audio_cues(
    session: Option<Res<ActiveSession>>,
    synth: Res<AudioSynthResource>,
    mut outcomes: EventReader<DomainOutcomeEvent>,
) {
    if session.as_deref().is_some_and(|s| s.muted) {
        outcomes.clear();
        return;
    }

    for outcome in outcomes.read() {
        let cue = match outcome.0 {
            GameEvent::ShotFired { .. } => AudioCue::ShotFired,
            GameEvent::RootLocked { combo, .. } => AudioCue::RootLocked { combo },
            GameEvent::PuzzleSolved { combo, .. } => AudioCue::PuzzleSolved { combo },
            GameEvent::WrongHit { is_game_over, .. } => AudioCue::WrongHit {
                fatal: is_game_over,
            },
            GameEvent::SectorCleared { .. } => AudioCue::SectorCleared,
            GameEvent::Victory { .. } => AudioCue::Victory,
            GameEvent::SurgeTick { seconds_left } => AudioCue::SurgeTick { seconds_left },
            GameEvent::Timeout { is_game_over } => AudioCue::Timeout {
                fatal: is_game_over,
            },
        };
        synth.0.play_cue(cue);
    }
}
