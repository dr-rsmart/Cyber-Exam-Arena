//! Pure domain layer for Cyber Exams.
//!
//! This crate intentionally has **zero** Bevy or platform dependencies so all
//! game rules, scoring, mastery tracking, and campaign validation remain
//! deterministic, fast to test, and engine-agnostic.

pub mod catalog;
pub mod error;
pub mod persistence;
pub mod rng;
pub mod schema;
pub mod state;

pub use catalog::CampaignCatalog;
pub use error::{CampaignValidationError, DomainError, PersistenceError};
pub use persistence::{
    deserialize_save_or_default, sanitize_mastery_record, serialize_save, SaveData,
    SAVE_SCHEMA_VERSION,
};
pub use rng::{
    build_puzzle, campaign_seed_hash, compute_puzzle_seed, seeded_order, MathOption, MathPuzzle,
};
pub use schema::{
    format_math_value, validate_campaign, AnswerValue, CampaignFile, CampaignManifest,
    CampaignManifestEntry, PuzzleDef, SectorDef, CAMPAIGN_SCHEMA_VERSION, MIN_PUZZLE_OPTIONS,
};
pub use state::{
    compute_solved_mastery, create_initial_game_state, fire_at_slot, jump_to_puzzle,
    proceed_to_next_sector, reveal_next_hint_step, set_paused, start_game_run, tick_timer,
    toggle_hint_protocol, CommandEntry, CommandLog, FeedbackBanner, FeedbackKind, GameEvent,
    GamePhase, GameState, InitialStateOptions, MasteryRecord, NodeStatus, QuestionMastery,
    RunStatsSnapshot, ShotOutcome, ShotResult, StartRunOptions, TickOutcome, MAX_INTEGRITY,
};
