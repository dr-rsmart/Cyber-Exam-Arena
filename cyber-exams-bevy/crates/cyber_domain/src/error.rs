//! Typed error enums for the pure `cyber_domain` crate.

use thiserror::Error;

/// Domain-level error type for invalid states, campaigns, or inputs.
#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum DomainError {
    /// Raised when an unknown campaign identifier or alias is requested.
    #[error("unknown campaign identifier: {0}")]
    UnknownCampaign(String),

    /// Raised when a requested sector index does not exist in a campaign.
    #[error("unknown sector index {sector_index} in campaign '{campaign_id}'")]
    UnknownSector {
        /// Identifier of the campaign.
        campaign_id: String,
        /// Requested sector index.
        sector_index: usize,
    },

    /// Raised when a campaign pack fails schema or invariant validation.
    #[error("invalid campaign pack '{campaign_id}': {source}")]
    InvalidCampaignPack {
        /// Identifier of the offending campaign.
        campaign_id: String,
        /// Underlying validation failure.
        #[source]
        source: CampaignValidationError,
    },

    /// Raised when a sector has no puzzles available to build.
    #[error("sector {sector_index} in campaign '{campaign_id}' has no puzzles")]
    EmptyPuzzlePool {
        /// Identifier of the campaign.
        campaign_id: String,
        /// Sector index with an empty puzzle list.
        sector_index: usize,
    },
}

/// Validation errors raised when checking a loaded [`crate::CampaignFile`].
#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum CampaignValidationError {
    /// Campaign JSON uses an unsupported `schema_version`.
    #[error("unsupported campaign schema_version {found} (expected {expected})")]
    UnsupportedSchemaVersion {
        /// Schema version found in the JSON file.
        found: u32,
        /// Schema version supported by this crate.
        expected: u32,
    },

    /// Campaign has an empty identifier.
    #[error("campaign id must not be empty")]
    EmptyCampaignId,

    /// Campaign defines zero sectors.
    #[error("campaign must define at least one sector")]
    EmptySectors,

    /// Two sectors share the same `index`.
    #[error("duplicate sector index: {0}")]
    DuplicateSectorIndex(usize),

    /// Sector has `index == 0` (sector indices are 1-based).
    #[error("sector index must be >= 1")]
    InvalidSectorIndex,

    /// Sector has `puzzle_count == 0`.
    #[error("sector {sector_index} must require at least 1 puzzle (puzzle_count >= 1)")]
    ZeroPuzzleCount {
        /// Sector index with invalid `puzzle_count`.
        sector_index: usize,
    },

    /// Sector has fewer puzzles defined than `puzzle_count`.
    #[error("sector {sector_index} requires {required} puzzles but only defines {available}")]
    InsufficientPuzzles {
        /// Sector index.
        sector_index: usize,
        /// Required `puzzle_count`.
        required: usize,
        /// Available puzzles in the sector.
        available: usize,
    },

    /// Two puzzles in the campaign share the same `id`.
    #[error("duplicate puzzle id '{0}'")]
    DuplicatePuzzleId(String),

    /// Puzzle has an empty `id`.
    #[error("puzzle in sector {sector_index} has an empty id")]
    EmptyPuzzleId {
        /// Sector index containing the offending puzzle.
        sector_index: usize,
    },

    /// Puzzle has zero answers.
    #[error("puzzle '{puzzle_id}' must have at least 1 answer")]
    EmptyAnswers {
        /// Puzzle identifier.
        puzzle_id: String,
    },

    /// Puzzle has zero hint steps.
    #[error("puzzle '{puzzle_id}' must have at least 1 hint step")]
    EmptyHintSteps {
        /// Puzzle identifier.
        puzzle_id: String,
    },

    /// Puzzle does not have enough answers + distractors to form 6 options.
    #[error(
        "puzzle '{puzzle_id}' has only {total} answer+distractor options (minimum 6 required)"
    )]
    InsufficientOptions {
        /// Puzzle identifier.
        puzzle_id: String,
        /// Combined count of answers and distractors.
        total: usize,
    },
}

/// Errors related to save-data serialization or deserialization.
#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum PersistenceError {
    /// Failed to serialize save data to JSON.
    #[error("failed to serialize save data: {0}")]
    SerializeFailed(String),

    /// Failed to deserialize save data from JSON.
    #[error("failed to deserialize save data: {0}")]
    DeserializeFailed(String),
}
