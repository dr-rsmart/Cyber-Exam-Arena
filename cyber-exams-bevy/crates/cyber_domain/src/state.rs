//! Pure deterministic game state machine, scoring, mastery, and command log.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::catalog::CampaignCatalog;
use crate::error::DomainError;
use crate::rng::{build_puzzle, MathPuzzle};
use crate::schema::AnswerValue;

/// Maximum shield integrity for a run.
pub const MAX_INTEGRITY: u32 = 5;

/// High-level lifecycle phases of a Cyber Exams session.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GamePhase {
    /// Title / campaign selection screen.
    #[default]
    Title,
    /// Active arena puzzle-solving loop.
    Playing,
    /// Run temporarily paused.
    Paused,
    /// Intermission summary between sectors.
    SectorClear,
    /// Campaign completed successfully.
    Victory,
    /// Integrity depleted or fatal timeout.
    GameOver,
}

/// Visual & logical status of an arena answer node.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NodeStatus {
    /// Untouched node available to shoot.
    Idle,
    /// Correct answer node locked in.
    Locked,
    /// Distractor node hit by the player.
    Wrong,
}

/// Mastery classification recorded for a solved or missed question.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum QuestionMastery {
    /// Solved with zero wrong hits and without revealing hints.
    Mastered,
    /// Solved after revealing a hint or hitting at least one wrong node.
    Assisted,
    /// Failed / missed during a run.
    Missed,
}

/// Mapping from `puzzle_id` to [`QuestionMastery`].
pub type MasteryRecord = BTreeMap<String, QuestionMastery>;

/// End-of-run summary statistics snapshot.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RunStatsSnapshot {
    /// Canonical campaign identifier.
    pub campaign_id: String,
    /// Display name of the campaign.
    pub campaign_name: String,
    /// Final run score.
    pub score: u64,
    /// Best score including this run.
    pub best_score: u64,
    /// Highest sector index reached in this run.
    pub sector_reached: usize,
    /// Display name of the reached sector.
    pub sector_name: String,
    /// Total equations solved in this run.
    pub equations_solved: u32,
    /// Total shots fired at active nodes.
    pub total_attempts: u32,
    /// Total shots that hit correct answers.
    pub correct_hits: u32,
    /// Accuracy percentage (`0..=100`).
    pub accuracy: u32,
    /// Highest consecutive correct-hit combo.
    pub max_combo: u32,
    /// Remaining shield integrity.
    pub integrity_remaining: u32,
    /// Maximum shield integrity.
    pub max_integrity: u32,
    /// Total elapsed run time in whole seconds.
    pub elapsed_sec: u64,
    /// Remaining boss HP (`0..=100`, or `100` if not in a boss sector).
    pub boss_hp_remaining: u32,
    /// Number of puzzles where hints were revealed.
    pub hints_used: u32,
}

/// Visual kind of HUD feedback banner.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FeedbackKind {
    /// Standard correct hit / puzzle solved.
    Hit,
    /// Partial root locked in a multi-root puzzle.
    RootLock,
    /// Wrong distractor hit.
    Wrong,
    /// Sector or campaign cleared.
    Clear,
    /// Surge timer expired.
    Timeout,
}

/// Transient feedback banner displayed on the HUD.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FeedbackBanner {
    /// Monotonic sequence ID for animation triggering.
    pub id: u64,
    /// Banner category.
    pub kind: FeedbackKind,
    /// Primary headline message.
    pub message: String,
    /// Secondary detail line.
    pub detail: String,
}

/// Domain events emitted by state transitions for audio, VFX, and persistence.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum GameEvent {
    /// Player fired at a node slot.
    ShotFired {
        /// Target slot index (`0..6`).
        slot_index: usize,
    },
    /// Player locked one root of a multi-root puzzle.
    RootLocked {
        /// Target slot index.
        slot_index: usize,
        /// Current combo count.
        combo: u32,
    },
    /// Player solved the current puzzle and advanced within the sector.
    PuzzleSolved {
        /// Target slot index.
        slot_index: usize,
        /// Current combo count.
        combo: u32,
        /// Solved puzzle identifier.
        puzzle_id: String,
        /// Mastery earned for this puzzle.
        mastery: QuestionMastery,
    },
    /// Player hit a distractor node.
    WrongHit {
        /// Target slot index.
        slot_index: usize,
        /// Current puzzle identifier.
        puzzle_id: String,
        /// Whether this hit depleted integrity to 0.
        is_game_over: bool,
    },
    /// Player cleared the final puzzle of a non-final sector.
    SectorCleared {
        /// Target slot index.
        slot_index: usize,
        /// Solved puzzle identifier.
        puzzle_id: String,
        /// Mastery earned for this puzzle.
        mastery: QuestionMastery,
    },
    /// Player cleared the final puzzle of the final sector.
    Victory {
        /// Target slot index.
        slot_index: usize,
        /// Solved puzzle identifier.
        puzzle_id: String,
        /// Mastery earned for this puzzle.
        mastery: QuestionMastery,
    },
    /// Surge timer ticked down within the final 6 seconds.
    SurgeTick {
        /// Whole seconds remaining.
        seconds_left: u32,
    },
    /// Surge timer reached zero.
    Timeout {
        /// Whether this timeout depleted integrity to 0.
        is_game_over: bool,
    },
}

/// High-level classification of a [`fire_at_slot`] call.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ShotResult {
    /// Shot ignored (wrong phase, invalid slot, or node not idle).
    Ignored,
    /// One root of a multi-root puzzle was locked.
    RootLocked,
    /// Puzzle solved and advanced to next puzzle in sector.
    PuzzleSolved,
    /// Sector cleared; awaiting transition to next sector.
    SectorCleared,
    /// Final sector cleared; campaign victory!
    Victory,
    /// Distractor hit; integrity reduced but > 0.
    WrongHit,
    /// Distractor hit depleted integrity to 0.
    GameOver,
}

/// Result of firing at a slot.
#[derive(Debug, Clone, PartialEq)]
pub struct ShotOutcome {
    /// Updated game state.
    pub state: GameState,
    /// Classification of the shot.
    pub result: ShotResult,
    /// Slot index targeted.
    pub slot_index: usize,
    /// Score delta awarded by this shot.
    pub score_delta: u64,
    /// Ordered domain events emitted by this shot.
    pub events: Vec<GameEvent>,
}

/// Result of advancing the simulation timer.
#[derive(Debug, Clone, PartialEq)]
pub struct TickOutcome {
    /// Updated game state.
    pub state: GameState,
    /// Whether the surge timer expired on this tick.
    pub timed_out: bool,
    /// Ordered domain events emitted by this tick.
    pub events: Vec<GameEvent>,
}

/// Deterministic command recorded in a [`CommandLog`] for replay verification.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "cmd", rename_all = "snake_case")]
pub enum CommandEntry {
    /// Start or restart a run.
    StartRun {
        /// Campaign identifier.
        campaign_id: String,
        /// Target starting sector index.
        sector_index: usize,
        /// Explicit deterministic seed offset.
        seed_offset: u32,
        /// Whether sector timers are enabled.
        timer_enabled: bool,
    },
    /// Fire at an answer slot (`0..6`).
    FireAtSlot {
        /// Target slot index.
        slot_index: usize,
    },
    /// Advance simulation timer by `dt_sec` seconds.
    Tick {
        /// Delta time in seconds.
        dt_sec: f64,
    },
    /// Proceed from `SectorClear` to the next sector.
    ProceedToNextSector,
    /// Toggle hint panel visibility.
    ToggleHint,
    /// Reveal the next hint step.
    RevealNextHintStep,
    /// Pause or resume the run.
    SetPaused {
        /// Whether to pause (`true`) or resume (`false`).
        paused: bool,
    },
    /// Jump directly to a sector and puzzle index.
    JumpToPuzzle {
        /// Target sector index.
        sector_index: usize,
        /// 0-based puzzle index within the sector.
        puzzle_index: usize,
    },
}

/// Deterministic replay log capturing seed and ordered domain commands.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct CommandLog {
    /// Initial deterministic seed for the session.
    pub seed: u64,
    /// Ordered sequence of domain commands.
    pub entries: Vec<CommandEntry>,
}

impl CommandLog {
    /// Creates a new command log with the given seed.
    #[must_use]
    pub fn new(seed: u64) -> Self {
        Self {
            seed,
            entries: Vec::new(),
        }
    }

    /// Appends a command entry to the log.
    pub fn push(&mut self, entry: CommandEntry) {
        self.entries.push(entry);
    }
}

/// Options for creating an initial [`GameState`].
#[derive(Debug, Clone, Default)]
pub struct InitialStateOptions {
    /// Campaign ID or alias (defaults to `"classic"`).
    pub campaign_id: Option<String>,
    /// Starting sector index (defaults to campaign's first sector).
    pub start_sector: Option<usize>,
    /// Persisted best score for this campaign.
    pub best_score: u64,
    /// Persisted highest unlocked sector index.
    pub highest_unlocked_sector: Option<usize>,
    /// Whether sector timers are enabled (defaults to `true`).
    pub timer_enabled: Option<bool>,
    /// Whether to start directly in [`GamePhase::Playing`].
    pub autostart: bool,
    /// Explicit deterministic seed offset (defaults to `0`).
    pub seed_offset: u32,
}

/// Options for starting a new game run via [`start_game_run`].
#[derive(Debug, Clone, Default)]
pub struct StartRunOptions {
    /// Optional campaign ID or alias override.
    pub campaign_id: Option<String>,
    /// Optional target sector index override.
    pub target_sector: Option<usize>,
    /// Optional timer enabled override.
    pub timer_enabled: Option<bool>,
    /// Optional best score override.
    pub best_score: Option<u64>,
    /// Optional highest unlocked sector override.
    pub highest_unlocked_sector: Option<usize>,
    /// Explicit deterministic seed offset (no wall-clock seeding).
    pub seed_offset: u32,
}

/// Complete pure domain state for a Cyber Exams session.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GameState {
    /// Canonical campaign identifier.
    pub campaign_id: String,
    /// Whether sector surge timers are active.
    pub timer_enabled: bool,
    /// Current lifecycle phase.
    pub phase: GamePhase,
    /// Active 1-based sector index.
    pub sector_index: usize,
    /// Highest unlocked 1-based sector index for this campaign.
    pub highest_unlocked_sector: usize,
    /// 0-based index of the active puzzle within the current sector.
    pub puzzle_index_in_sector: usize,
    /// Currently active materialized puzzle.
    pub puzzle: MathPuzzle,
    /// Status of each of the 6 arena answer nodes.
    pub node_statuses: Vec<NodeStatus>,
    /// Answer values already locked for the current puzzle.
    pub locked_values: Vec<AnswerValue>,
    /// Current run score.
    pub score: u64,
    /// Best score for this campaign.
    pub best_score: u64,
    /// Current consecutive correct-hit combo.
    pub combo: u32,
    /// Maximum combo achieved in this run.
    pub max_combo: u32,
    /// Current shield integrity (`0..=max_integrity`).
    pub integrity: u32,
    /// Maximum shield integrity.
    pub max_integrity: u32,
    /// Total equations solved in this run.
    pub equations_solved: u32,
    /// Total correct answer hits in this run.
    pub correct_hits: u32,
    /// Total shots fired at idle nodes in this run.
    pub total_attempts: u32,
    /// Remaining seconds on the surge timer (`None` if untimed).
    pub time_remaining_sec: Option<f64>,
    /// Configured surge timer limit in seconds (`None` if untimed).
    pub time_limit_sec: Option<u32>,
    /// Boss HP percentage (`0..=100`).
    pub boss_hp: u32,
    /// UI visibility of the hint / memo panel.
    pub hint_open: bool,
    /// Sticky domain fact: whether a hint was ever revealed for the current puzzle.
    /// Reset only when advancing, jumping, or restarting a puzzle.
    pub hint_revealed_for_puzzle: bool,
    /// Number of hint steps currently visible (`1..=puzzle.hint_steps.len()`).
    pub hint_step_index: usize,
    /// Total number of puzzles in this run where a hint was revealed.
    pub hints_used: u32,
    /// Accumulated run elapsed time in seconds.
    pub elapsed_sec: f64,
    /// Monotonic feedback banner sequence counter.
    pub feedback_seq: u64,
    /// Most recent feedback banner, if any.
    pub feedback: Option<FeedbackBanner>,
    /// Final run snapshot populated on `Victory` or `GameOver`.
    pub end_snapshot: Option<RunStatsSnapshot>,
}

/// Computes the mastery classification for a solved puzzle.
/// Uses sticky `hint_revealed_for_puzzle` (NOT `hint_open`) so closing the
/// memo panel before answering cannot fake `QuestionMastery::Mastered`.
#[must_use]
pub fn compute_solved_mastery(state: &GameState) -> QuestionMastery {
    let had_wrong = state.node_statuses.contains(&NodeStatus::Wrong);
    if state.hint_revealed_for_puzzle || had_wrong {
        QuestionMastery::Assisted
    } else {
        QuestionMastery::Mastered
    }
}

fn create_snapshot(state: &GameState, catalog: &CampaignCatalog) -> RunStatsSnapshot {
    let campaign = catalog.get(&state.campaign_id).ok();
    let sector = catalog.sector(&state.campaign_id, state.sector_index).ok();
    let accuracy = if state.total_attempts > 0 {
        ((f64::from(state.correct_hits) / f64::from(state.total_attempts)) * 100.0).round() as u32
    } else {
        100
    };
    let is_boss = sector.is_some_and(|s| s.is_boss);
    RunStatsSnapshot {
        campaign_id: state.campaign_id.clone(),
        campaign_name: campaign.map_or_else(|| state.campaign_id.clone(), |c| c.name.clone()),
        score: state.score,
        best_score: state.best_score.max(state.score),
        sector_reached: state.sector_index,
        sector_name: sector.map_or_else(
            || format!("Sector {}", state.sector_index),
            |s| s.name.clone(),
        ),
        equations_solved: state.equations_solved,
        total_attempts: state.total_attempts,
        correct_hits: state.correct_hits,
        accuracy,
        max_combo: state.max_combo,
        integrity_remaining: state.integrity,
        max_integrity: state.max_integrity,
        elapsed_sec: state.elapsed_sec.round().max(0.0) as u64,
        boss_hp_remaining: if is_boss { state.boss_hp } else { 100 },
        hints_used: state.hints_used,
    }
}

/// Creates the initial [`GameState`] for a campaign.
pub fn create_initial_game_state(
    catalog: &CampaignCatalog,
    options: InitialStateOptions,
) -> Result<GameState, DomainError> {
    let query = options.campaign_id.as_deref().unwrap_or("classic");
    let campaign = catalog.get(query)?;
    let campaign_id = campaign.id.clone();
    let first_sector = catalog.first_sector_index(&campaign_id)?;
    let last_sector = catalog.last_sector_index(&campaign_id)?;
    let timer_enabled = options.timer_enabled.unwrap_or(true);
    let sector_index = options.start_sector.unwrap_or(first_sector);
    let highest_unlocked_sector = if campaign.unlock_all_sectors {
        last_sector
    } else {
        options.highest_unlocked_sector.unwrap_or(first_sector)
    };
    let sector = catalog.sector(&campaign_id, sector_index)?;
    let effective_time_limit = if timer_enabled {
        sector.time_limit_sec
    } else {
        None
    };
    let puzzle = build_puzzle(campaign, sector_index, 0, options.seed_offset)?;
    let node_count = puzzle.options.len();

    Ok(GameState {
        campaign_id,
        timer_enabled,
        phase: if options.autostart {
            GamePhase::Playing
        } else {
            GamePhase::Title
        },
        sector_index,
        highest_unlocked_sector,
        puzzle_index_in_sector: 0,
        puzzle,
        node_statuses: vec![NodeStatus::Idle; node_count],
        locked_values: Vec::new(),
        score: 0,
        best_score: options.best_score,
        combo: 0,
        max_combo: 0,
        integrity: MAX_INTEGRITY,
        max_integrity: MAX_INTEGRITY,
        equations_solved: 0,
        correct_hits: 0,
        total_attempts: 0,
        time_remaining_sec: effective_time_limit.map(f64::from),
        time_limit_sec: effective_time_limit,
        boss_hp: 100,
        hint_open: false,
        hint_revealed_for_puzzle: false,
        hint_step_index: 1,
        hints_used: 0,
        elapsed_sec: 0.0,
        feedback_seq: 1,
        feedback: None,
        end_snapshot: None,
    })
}

/// Starts or restarts a game run with explicit deterministic `seed_offset`.
pub fn start_game_run(
    prev: &GameState,
    catalog: &CampaignCatalog,
    options: StartRunOptions,
) -> Result<GameState, DomainError> {
    let query = options.campaign_id.as_deref().unwrap_or(&prev.campaign_id);
    let campaign = catalog.get(query)?;
    let campaign_id = campaign.id.clone();
    let first_sector = catalog.first_sector_index(&campaign_id)?;
    let last_sector = catalog.last_sector_index(&campaign_id)?;
    let timer_enabled = options.timer_enabled.unwrap_or(prev.timer_enabled);
    let highest_unlocked_sector = if campaign.unlock_all_sectors {
        last_sector
    } else {
        options
            .highest_unlocked_sector
            .unwrap_or(prev.highest_unlocked_sector)
    };
    let best_score = options.best_score.unwrap_or(prev.best_score);
    let requested = options.target_sector.unwrap_or(first_sector);
    let sector_index = if campaign.unlock_all_sectors || requested <= highest_unlocked_sector {
        requested
    } else {
        highest_unlocked_sector
    };
    let sector = catalog.sector(&campaign_id, sector_index)?;
    let effective_time_limit = if timer_enabled {
        sector.time_limit_sec
    } else {
        None
    };
    let puzzle = build_puzzle(campaign, sector_index, 0, options.seed_offset)?;
    let node_count = puzzle.options.len();

    Ok(GameState {
        campaign_id,
        timer_enabled,
        phase: GamePhase::Playing,
        sector_index,
        highest_unlocked_sector,
        puzzle_index_in_sector: 0,
        puzzle,
        node_statuses: vec![NodeStatus::Idle; node_count],
        locked_values: Vec::new(),
        score: 0,
        best_score,
        combo: 0,
        max_combo: 0,
        integrity: MAX_INTEGRITY,
        max_integrity: MAX_INTEGRITY,
        equations_solved: 0,
        correct_hits: 0,
        total_attempts: 0,
        time_remaining_sec: effective_time_limit.map(f64::from),
        time_limit_sec: effective_time_limit,
        boss_hp: 100,
        hint_open: false,
        hint_revealed_for_puzzle: false,
        hint_step_index: 1,
        hints_used: 0,
        elapsed_sec: 0.0,
        feedback_seq: prev.feedback_seq,
        feedback: None,
        end_snapshot: None,
    })
}

/// Fires at the arena answer node at `slot_index` (`0..6`).
pub fn fire_at_slot(
    state: &GameState,
    catalog: &CampaignCatalog,
    slot_index: usize,
) -> ShotOutcome {
    if state.phase != GamePhase::Playing {
        return ShotOutcome {
            state: state.clone(),
            result: ShotResult::Ignored,
            slot_index,
            score_delta: 0,
            events: Vec::new(),
        };
    }

    let Some(option) = state.puzzle.options.get(slot_index) else {
        return ShotOutcome {
            state: state.clone(),
            result: ShotResult::Ignored,
            slot_index,
            score_delta: 0,
            events: Vec::new(),
        };
    };

    if state.node_statuses.get(slot_index).copied() != Some(NodeStatus::Idle) {
        return ShotOutcome {
            state: state.clone(),
            result: ShotResult::Ignored,
            slot_index,
            score_delta: 0,
            events: Vec::new(),
        };
    }

    let next_seq = state.feedback_seq + 1;
    let mut next_statuses = state.node_statuses.clone();
    let total_attempts = state.total_attempts + 1;
    let mut events = vec![GameEvent::ShotFired { slot_index }];

    if option.is_answer {
        next_statuses[slot_index] = NodeStatus::Locked;
        let mut next_locked = state.locked_values.clone();
        next_locked.push(option.value.clone());
        let next_combo = state.combo + 1;
        let next_max_combo = state.max_combo.max(next_combo);
        let correct_hits = state.correct_hits + 1;

        // P0 fix: check sticky `hint_revealed_for_puzzle`, NOT `hint_open`.
        let hint_penalty = if state.hint_revealed_for_puzzle {
            0.75
        } else {
            1.0
        };
        let time_bonus = state
            .time_remaining_sec
            .map_or(0.0, |rem| (rem * 8.0).round());
        let base_points = 150.0 * (state.sector_index as f64);
        let combo_multiplier = 1.0 + f64::from((next_combo - 1).min(6)) * 0.25;
        let score_delta = ((base_points * combo_multiplier + time_bonus) * hint_penalty)
            .round()
            .max(0.0) as u64;
        let next_score = state.score + score_delta;
        let next_best = state.best_score.max(next_score);

        let all_locked = state
            .puzzle
            .answers
            .iter()
            .all(|ans| next_locked.iter().any(|locked| locked.matches(ans)));

        if !all_locked {
            let remaining = state.puzzle.answers.len().saturating_sub(next_locked.len());
            events.push(GameEvent::RootLocked {
                slot_index,
                combo: next_combo,
            });
            let mut next_state = state.clone();
            next_state.node_statuses = next_statuses;
            next_state.locked_values = next_locked;
            next_state.score = next_score;
            next_state.best_score = next_best;
            next_state.combo = next_combo;
            next_state.max_combo = next_max_combo;
            next_state.correct_hits = correct_hits;
            next_state.total_attempts = total_attempts;
            next_state.feedback_seq = next_seq;
            next_state.feedback = Some(FeedbackBanner {
                id: next_seq,
                kind: FeedbackKind::RootLock,
                message: format!("Root {} Locked", option.label),
                detail: format!("{remaining} harmonic root remaining"),
            });
            return ShotOutcome {
                state: next_state,
                result: ShotResult::RootLocked,
                slot_index,
                score_delta,
                events,
            };
        }

        // Equation completely solved!
        let Ok(campaign) = catalog.get(&state.campaign_id) else {
            return ShotOutcome {
                state: state.clone(),
                result: ShotResult::Ignored,
                slot_index,
                score_delta: 0,
                events: Vec::new(),
            };
        };
        let Ok(sector) = catalog.sector(&state.campaign_id, state.sector_index) else {
            return ShotOutcome {
                state: state.clone(),
                result: ShotResult::Ignored,
                slot_index,
                score_delta: 0,
                events: Vec::new(),
            };
        };

        let effective_time_limit = if state.timer_enabled {
            sector.time_limit_sec
        } else {
            None
        };
        let next_equations_solved = state.equations_solved + 1;
        let next_puzzle_index = state.puzzle_index_in_sector + 1;
        let next_boss_hp = if sector.is_boss {
            let remaining_puzzles = sector.puzzle_count.saturating_sub(next_puzzle_index);
            ((remaining_puzzles as f64 / sector.puzzle_count as f64) * 100.0).round() as u32
        } else {
            state.boss_hp
        };
        let solved_mastery = compute_solved_mastery(state);

        // Sector cleared?
        if next_puzzle_index >= sector.puzzle_count {
            let is_last = catalog
                .is_last_sector(&state.campaign_id, state.sector_index)
                .unwrap_or(true);

            if is_last {
                let victory_bonus = 1000_u64;
                let total_score = next_score + victory_bonus;
                let mut victory_state = state.clone();
                victory_state.phase = GamePhase::Victory;
                victory_state.node_statuses = next_statuses;
                victory_state.locked_values = next_locked;
                victory_state.score = total_score;
                victory_state.best_score = next_best.max(total_score);
                victory_state.combo = next_combo;
                victory_state.max_combo = next_max_combo;
                victory_state.equations_solved = next_equations_solved;
                victory_state.correct_hits = correct_hits;
                victory_state.total_attempts = total_attempts;
                victory_state.boss_hp = 0;
                victory_state.hint_open = false;
                victory_state.feedback_seq = next_seq;
                victory_state.feedback = Some(FeedbackBanner {
                    id: next_seq,
                    kind: FeedbackKind::Clear,
                    message: if state.campaign_id == "classic" {
                        "Citadel Boss Core Neutralized".to_string()
                    } else {
                        format!("{} Complete", campaign.short_name)
                    },
                    detail: if state.campaign_id == "classic" {
                        "The Quadratic City is synchronized".to_string()
                    } else {
                        format!("{} cleared", sector.name)
                    },
                });
                victory_state.end_snapshot = Some(create_snapshot(&victory_state, catalog));

                events.push(GameEvent::Victory {
                    slot_index,
                    puzzle_id: state.puzzle.id.clone(),
                    mastery: solved_mastery,
                });

                return ShotOutcome {
                    state: victory_state,
                    result: ShotResult::Victory,
                    slot_index,
                    score_delta: score_delta + victory_bonus,
                    events,
                };
            }

            let next_sector_idx = catalog
                .next_sector_index(&state.campaign_id, state.sector_index)
                .ok()
                .flatten()
                .unwrap_or(state.sector_index + 1);
            let last_sector_idx = catalog
                .last_sector_index(&state.campaign_id)
                .unwrap_or(next_sector_idx);
            let highest_unlocked = if campaign.unlock_all_sectors {
                last_sector_idx
            } else {
                state.highest_unlocked_sector.max(next_sector_idx)
            };
            let next_sector_name = catalog
                .sector(&state.campaign_id, next_sector_idx)
                .map_or_else(|_| format!("Sector {next_sector_idx}"), |s| s.name.clone());
            let clear_bonus = 400_u64 * (state.sector_index as u64);
            let total_score = next_score + clear_bonus;

            events.push(GameEvent::SectorCleared {
                slot_index,
                puzzle_id: state.puzzle.id.clone(),
                mastery: solved_mastery,
            });

            let mut clear_state = state.clone();
            clear_state.phase = GamePhase::SectorClear;
            clear_state.highest_unlocked_sector = highest_unlocked;
            clear_state.node_statuses = next_statuses;
            clear_state.locked_values = next_locked;
            clear_state.score = total_score;
            clear_state.best_score = next_best.max(total_score);
            clear_state.combo = next_combo;
            clear_state.max_combo = next_max_combo;
            clear_state.equations_solved = next_equations_solved;
            clear_state.correct_hits = correct_hits;
            clear_state.total_attempts = total_attempts;
            clear_state.hint_open = false;
            clear_state.feedback_seq = next_seq;
            clear_state.feedback = Some(FeedbackBanner {
                id: next_seq,
                kind: FeedbackKind::Clear,
                message: format!("{} Cleared", sector.name),
                detail: format!("Proceeding to {next_sector_name}"),
            });

            return ShotOutcome {
                state: clear_state,
                result: ShotResult::SectorCleared,
                slot_index,
                score_delta: score_delta + clear_bonus,
                events,
            };
        }

        // Advance to next equation in current sector.
        let Ok(next_puzzle) = build_puzzle(
            campaign,
            state.sector_index,
            next_puzzle_index,
            next_equations_solved,
        ) else {
            return ShotOutcome {
                state: state.clone(),
                result: ShotResult::Ignored,
                slot_index,
                score_delta: 0,
                events: Vec::new(),
            };
        };
        let next_node_count = next_puzzle.options.len();

        events.push(GameEvent::PuzzleSolved {
            slot_index,
            combo: next_combo,
            puzzle_id: state.puzzle.id.clone(),
            mastery: solved_mastery,
        });

        let mut next_state = state.clone();
        next_state.puzzle_index_in_sector = next_puzzle_index;
        next_state.puzzle = next_puzzle;
        next_state.node_statuses = vec![NodeStatus::Idle; next_node_count];
        next_state.locked_values = Vec::new();
        next_state.score = next_score;
        next_state.best_score = next_best;
        next_state.combo = next_combo;
        next_state.max_combo = next_max_combo;
        next_state.equations_solved = next_equations_solved;
        next_state.correct_hits = correct_hits;
        next_state.total_attempts = total_attempts;
        next_state.time_remaining_sec = effective_time_limit.map(f64::from);
        next_state.time_limit_sec = effective_time_limit;
        next_state.boss_hp = next_boss_hp;
        next_state.hint_open = false;
        next_state.hint_revealed_for_puzzle = false;
        next_state.hint_step_index = 1;
        next_state.feedback_seq = next_seq;
        next_state.feedback = Some(FeedbackBanner {
            id: next_seq,
            kind: FeedbackKind::Hit,
            message: if sector.is_boss {
                format!("Boss Core Hit · {next_boss_hp}% Integrity Left")
            } else {
                format!("Node {} Synchronized", option.label)
            },
            detail: format!("+{score_delta} pts"),
        });

        return ShotOutcome {
            state: next_state,
            result: ShotResult::PuzzleSolved,
            slot_index,
            score_delta,
            events,
        };
    }

    // Wrong answer hit.
    next_statuses[slot_index] = NodeStatus::Wrong;
    let next_integrity = state.integrity.saturating_sub(1);

    if next_integrity == 0 {
        let mut defeat_state = state.clone();
        defeat_state.phase = GamePhase::GameOver;
        defeat_state.node_statuses = next_statuses;
        defeat_state.combo = 0;
        defeat_state.integrity = 0;
        defeat_state.total_attempts = total_attempts;
        defeat_state.hint_open = false;
        defeat_state.feedback_seq = next_seq;
        defeat_state.feedback = Some(FeedbackBanner {
            id: next_seq,
            kind: FeedbackKind::Wrong,
            message: "Shield Integrity Depleted".to_string(),
            detail: format!("Node {} caused harmonic overload", option.label),
        });
        defeat_state.end_snapshot = Some(create_snapshot(&defeat_state, catalog));

        events.push(GameEvent::WrongHit {
            slot_index,
            puzzle_id: state.puzzle.id.clone(),
            is_game_over: true,
        });

        return ShotOutcome {
            state: defeat_state,
            result: ShotResult::GameOver,
            slot_index,
            score_delta: 0,
            events,
        };
    }

    events.push(GameEvent::WrongHit {
        slot_index,
        puzzle_id: state.puzzle.id.clone(),
        is_game_over: false,
    });

    let mut wrong_state = state.clone();
    wrong_state.node_statuses = next_statuses;
    wrong_state.combo = 0;
    wrong_state.integrity = next_integrity;
    wrong_state.total_attempts = total_attempts;
    wrong_state.feedback_seq = next_seq;
    wrong_state.feedback = Some(FeedbackBanner {
        id: next_seq,
        kind: FeedbackKind::Wrong,
        message: format!("Dissonance on {}", option.label),
        detail: format!("Shield integrity {next_integrity}/{}", state.max_integrity),
    });

    ShotOutcome {
        state: wrong_state,
        result: ShotResult::WrongHit,
        slot_index,
        score_delta: 0,
        events,
    }
}

/// Transitions from [`GamePhase::SectorClear`] to the next sector in the campaign.
pub fn proceed_to_next_sector(
    state: &GameState,
    catalog: &CampaignCatalog,
) -> Result<GameState, DomainError> {
    if state.phase != GamePhase::SectorClear {
        return Ok(state.clone());
    }
    let campaign = catalog.get(&state.campaign_id)?;
    let Some(next_sector_idx) =
        catalog.next_sector_index(&state.campaign_id, state.sector_index)?
    else {
        return Ok(state.clone());
    };
    let next_sector = catalog.sector(&state.campaign_id, next_sector_idx)?;
    let effective_time_limit = if state.timer_enabled {
        next_sector.time_limit_sec
    } else {
        None
    };
    let puzzle = build_puzzle(
        campaign,
        next_sector_idx,
        0,
        state.equations_solved + (next_sector_idx as u32),
    )?;
    let node_count = puzzle.options.len();

    let mut next_state = state.clone();
    next_state.phase = GamePhase::Playing;
    next_state.sector_index = next_sector_idx;
    next_state.puzzle_index_in_sector = 0;
    next_state.puzzle = puzzle;
    next_state.node_statuses = vec![NodeStatus::Idle; node_count];
    next_state.locked_values = Vec::new();
    next_state.integrity = if campaign.restore_integrity_between_sectors {
        MAX_INTEGRITY
    } else {
        state.integrity
    };
    next_state.time_remaining_sec = effective_time_limit.map(f64::from);
    next_state.time_limit_sec = effective_time_limit;
    next_state.boss_hp = if next_sector.is_boss {
        100
    } else {
        state.boss_hp
    };
    next_state.hint_open = false;
    next_state.hint_revealed_for_puzzle = false;
    next_state.hint_step_index = 1;
    next_state.feedback = None;
    Ok(next_state)
}

/// Advances the run timer by `dt_sec` seconds.
pub fn tick_timer(state: &GameState, catalog: &CampaignCatalog, dt_sec: f64) -> TickOutcome {
    if state.phase != GamePhase::Playing || dt_sec <= 0.0 {
        return TickOutcome {
            state: state.clone(),
            timed_out: false,
            events: Vec::new(),
        };
    }

    let next_elapsed = state.elapsed_sec + dt_sec;
    let Some(time_remaining) = state.time_remaining_sec else {
        let mut next_state = state.clone();
        next_state.elapsed_sec = next_elapsed;
        return TickOutcome {
            state: next_state,
            timed_out: false,
            events: Vec::new(),
        };
    };

    if !state.timer_enabled {
        let mut next_state = state.clone();
        next_state.elapsed_sec = next_elapsed;
        return TickOutcome {
            state: next_state,
            timed_out: false,
            events: Vec::new(),
        };
    }

    let next_remaining = time_remaining - dt_sec;
    if next_remaining > 0.0 {
        let prev_ceil = time_remaining.ceil() as u32;
        let next_ceil = next_remaining.ceil() as u32;
        let mut events = Vec::new();
        if next_remaining <= 6.0 && next_ceil != prev_ceil {
            events.push(GameEvent::SurgeTick {
                seconds_left: next_ceil,
            });
        }
        let mut next_state = state.clone();
        next_state.elapsed_sec = next_elapsed;
        next_state.time_remaining_sec = Some(next_remaining);
        return TickOutcome {
            state: next_state,
            timed_out: false,
            events,
        };
    }

    // Surge timer expired!
    let next_seq = state.feedback_seq + 1;
    let next_integrity = state.integrity.saturating_sub(1);
    if next_integrity == 0 {
        let mut defeat_state = state.clone();
        defeat_state.phase = GamePhase::GameOver;
        defeat_state.elapsed_sec = next_elapsed;
        defeat_state.time_remaining_sec = Some(0.0);
        defeat_state.combo = 0;
        defeat_state.integrity = 0;
        defeat_state.hint_open = false;
        defeat_state.feedback_seq = next_seq;
        defeat_state.feedback = Some(FeedbackBanner {
            id: next_seq,
            kind: FeedbackKind::Timeout,
            message: "Surge Timer Overload".to_string(),
            detail: "Shield integrity depleted".to_string(),
        });
        defeat_state.end_snapshot = Some(create_snapshot(&defeat_state, catalog));
        return TickOutcome {
            state: defeat_state,
            timed_out: true,
            events: vec![GameEvent::Timeout { is_game_over: true }],
        };
    }

    let effective_time_limit = catalog
        .sector(&state.campaign_id, state.sector_index)
        .ok()
        .and_then(|s| {
            if state.timer_enabled {
                s.time_limit_sec
            } else {
                None
            }
        });

    let mut next_state = state.clone();
    next_state.elapsed_sec = next_elapsed;
    next_state.time_remaining_sec = effective_time_limit.map(f64::from);
    next_state.combo = 0;
    next_state.integrity = next_integrity;
    next_state.feedback_seq = next_seq;
    next_state.feedback = Some(FeedbackBanner {
        id: next_seq,
        kind: FeedbackKind::Timeout,
        message: "Surge Pulse Hit".to_string(),
        detail: format!(
            "Timer reset · Shield {next_integrity}/{}",
            state.max_integrity
        ),
    });

    TickOutcome {
        state: next_state,
        timed_out: true,
        events: vec![GameEvent::Timeout {
            is_game_over: false,
        }],
    }
}

/// Toggles the hint / memo panel visibility.
///
/// P0 fix: `hint_revealed_for_puzzle` is sticky for the current puzzle and
/// `hints_used` increments at most ONCE per puzzle (on `false -> true`).
#[must_use]
pub fn toggle_hint_protocol(state: &GameState) -> GameState {
    if state.phase != GamePhase::Playing {
        return state.clone();
    }
    let opening = !state.hint_open;
    let mut next_state = state.clone();
    next_state.hint_open = opening;
    if opening && !state.hint_revealed_for_puzzle {
        next_state.hint_revealed_for_puzzle = true;
        next_state.hints_used += 1;
    }
    next_state
}

/// Reveals the next worked hint step and opens the hint panel.
///
/// P0 fix: marks `hint_revealed_for_puzzle = true` and increments `hints_used`
/// at most once per puzzle.
#[must_use]
pub fn reveal_next_hint_step(state: &GameState) -> GameState {
    if state.phase != GamePhase::Playing {
        return state.clone();
    }
    let max_steps = state.puzzle.hint_steps.len().max(1);
    let mut next_state = state.clone();
    next_state.hint_open = true;
    next_state.hint_step_index = (state.hint_step_index + 1).min(max_steps);
    if !state.hint_revealed_for_puzzle {
        next_state.hint_revealed_for_puzzle = true;
        next_state.hints_used += 1;
    }
    next_state
}

/// Pauses or resumes an active run.
#[must_use]
pub fn set_paused(state: &GameState, paused: bool) -> GameState {
    let mut next_state = state.clone();
    if paused && state.phase == GamePhase::Playing {
        next_state.phase = GamePhase::Paused;
    } else if !paused && state.phase == GamePhase::Paused {
        next_state.phase = GamePhase::Playing;
    }
    next_state
}

/// Jumps directly to a target sector and 0-based puzzle index within that sector.
///
/// Uses `sector.is_boss` dynamically instead of hardcoded `sector_id == 4`.
pub fn jump_to_puzzle(
    state: &GameState,
    catalog: &CampaignCatalog,
    target_sector: usize,
    puzzle_index: usize,
) -> Result<GameState, DomainError> {
    let campaign = catalog.get(&state.campaign_id)?;
    if !campaign.unlock_all_sectors && target_sector > state.highest_unlocked_sector {
        return Ok(state.clone());
    }
    let sector = catalog.sector(&state.campaign_id, target_sector)?;
    let clamped_idx = puzzle_index.min(sector.puzzle_count.saturating_sub(1));
    let effective_time_limit = if state.timer_enabled {
        sector.time_limit_sec
    } else {
        None
    };
    let puzzle = build_puzzle(
        campaign,
        target_sector,
        clamped_idx,
        (clamped_idx + target_sector) as u32,
    )?;
    let node_count = puzzle.options.len();
    let boss_hp = if sector.is_boss {
        let remaining = sector.puzzle_count.saturating_sub(clamped_idx);
        ((remaining as f64 / sector.puzzle_count as f64) * 100.0).round() as u32
    } else {
        100
    };

    let mut next_state = state.clone();
    next_state.phase = GamePhase::Playing;
    next_state.sector_index = target_sector;
    next_state.puzzle_index_in_sector = clamped_idx;
    next_state.puzzle = puzzle;
    next_state.node_statuses = vec![NodeStatus::Idle; node_count];
    next_state.locked_values = Vec::new();
    next_state.time_remaining_sec = effective_time_limit.map(f64::from);
    next_state.time_limit_sec = effective_time_limit;
    next_state.boss_hp = boss_hp;
    next_state.hint_open = false;
    next_state.hint_revealed_for_puzzle = false;
    next_state.hint_step_index = 1;
    next_state.feedback = None;
    next_state.end_snapshot = None;
    Ok(next_state)
}
