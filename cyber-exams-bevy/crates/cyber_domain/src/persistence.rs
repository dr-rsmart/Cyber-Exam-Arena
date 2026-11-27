//! Versioned save-data schema, mastery sanitization, and resilient JSON recovery.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use tracing::warn;

use crate::error::PersistenceError;
use crate::state::{MasteryRecord, QuestionMastery};

/// Current schema version for persisted [`SaveData`].
pub const SAVE_SCHEMA_VERSION: u32 = 1;

/// Versioned player progression & mastery save payload.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SaveData {
    /// Save schema version (currently `1`).
    #[serde(default = "default_save_schema_version")]
    pub schema_version: u32,
    /// Best score per canonical campaign ID.
    #[serde(default)]
    pub best_scores: BTreeMap<String, u64>,
    /// Highest unlocked sector index per canonical campaign ID.
    #[serde(default)]
    pub unlocked_sectors: BTreeMap<String, usize>,
    /// Per-campaign question mastery records (`campaign_id -> (puzzle_id -> QuestionMastery)`).
    #[serde(default)]
    pub mastery: BTreeMap<String, MasteryRecord>,
}

fn default_save_schema_version() -> u32 {
    SAVE_SCHEMA_VERSION
}

impl Default for SaveData {
    fn default() -> Self {
        Self {
            schema_version: SAVE_SCHEMA_VERSION,
            best_scores: BTreeMap::new(),
            unlocked_sectors: BTreeMap::new(),
            mastery: BTreeMap::new(),
        }
    }
}

/// Sanitizes a raw JSON value into a valid [`MasteryRecord`], dropping any
/// non-string keys, empty keys, or unrecognized mastery variants.
#[must_use]
pub fn sanitize_mastery_record(raw: &serde_json::Value) -> MasteryRecord {
    let Some(map) = raw.as_object() else {
        return MasteryRecord::new();
    };
    let mut result = MasteryRecord::new();
    for (key, value) in map {
        if key.is_empty() {
            continue;
        }
        if let Some(s) = value.as_str() {
            let mastery = match s {
                "mastered" => Some(QuestionMastery::Mastered),
                "assisted" => Some(QuestionMastery::Assisted),
                "missed" => Some(QuestionMastery::Missed),
                _ => None,
            };
            if let Some(m) = mastery {
                result.insert(key.clone(), m);
            }
        }
    }
    result
}

/// Deserializes [`SaveData`] from JSON, gracefully falling back to
/// [`SaveData::default()`] and emitting a `tracing::warn!` on corrupted input.
/// Never panics.
#[must_use]
pub fn deserialize_save_or_default(json: &str) -> SaveData {
    if json.trim().is_empty() {
        return SaveData::default();
    }

    match serde_json::from_str::<SaveData>(json) {
        Ok(mut save) => {
            if save.schema_version != SAVE_SCHEMA_VERSION {
                warn!(
                    found = save.schema_version,
                    expected = SAVE_SCHEMA_VERSION,
                    "Unsupported save schema_version; resetting to defaults"
                );
                return SaveData::default();
            }
            // Clamp any zero unlocked_sector values to 1.
            for sector in save.unlocked_sectors.values_mut() {
                if *sector == 0 {
                    *sector = 1;
                }
            }
            // Remove any empty puzzle IDs from mastery maps.
            for record in save.mastery.values_mut() {
                record.remove("");
            }
            save
        }
        Err(err) => {
            warn!(error = %err, "Failed to deserialize save data; falling back to default");
            SaveData::default()
        }
    }
}

/// Serializes [`SaveData`] to pretty JSON.
pub fn serialize_save(save: &SaveData) -> Result<String, PersistenceError> {
    serde_json::to_string_pretty(save)
        .map_err(|err| PersistenceError::SerializeFailed(err.to_string()))
}
