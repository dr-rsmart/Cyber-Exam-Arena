//! Comprehensive unit, golden-parity, regression, and property tests for `cyber_domain`.

#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::collections::HashSet;
use std::path::PathBuf;

use cyber_domain::{
    build_puzzle, campaign_seed_hash, compute_puzzle_seed, create_initial_game_state,
    deserialize_save_or_default, fire_at_slot, jump_to_puzzle, proceed_to_next_sector,
    reveal_next_hint_step, sanitize_mastery_record, seeded_order, serialize_save, tick_timer,
    toggle_hint_protocol, validate_campaign, AnswerValue, CampaignCatalog, CampaignFile,
    CampaignManifest, GameEvent, GamePhase, InitialStateOptions, NodeStatus, PuzzleDef,
    QuestionMastery, SaveData, SectorDef, ShotResult, CAMPAIGN_SCHEMA_VERSION, MAX_INTEGRITY,
};
use proptest::prelude::*;
use serde::Deserialize;

fn workspace_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("..")
}

fn load_bundled_catalog() -> CampaignCatalog {
    let assets_dir = workspace_root().join("assets");
    let manifest_raw = std::fs::read_to_string(assets_dir.join("campaigns").join("manifest.json"))
        .expect("read manifest.json");
    let manifest: CampaignManifest =
        serde_json::from_str(&manifest_raw).expect("parse manifest.json");
    assert_eq!(manifest.schema_version, CAMPAIGN_SCHEMA_VERSION);

    let mut catalog = CampaignCatalog::new();
    for entry in &manifest.campaigns {
        let json =
            std::fs::read_to_string(assets_dir.join(&entry.path)).expect("read campaign json");
        catalog.register_json(&json).expect("register campaign");
    }
    catalog
}

#[test]
fn loads_and_validates_all_three_bundled_campaigns() {
    let catalog = load_bundled_catalog();
    assert_eq!(catalog.campaigns().len(), 3);

    // Alias resolution (case-insensitive)
    assert_eq!(catalog.resolve_campaign_id("CLASSIC"), Some("classic"));
    assert_eq!(catalog.resolve_campaign_id("P1"), Some("nsc-2025-p1"));
    assert_eq!(catalog.resolve_campaign_id("p2"), Some("nsc-2025-p2"));

    // Classic: 16 puzzle templates across 4 sectors
    let classic = catalog.get("classic").unwrap();
    validate_campaign(classic).unwrap();
    let classic_templates: usize = classic.sectors.iter().map(|s| s.puzzles.len()).sum();
    assert_eq!(classic_templates, 16);

    // NSC 2025 P1: 150 total marks
    let p1 = catalog.get("nsc-2025-p1").unwrap();
    validate_campaign(p1).unwrap();
    let p1_marks: u32 = p1
        .sectors
        .iter()
        .flat_map(|s| s.puzzles.iter())
        .filter_map(|p| p.marks)
        .sum();
    assert_eq!(p1_marks, 150);

    // NSC 2025 P2: 150 total marks
    let p2 = catalog.get("nsc-2025-p2").unwrap();
    validate_campaign(p2).unwrap();
    let p2_marks: u32 = p2
        .sectors
        .iter()
        .flat_map(|s| s.puzzles.iter())
        .filter_map(|p| p.marks)
        .sum();
    assert_eq!(p2_marks, 150);
}

#[derive(Debug, Deserialize)]
struct GoldenFixtureFile {
    schema_version: u32,
    seeded_order_vectors: Vec<SeededOrderVector>,
}

#[derive(Debug, Deserialize)]
struct SeededOrderVector {
    campaign_id: String,
    sector_id: usize,
    index_in_sector: usize,
    seed_offset: u32,
    campaign_seed_hash: u32,
    computed_seed: u32,
    puzzle_id: String,
    input_values: Vec<AnswerValue>,
    ordered_values: Vec<AnswerValue>,
    ordered_labels: Vec<String>,
    is_answer_flags: Vec<bool>,
}

#[test]
fn golden_seeded_order_lcg_parity() {
    let catalog = load_bundled_catalog();
    let raw = std::fs::read_to_string(
        workspace_root()
            .join("fixtures")
            .join("golden_replays.json"),
    )
    .expect("read golden_replays.json");
    let fixture: GoldenFixtureFile = serde_json::from_str(&raw).expect("parse golden_replays.json");
    assert_eq!(fixture.schema_version, 1);
    assert!(!fixture.seeded_order_vectors.is_empty());

    for vec in &fixture.seeded_order_vectors {
        assert_eq!(
            campaign_seed_hash(&vec.campaign_id),
            vec.campaign_seed_hash,
            "campaign_seed_hash mismatch for {}",
            vec.campaign_id
        );
        let seed = compute_puzzle_seed(
            vec.sector_id,
            vec.index_in_sector,
            vec.seed_offset,
            &vec.campaign_id,
        );
        assert_eq!(
            seed, vec.computed_seed,
            "seed mismatch for {}",
            vec.puzzle_id
        );

        let ordered = seeded_order(&vec.input_values, seed);
        assert_eq!(
            ordered, vec.ordered_values,
            "seeded_order mismatch for {}",
            vec.puzzle_id
        );

        let campaign = catalog.get(&vec.campaign_id).unwrap();
        let puzzle = build_puzzle(
            campaign,
            vec.sector_id,
            vec.index_in_sector,
            vec.seed_offset,
        )
        .unwrap();
        assert_eq!(puzzle.id, vec.puzzle_id);
        let labels: Vec<String> = puzzle.options.iter().map(|o| o.label.clone()).collect();
        let flags: Vec<bool> = puzzle.options.iter().map(|o| o.is_answer).collect();
        assert_eq!(
            labels, vec.ordered_labels,
            "labels mismatch for {}",
            vec.puzzle_id
        );
        assert_eq!(
            flags, vec.is_answer_flags,
            "flags mismatch for {}",
            vec.puzzle_id
        );
    }
}

#[test]
fn full_classic_progression_dual_root_surge_boss_and_victory() {
    let catalog = load_bundled_catalog();
    let mut state = create_initial_game_state(
        &catalog,
        InitialStateOptions {
            campaign_id: Some("classic".to_string()),
            autostart: true,
            ..Default::default()
        },
    )
    .unwrap();

    // Sector 1: 3 single-answer puzzles -> SectorClear
    for i in 0..3 {
        let ans_slot = state
            .puzzle
            .options
            .iter()
            .position(|o| o.is_answer)
            .unwrap();
        let outcome = fire_at_slot(&state, &catalog, ans_slot);
        state = outcome.state;
        if i < 2 {
            assert_eq!(outcome.result, ShotResult::PuzzleSolved);
        } else {
            assert_eq!(outcome.result, ShotResult::SectorCleared);
            assert_eq!(state.phase, GamePhase::SectorClear);
        }
    }

    // Proceed to Sector 2 (dual-root quadratics)
    state = proceed_to_next_sector(&state, &catalog).unwrap();
    assert_eq!(state.sector_index, 2);
    assert_eq!(state.phase, GamePhase::Playing);

    for i in 0..3 {
        let answer_slots: Vec<usize> = state
            .puzzle
            .options
            .iter()
            .enumerate()
            .filter_map(|(idx, o)| o.is_answer.then_some(idx))
            .collect();
        assert_eq!(answer_slots.len(), 2);

        let first = fire_at_slot(&state, &catalog, answer_slots[0]);
        assert_eq!(first.result, ShotResult::RootLocked);
        state = first.state;

        let second = fire_at_slot(&state, &catalog, answer_slots[1]);
        state = second.state;
        if i < 2 {
            assert_eq!(second.result, ShotResult::PuzzleSolved);
        } else {
            assert_eq!(second.result, ShotResult::SectorCleared);
        }
    }

    // Proceed to Sector 3 (timed surge)
    state = proceed_to_next_sector(&state, &catalog).unwrap();
    assert_eq!(state.sector_index, 3);
    assert_eq!(state.time_limit_sec, Some(28));

    // Tick down to <= 6s to verify surge_tick event
    let t1 = tick_timer(&state, &catalog, 22.5);
    assert!(!t1.timed_out);
    assert!(t1
        .events
        .iter()
        .any(|e| matches!(e, GameEvent::SurgeTick { seconds_left: 6 })));
    state = t1.state;

    // Tick past 0 to trigger timeout and lose 1 integrity
    let t2 = tick_timer(&state, &catalog, 6.0);
    assert!(t2.timed_out);
    assert_eq!(t2.state.integrity, MAX_INTEGRITY - 1);
    assert_eq!(t2.state.time_remaining_sec, Some(28.0));
    state = t2.state;

    // Clear Sector 3
    for i in 0..3 {
        let ans_slot = state
            .puzzle
            .options
            .iter()
            .position(|o| o.is_answer)
            .unwrap();
        let outcome = fire_at_slot(&state, &catalog, ans_slot);
        state = outcome.state;
        if i == 2 {
            assert_eq!(outcome.result, ShotResult::SectorCleared);
        }
    }

    // Proceed to Sector 4 (Boss Core: 4 puzzles)
    state = proceed_to_next_sector(&state, &catalog).unwrap();
    assert_eq!(state.sector_index, 4);
    assert_eq!(state.boss_hp, 100);

    for i in 0..4 {
        let ans_slot = state
            .puzzle
            .options
            .iter()
            .position(|o| o.is_answer)
            .unwrap();
        let outcome = fire_at_slot(&state, &catalog, ans_slot);
        state = outcome.state;
        if i < 3 {
            assert_eq!(outcome.result, ShotResult::PuzzleSolved);
            assert!(state.boss_hp < 100);
        } else {
            assert_eq!(outcome.result, ShotResult::Victory);
            assert_eq!(state.phase, GamePhase::Victory);
            assert_eq!(state.boss_hp, 0);
            assert!(state.end_snapshot.is_some());
        }
    }
}

#[test]
fn wrong_hits_trigger_gameover() {
    let catalog = load_bundled_catalog();
    let mut state = create_initial_game_state(
        &catalog,
        InitialStateOptions {
            campaign_id: Some("classic".to_string()),
            autostart: true,
            ..Default::default()
        },
    )
    .unwrap();

    let wrong_slots: Vec<usize> = state
        .puzzle
        .options
        .iter()
        .enumerate()
        .filter_map(|(idx, o)| (!o.is_answer).then_some(idx))
        .collect();
    assert_eq!(wrong_slots.len(), 5);

    for (idx, &slot) in wrong_slots.iter().enumerate() {
        let outcome = fire_at_slot(&state, &catalog, slot);
        state = outcome.state;
        if idx < 4 {
            assert_eq!(outcome.result, ShotResult::WrongHit);
            assert_eq!(state.node_statuses[slot], NodeStatus::Wrong);
        } else {
            assert_eq!(outcome.result, ShotResult::GameOver);
            assert_eq!(state.phase, GamePhase::GameOver);
            assert_eq!(state.integrity, 0);
            assert!(state.end_snapshot.is_some());
        }
    }
}

#[test]
fn p0_sticky_hint_exploit_fixed_and_single_count_hints_used() {
    let catalog = load_bundled_catalog();
    let base = create_initial_game_state(
        &catalog,
        InitialStateOptions {
            campaign_id: Some("classic".to_string()),
            autostart: true,
            ..Default::default()
        },
    )
    .unwrap();

    // Open hint, reveal step, close hint, open again, close again.
    let s1 = toggle_hint_protocol(&base);
    assert!(s1.hint_open);
    assert!(s1.hint_revealed_for_puzzle);
    assert_eq!(s1.hints_used, 1);

    let s2 = reveal_next_hint_step(&s1);
    assert_eq!(s2.hints_used, 1);

    // Close hint before answering — previously bypassed 0.75 penalty and faked 'mastered'!
    let s3 = toggle_hint_protocol(&s2);
    assert!(!s3.hint_open);
    assert!(s3.hint_revealed_for_puzzle);
    assert_eq!(s3.hints_used, 1);

    // Re-open & re-close: hints_used must still be 1!
    let s4 = toggle_hint_protocol(&toggle_hint_protocol(&s3));
    assert!(!s4.hint_open);
    assert_eq!(s4.hints_used, 1);

    // Compare score against clean solve (no hint)
    let ans_slot = base
        .puzzle
        .options
        .iter()
        .position(|o| o.is_answer)
        .unwrap();
    let clean = fire_at_slot(&base, &catalog, ans_slot);
    let hinted = fire_at_slot(&s4, &catalog, ans_slot);

    assert_eq!(clean.score_delta, 150);
    assert_eq!(hinted.score_delta, 113); // round(150 * 0.75) = 113

    // Verify mastery event is Assisted, not Mastered
    assert!(hinted.events.iter().any(|e| matches!(
        e,
        GameEvent::PuzzleSolved {
            mastery: QuestionMastery::Assisted,
            ..
        }
    )));

    // After advancing to next puzzle, sticky flag resets
    assert!(!hinted.state.hint_revealed_for_puzzle);
}

#[test]
fn dynamic_five_sector_campaign_support() {
    let make_puzzle = |id: &str| PuzzleDef {
        id: id.to_string(),
        category_label: "Test".to_string(),
        prompt_label: "Solve".to_string(),
        equation_display: "x = 1".to_string(),
        secondary_line: None,
        exam_ref: None,
        marks: Some(1),
        context_note: None,
        diagram_id: None,
        answers: vec![AnswerValue::Int(1)],
        distractors: vec![
            AnswerValue::Int(2),
            AnswerValue::Int(3),
            AnswerValue::Int(4),
            AnswerValue::Int(5),
            AnswerValue::Int(6),
        ],
        hint_steps: vec!["x is 1".to_string()],
    };

    let sectors: Vec<SectorDef> = (1..=5)
        .map(|idx| SectorDef {
            index: idx,
            code: format!("SECTOR 0{idx}"),
            name: format!("Sector {idx}"),
            subtitle: "Sub".to_string(),
            focus: "Focus".to_string(),
            puzzle_count: 1,
            time_limit_sec: None,
            accent_hex: "#3DC5BD".to_string(),
            secondary_hex: "#1E5C8A".to_string(),
            is_boss: idx == 5,
            puzzles: vec![make_puzzle(&format!("p5-s{idx}"))],
        })
        .collect();

    let campaign = CampaignFile {
        schema_version: CAMPAIGN_SCHEMA_VERSION,
        id: "five-sector".to_string(),
        code: "FIVE".to_string(),
        name: "Five Sector Campaign".to_string(),
        short_name: "Five".to_string(),
        subtitle: "Dynamic 5-sector test".to_string(),
        badge: "5 SECTORS".to_string(),
        aliases: vec!["5s".to_string()],
        unlock_all_sectors: true,
        restore_integrity_between_sectors: true,
        sectors,
    };

    let mut catalog = CampaignCatalog::new();
    catalog.register(campaign).unwrap();
    assert_eq!(catalog.sector_count("5s").unwrap(), 5);
    assert!(!catalog.is_last_sector("five-sector", 4).unwrap());
    assert!(catalog.is_last_sector("five-sector", 5).unwrap());

    let state = create_initial_game_state(
        &catalog,
        InitialStateOptions {
            campaign_id: Some("5s".to_string()),
            autostart: true,
            ..Default::default()
        },
    )
    .unwrap();

    // Jump to sector 5 (boss) and verify boss_hp + victory
    let boss_state = jump_to_puzzle(&state, &catalog, 5, 0).unwrap();
    assert_eq!(boss_state.sector_index, 5);
    assert_eq!(boss_state.boss_hp, 100);
    let ans_slot = boss_state
        .puzzle
        .options
        .iter()
        .position(|o| o.is_answer)
        .unwrap();
    let outcome = fire_at_slot(&boss_state, &catalog, ans_slot);
    assert_eq!(outcome.result, ShotResult::Victory);
    assert_eq!(outcome.state.boss_hp, 0);
}

#[test]
fn corrupted_save_json_recovers_gracefully() {
    let recovered = deserialize_save_or_default("{not valid json!!!");
    assert_eq!(recovered, SaveData::default());

    let wrong_version = deserialize_save_or_default(r#"{"schema_version": 999}"#);
    assert_eq!(wrong_version, SaveData::default());

    let raw_mastery = serde_json::json!({
        "lin-1": "mastered",
        "lin-2": "assisted",
        "lin-3": "missed",
        "bad-val": "cheated",
        "": "mastered",
        "num-val": 42
    });
    let sanitized = sanitize_mastery_record(&raw_mastery);
    assert_eq!(sanitized.len(), 3);
    assert_eq!(sanitized.get("lin-1"), Some(&QuestionMastery::Mastered));

    let mut save = SaveData::default();
    save.best_scores.insert("classic".to_string(), 4200);
    save.unlocked_sectors.insert("classic".to_string(), 3);
    save.mastery.insert("classic".to_string(), sanitized);
    let encoded = serialize_save(&save).unwrap();
    let decoded = deserialize_save_or_default(&encoded);
    assert_eq!(decoded, save);
}

proptest! {
    #[test]
    fn prop_build_puzzle_always_produces_six_unique_options_containing_all_answers(
        a1 in -50_i64..50_i64,
        a2 in -50_i64..50_i64,
        distractors in proptest::collection::vec(-50_i64..50_i64, 0..12),
        seed_offset in 0_u32..10_000_u32,
    ) {
        let answers = if a1 == a2 {
            vec![AnswerValue::Int(a1)]
        } else {
            vec![AnswerValue::Int(a1), AnswerValue::Int(a2)]
        };
        let campaign = CampaignFile {
            schema_version: CAMPAIGN_SCHEMA_VERSION,
            id: "prop-test".to_string(),
            code: "PROP".to_string(),
            name: "Prop".to_string(),
            short_name: "Prop".to_string(),
            subtitle: "Prop".to_string(),
            badge: "PROP".to_string(),
            aliases: vec![],
            unlock_all_sectors: true,
            restore_integrity_between_sectors: true,
            sectors: vec![SectorDef {
                index: 1,
                code: "S1".to_string(),
                name: "S1".to_string(),
                subtitle: "S1".to_string(),
                focus: "S1".to_string(),
                puzzle_count: 1,
                time_limit_sec: None,
                accent_hex: "#000000".to_string(),
                secondary_hex: "#111111".to_string(),
                is_boss: false,
                puzzles: vec![PuzzleDef {
                    id: "p1".to_string(),
                    category_label: "Cat".to_string(),
                    prompt_label: "Prompt".to_string(),
                    equation_display: "x".to_string(),
                    secondary_line: None,
                    exam_ref: None,
                    marks: None,
                    context_note: None,
                    diagram_id: None,
                    answers: answers.clone(),
                    distractors: distractors.into_iter().map(AnswerValue::Int).collect(),
                    hint_steps: vec!["step".to_string()],
                }],
            }],
        };

        let puzzle = build_puzzle(&campaign, 1, 0, seed_offset).unwrap();
        prop_assert_eq!(puzzle.options.len(), 6);

        let keys: HashSet<String> = puzzle
            .options
            .iter()
            .map(|o| o.value.canonical_key())
            .collect();
        prop_assert_eq!(keys.len(), 6);

        for ans in &answers {
            prop_assert!(puzzle.options.iter().any(|o| o.value.matches(ans) && o.is_answer));
        }
    }
}
