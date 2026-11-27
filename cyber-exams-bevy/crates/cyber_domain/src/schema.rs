//! Campaign pack schema definitions (v1), math value formatting, and validation.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::error::CampaignValidationError;

/// Semantic version of the campaign pack JSON schema supported by this crate.
pub const CAMPAIGN_SCHEMA_VERSION: u32 = 1;

/// Minimum number of answer + distractor choices required for a puzzle.
pub const MIN_PUZZLE_OPTIONS: usize = 6;

/// Root manifest listing all bundled campaign packs (`assets/campaigns/manifest.json`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CampaignManifest {
    /// Schema version of the manifest (must be `1`).
    pub schema_version: u32,
    /// Ordered list of campaign entries.
    pub campaigns: Vec<CampaignManifestEntry>,
}

/// Single campaign entry in `manifest.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CampaignManifestEntry {
    /// Canonical campaign identifier (e.g. `"classic"`, `"nsc-2025-p1"`).
    pub id: String,
    /// Relative asset path to the campaign JSON file.
    pub path: String,
    /// Case-insensitive aliases for CLI / URL lookup.
    #[serde(default)]
    pub aliases: Vec<String>,
}

/// Complete campaign pack loaded from `assets/campaigns/<id>.json`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CampaignFile {
    /// Schema version (must equal [`CAMPAIGN_SCHEMA_VERSION`]).
    pub schema_version: u32,
    /// Canonical campaign identifier.
    pub id: String,
    /// Short campaign code for HUD badges.
    pub code: String,
    /// Full display title.
    pub name: String,
    /// Abbreviated display name.
    pub short_name: String,
    /// Descriptive subtitle.
    pub subtitle: String,
    /// Badge label shown on campaign cards.
    pub badge: String,
    /// Case-insensitive lookup aliases.
    #[serde(default)]
    pub aliases: Vec<String>,
    /// Whether all sectors are unlocked from the start.
    #[serde(default)]
    pub unlock_all_sectors: bool,
    /// Whether shield integrity resets to max between sectors.
    #[serde(default)]
    pub restore_integrity_between_sectors: bool,
    /// Ordered list of sectors in this campaign.
    pub sectors: Vec<SectorDef>,
}

/// Definition of a single sector within a campaign.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SectorDef {
    /// 1-based sector index.
    pub index: usize,
    /// Short HUD code (e.g. `"SECTOR 01"`).
    pub code: String,
    /// Display name of the sector.
    pub name: String,
    /// Secondary descriptive tagline.
    pub subtitle: String,
    /// Topic focus summary.
    pub focus: String,
    /// Number of puzzles required to clear the sector.
    pub puzzle_count: usize,
    /// Optional per-puzzle countdown limit in seconds (`None` = untimed).
    pub time_limit_sec: Option<u32>,
    /// Primary CSS `#RRGGBB` accent color.
    pub accent_hex: String,
    /// Secondary CSS `#RRGGBB` accent color.
    pub secondary_hex: String,
    /// Whether this sector is a boss encounter with a boss HP bar.
    #[serde(default)]
    pub is_boss: bool,
    /// Puzzle pool for this sector.
    pub puzzles: Vec<PuzzleDef>,
}

/// Definition of a single puzzle template within a sector.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PuzzleDef {
    /// Globally unique puzzle identifier within the campaign.
    pub id: String,
    /// Short topic pill label.
    pub category_label: String,
    /// Action instruction displayed above the equation.
    pub prompt_label: String,
    /// Primary equation or question prompt text.
    pub equation_display: String,
    /// Optional second line (conditions, domain constraints, or sub-expression).
    #[serde(default)]
    pub secondary_line: Option<String>,
    /// Optional exam paper reference (e.g. `"Q1.1.1"`).
    #[serde(default)]
    pub exam_ref: Option<String>,
    /// Optional exam mark allocation.
    #[serde(default)]
    pub marks: Option<u32>,
    /// Optional problem context or rounding instruction.
    #[serde(default)]
    pub context_note: Option<String>,
    /// Optional SVG diagram identifier.
    #[serde(default)]
    pub diagram_id: Option<String>,
    /// Correct answer values (1 for single-answer, 2+ for multi-root).
    pub answers: Vec<AnswerValue>,
    /// Incorrect distractor values.
    pub distractors: Vec<AnswerValue>,
    /// Ordered progressive worked hint steps.
    pub hint_steps: Vec<String>,
}

/// Polymorphic answer/distractor value matching JSON numbers and strings.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum AnswerValue {
    /// Exact integer value.
    Int(i64),
    /// Floating-point numeric value.
    Float(f64),
    /// Symbolic or formatted text value (e.g. `"−0.26"`, `"x > 2"`).
    Text(String),
}

impl AnswerValue {
    /// Canonical string key used for deduplication and equality checks,
    /// matching JavaScript `String(val)` semantics.
    #[must_use]
    pub fn canonical_key(&self) -> String {
        match self {
            Self::Int(n) => n.to_string(),
            Self::Float(f) => {
                if *f == 0.0 {
                    "0".to_string()
                } else {
                    format!("{f}")
                }
            }
            Self::Text(s) => s.clone(),
        }
    }

    /// Returns `true` if two `AnswerValue`s represent the same value.
    #[must_use]
    pub fn matches(&self, other: &Self) -> bool {
        match (self, other) {
            (Self::Int(a), Self::Int(b)) => a == b,
            (Self::Float(a), Self::Float(b)) => (a - b).abs() < f64::EPSILON,
            (Self::Int(a), Self::Float(b)) | (Self::Float(b), Self::Int(a)) => {
                ((*a as f64) - b).abs() < f64::EPSILON
            }
            (Self::Text(a), Self::Text(b)) => a == b,
            _ => false,
        }
    }
}

/// Formats an [`AnswerValue`] for HUD display, using Unicode minus (`−`, U+2212)
/// for negative numbers to match `mathEngine.ts:formatMathValue`.
#[must_use]
pub fn format_math_value(val: &AnswerValue) -> String {
    match val {
        AnswerValue::Int(n) => {
            if *n < 0 {
                format!("\u{2212}{}", n.unsigned_abs())
            } else {
                n.to_string()
            }
        }
        AnswerValue::Float(f) => {
            if *f < 0.0 {
                format!("\u{2212}{}", f.abs())
            } else if *f == 0.0 {
                "0".to_string()
            } else {
                format!("{f}")
            }
        }
        AnswerValue::Text(s) => s.clone(),
    }
}

/// Validates all schema and domain invariants for a [`CampaignFile`].
pub fn validate_campaign(campaign: &CampaignFile) -> Result<(), CampaignValidationError> {
    if campaign.schema_version != CAMPAIGN_SCHEMA_VERSION {
        return Err(CampaignValidationError::UnsupportedSchemaVersion {
            found: campaign.schema_version,
            expected: CAMPAIGN_SCHEMA_VERSION,
        });
    }

    if campaign.id.trim().is_empty() {
        return Err(CampaignValidationError::EmptyCampaignId);
    }

    if campaign.sectors.is_empty() {
        return Err(CampaignValidationError::EmptySectors);
    }

    let mut seen_sectors = HashSet::new();
    let mut seen_puzzle_ids = HashSet::new();

    for sector in &campaign.sectors {
        if sector.index == 0 {
            return Err(CampaignValidationError::InvalidSectorIndex);
        }
        if !seen_sectors.insert(sector.index) {
            return Err(CampaignValidationError::DuplicateSectorIndex(sector.index));
        }
        if sector.puzzle_count == 0 {
            return Err(CampaignValidationError::ZeroPuzzleCount {
                sector_index: sector.index,
            });
        }
        if sector.puzzles.len() < sector.puzzle_count {
            return Err(CampaignValidationError::InsufficientPuzzles {
                sector_index: sector.index,
                required: sector.puzzle_count,
                available: sector.puzzles.len(),
            });
        }

        for puzzle in &sector.puzzles {
            if puzzle.id.trim().is_empty() {
                return Err(CampaignValidationError::EmptyPuzzleId {
                    sector_index: sector.index,
                });
            }
            if !seen_puzzle_ids.insert(puzzle.id.clone()) {
                return Err(CampaignValidationError::DuplicatePuzzleId(
                    puzzle.id.clone(),
                ));
            }
            if puzzle.answers.is_empty() {
                return Err(CampaignValidationError::EmptyAnswers {
                    puzzle_id: puzzle.id.clone(),
                });
            }
            if puzzle.hint_steps.is_empty() {
                return Err(CampaignValidationError::EmptyHintSteps {
                    puzzle_id: puzzle.id.clone(),
                });
            }
            let total_options = puzzle.answers.len() + puzzle.distractors.len();
            if total_options < MIN_PUZZLE_OPTIONS {
                return Err(CampaignValidationError::InsufficientOptions {
                    puzzle_id: puzzle.id.clone(),
                    total: total_options,
                });
            }
        }
    }

    Ok(())
}
