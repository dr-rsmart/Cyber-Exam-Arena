//! Deterministic LCG shuffle and puzzle builder matching `mathEngine.ts`.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::error::DomainError;
use crate::schema::{format_math_value, AnswerValue, CampaignFile};

/// A single answer/distractor target node in the arena.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MathOption {
    /// Unique option identifier (e.g. `"lin-1-opt-0"`).
    pub id: String,
    /// Arena slot index (`0..6`).
    pub slot_index: usize,
    /// Formatted display label (uses Unicode minus `−` for negative numbers).
    pub label: String,
    /// Underlying answer value.
    pub value: AnswerValue,
    /// Whether this option is one of the puzzle's correct answers.
    pub is_answer: bool,
}

/// Active materialized puzzle with 6 deterministically ordered [`MathOption`]s.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MathPuzzle {
    /// Globally unique puzzle identifier.
    pub id: String,
    /// 1-based sector index this puzzle belongs to.
    pub sector_index: usize,
    /// Short topic pill label.
    pub category_label: String,
    /// Action instruction displayed above the equation.
    pub prompt_label: String,
    /// Primary equation or question prompt text.
    pub equation_display: String,
    /// Optional second line.
    pub secondary_line: Option<String>,
    /// Optional exam paper reference.
    pub exam_ref: Option<String>,
    /// Optional exam mark allocation.
    pub marks: Option<u32>,
    /// Optional problem context or rounding instruction.
    pub context_note: Option<String>,
    /// Optional SVG diagram identifier.
    pub diagram_id: Option<String>,
    /// Required correct answer values.
    pub answers: Vec<AnswerValue>,
    /// Exactly 6 unique, deterministically shuffled options.
    pub options: Vec<MathOption>,
    /// Ordered progressive worked hint steps.
    pub hint_steps: Vec<String>,
}

/// Deterministic campaign seed hash matching `mathEngine.ts:campaignSeedHash`.
#[must_use]
pub fn campaign_seed_hash(campaign_id: &str) -> u32 {
    if campaign_id == "classic" {
        return 0;
    }
    let mut hash: u32 = 0;
    for unit in campaign_id.encode_utf16() {
        hash = hash.wrapping_mul(31).wrapping_add(u32::from(unit));
    }
    hash
}

/// Deterministic Fisher-Yates shuffle driven by the exact 32-bit LCG from `mathEngine.ts`:
/// `s = s.wrapping_mul(1664525).wrapping_add(1013904223)`.
#[must_use]
pub fn seeded_order<T: Clone>(items: &[T], seed: u32) -> Vec<T> {
    let mut arr = items.to_vec();
    let mut s = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
    if arr.len() > 1 {
        for i in (1..arr.len()).rev() {
            s = s.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            let j = (s as usize) % (i + 1);
            arr.swap(i, j);
        }
    }
    arr
}

/// Computes the deterministic puzzle seed matching `mathEngine.ts:buildPuzzle`.
#[must_use]
pub fn compute_puzzle_seed(
    sector_index: usize,
    index_in_sector: usize,
    seed_offset: u32,
    campaign_id: &str,
) -> u32 {
    (sector_index as u32)
        .wrapping_mul(97)
        .wrapping_add((index_in_sector as u32).wrapping_mul(31))
        .wrapping_add(seed_offset.wrapping_mul(13))
        .wrapping_add(campaign_seed_hash(campaign_id))
        .wrapping_add(7)
}

/// Materializes a [`MathPuzzle`] from a [`CampaignFile`], guaranteeing exactly 6 unique
/// options containing all required answers.
pub fn build_puzzle(
    campaign: &CampaignFile,
    sector_index: usize,
    index_in_sector: usize,
    seed_offset: u32,
) -> Result<MathPuzzle, DomainError> {
    let sector = campaign
        .sectors
        .iter()
        .find(|s| s.index == sector_index)
        .ok_or_else(|| DomainError::UnknownSector {
            campaign_id: campaign.id.clone(),
            sector_index,
        })?;

    if sector.puzzles.is_empty() {
        return Err(DomainError::EmptyPuzzlePool {
            campaign_id: campaign.id.clone(),
            sector_index,
        });
    }

    let template = &sector.puzzles[index_in_sector % sector.puzzles.len()];

    let mut seen_keys: HashSet<String> = template
        .answers
        .iter()
        .map(AnswerValue::canonical_key)
        .collect();
    let mut raw_values: Vec<AnswerValue> = template.answers.clone();

    for distractor in &template.distractors {
        if raw_values.len() >= 6 {
            break;
        }
        let key = distractor.canonical_key();
        if !seen_keys.contains(&key) && !raw_values.iter().any(|v| v.matches(distractor)) {
            seen_keys.insert(key);
            raw_values.push(distractor.clone());
        }
    }

    // Fallback safeguard: guarantee exactly 6 unique values even if distractors had duplicates.
    let mut fallback_candidate: i64 = 1;
    while raw_values.len() < 6 {
        let candidate = AnswerValue::Int(fallback_candidate);
        let key = candidate.canonical_key();
        if !seen_keys.contains(&key) && !raw_values.iter().any(|v| v.matches(&candidate)) {
            seen_keys.insert(key);
            raw_values.push(candidate);
        }
        fallback_candidate = fallback_candidate.saturating_add(1);
    }

    let seed = compute_puzzle_seed(sector_index, index_in_sector, seed_offset, &campaign.id);
    let ordered = seeded_order(&raw_values, seed);

    let options: Vec<MathOption> = ordered
        .into_iter()
        .enumerate()
        .map(|(idx, val)| {
            let is_answer = template.answers.iter().any(|ans| ans.matches(&val));
            MathOption {
                id: format!("{}-opt-{idx}", template.id),
                slot_index: idx,
                label: format_math_value(&val),
                value: val,
                is_answer,
            }
        })
        .collect();

    Ok(MathPuzzle {
        id: template.id.clone(),
        sector_index: sector.index,
        category_label: template.category_label.clone(),
        prompt_label: template.prompt_label.clone(),
        equation_display: template.equation_display.clone(),
        secondary_line: template.secondary_line.clone(),
        exam_ref: template.exam_ref.clone(),
        marks: template.marks,
        context_note: template.context_note.clone(),
        diagram_id: template.diagram_id.clone(),
        answers: template.answers.clone(),
        options,
        hint_steps: template.hint_steps.clone(),
    })
}
