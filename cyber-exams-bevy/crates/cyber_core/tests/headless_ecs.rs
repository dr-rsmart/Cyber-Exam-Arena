#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::time::Duration;

use bevy::ecs::system::RunSystemOnce;
use bevy::prelude::*;
use bevy::state::app::StatesPlugin;
use cyber_core::{
    gameplay_input_active, ActiveSession, AppState, CatalogResource, CyberCorePlugin,
    DomainOutcomeEvent, FireSlotIntent, HitstopTimer, JumpToPuzzleIntent, NextSectorIntent,
    OverlayState, PersistenceResource, RevealNextHintStepIntent, RunPhase, SetOverlayIntent,
    StartRunIntent, ToggleHintIntent, TogglePauseIntent, SAVE_STORAGE_KEY,
};
use cyber_domain::{
    create_initial_game_state, deserialize_save_or_default, CampaignCatalog, CampaignManifest,
    CommandEntry, GameEvent, InitialStateOptions, NodeStatus,
};
use cyber_platform::MemoryPersistence;

fn assets_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../assets")
}

fn load_catalog_from_assets() -> CampaignCatalog {
    let assets_dir = assets_root();
    let manifest_raw = fs::read_to_string(assets_dir.join("campaigns/manifest.json"))
        .expect("campaigns/manifest.json should be readable");
    let manifest: CampaignManifest =
        serde_json::from_str(&manifest_raw).expect("campaigns/manifest.json should parse");

    let mut catalog = CampaignCatalog::new();
    for entry in &manifest.campaigns {
        let campaign_raw = fs::read_to_string(assets_dir.join(&entry.path))
            .unwrap_or_else(|e| panic!("failed to read {}: {e}", entry.path));
        catalog
            .register_json(&campaign_raw)
            .unwrap_or_else(|e| panic!("failed to register {}: {e}", entry.id));
    }
    catalog
}

fn build_headless_app() -> App {
    let catalog = load_catalog_from_assets();
    let initial_state = create_initial_game_state(&catalog, InitialStateOptions::default())
        .expect("initial game state should build");

    let session = ActiveSession {
        selected_sector: initial_state.sector_index,
        state: initial_state,
        muted: false,
        mastery: BTreeMap::new(),
        command_log: Vec::new(),
        fixed_tick: 0,
    };

    let mut app = App::new();
    app.add_plugins((MinimalPlugins, StatesPlugin, CyberCorePlugin))
        .insert_resource(CatalogResource(catalog))
        .insert_resource(session)
        .insert_resource(PersistenceResource(Box::new(MemoryPersistence::new())));

    // Boot from Loading -> Title.
    app.world_mut()
        .resource_mut::<NextState<AppState>>()
        .set(AppState::Title);
    app.update();
    app.update();
    app
}

fn drain_domain_outcomes(app: &mut App) -> Vec<GameEvent> {
    let mut events = app.world_mut().resource_mut::<Events<DomainOutcomeEvent>>();
    events.drain().map(|e| e.0).collect()
}

#[test]
fn title_to_playing_to_sector_clear_and_victory() {
    let mut app = build_headless_app();
    assert_eq!(
        *app.world().resource::<State<AppState>>().get(),
        AppState::Title
    );

    // Start classic campaign at sector 1.
    app.world_mut().send_event(StartRunIntent {
        sector_index: Some(1),
    });
    app.update();
    app.update();

    assert_eq!(
        *app.world().resource::<State<AppState>>().get(),
        AppState::InRun
    );
    assert_eq!(
        *app.world().resource::<State<RunPhase>>().get(),
        RunPhase::Playing
    );

    let mut sector_clears = 0usize;
    let mut victories = 0usize;

    for _step in 0..200 {
        let phase = *app.world().resource::<State<RunPhase>>().get();
        match phase {
            RunPhase::Playing => {
                let target_slot = {
                    let session = app.world().resource::<ActiveSession>();
                    let puzzle = session
                        .state
                        .current_puzzle
                        .as_ref()
                        .expect("active puzzle should exist in Playing");
                    puzzle
                        .options
                        .iter()
                        .enumerate()
                        .find(|(idx, opt)| {
                            opt.is_correct && session.state.node_statuses[*idx] == NodeStatus::Idle
                        })
                        .map(|(idx, _)| idx)
                        .expect("at least one idle correct slot should exist")
                };

                app.world_mut().send_event(FireSlotIntent(target_slot));
                app.update();
                let outcomes = drain_domain_outcomes(&mut app);
                for ev in outcomes {
                    match ev {
                        GameEvent::SectorCleared { .. } => sector_clears += 1,
                        GameEvent::Victory { .. } => victories += 1,
                        _ => {}
                    }
                }
                // Apply any queued StateTransition from Update.
                app.update();
            }
            RunPhase::SectorClear => {
                app.world_mut().send_event(NextSectorIntent);
                app.update();
                app.update();
            }
            RunPhase::Victory => break,
            other => panic!("unexpected RunPhase during victory run: {other:?}"),
        }
    }

    assert_eq!(
        *app.world().resource::<State<RunPhase>>().get(),
        RunPhase::Victory
    );
    assert_eq!(sector_clears, 2, "classic has 3 sectors -> 2 sector clears");
    assert_eq!(victories, 1, "final sector should emit Victory");

    // Verify atomic persistence write to MemoryPersistence.
    let raw_save = app
        .world()
        .resource::<PersistenceResource>()
        .0
        .read_string(SAVE_STORAGE_KEY)
        .expect("persistence read should succeed")
        .expect("save payload should be persisted");
    let save = deserialize_save_or_default(&raw_save);
    let best = save.best_scores.get("classic").copied().unwrap_or(0);
    assert!(best > 0, "persisted best_score should be > 0");
    let mastery = save
        .mastery
        .get("classic")
        .expect("classic mastery map should be persisted");
    assert!(
        !mastery.is_empty(),
        "persisted mastery map should record solved puzzles"
    );
}

#[test]
fn modal_overlay_blocks_gameplay_input_condition() {
    let mut app = build_headless_app();
    app.world_mut().send_event(StartRunIntent {
        sector_index: Some(1),
    });
    app.update();
    app.update();

    assert_eq!(
        *app.world().resource::<State<RunPhase>>().get(),
        RunPhase::Playing
    );
    assert_eq!(
        *app.world().resource::<State<OverlayState>>().get(),
        OverlayState::None
    );
    assert!(
        app.world_mut()
            .run_system_once(gameplay_input_active)
            .unwrap(),
        "gameplay_input_active should be true when Playing + OverlayState::None"
    );

    // Open ExamLedger modal overlay.
    app.world_mut()
        .send_event(SetOverlayIntent(OverlayState::ExamLedger));
    app.update();
    app.update();
    assert_eq!(
        *app.world().resource::<State<OverlayState>>().get(),
        OverlayState::ExamLedger
    );
    assert!(
        !app.world_mut()
            .run_system_once(gameplay_input_active)
            .unwrap(),
        "gameplay_input_active should be false when ExamLedger is open"
    );

    // Switch to BlueprintZoom modal overlay.
    app.world_mut()
        .send_event(SetOverlayIntent(OverlayState::BlueprintZoom));
    app.update();
    app.update();
    assert_eq!(
        *app.world().resource::<State<OverlayState>>().get(),
        OverlayState::BlueprintZoom
    );
    assert!(
        !app.world_mut()
            .run_system_once(gameplay_input_active)
            .unwrap(),
        "gameplay_input_active should be false when BlueprintZoom is open"
    );

    // Close overlay -> gameplay input active again.
    app.world_mut()
        .send_event(SetOverlayIntent(OverlayState::None));
    app.update();
    app.update();
    assert_eq!(
        *app.world().resource::<State<OverlayState>>().get(),
        OverlayState::None
    );
    assert!(
        app.world_mut()
            .run_system_once(gameplay_input_active)
            .unwrap(),
        "gameplay_input_active should return true after closing overlay"
    );
}

#[test]
fn fixed_update_surge_timer_and_hitstop() {
    let mut app = build_headless_app();

    // Start in Sector 3 (timed surge sector).
    app.world_mut().send_event(StartRunIntent {
        sector_index: Some(3),
    });
    app.update();
    app.update();

    let initial_remaining = app
        .world()
        .resource::<ActiveSession>()
        .state
        .time_remaining_sec
        .expect("sector 3 should have an active surge timer");
    assert!(initial_remaining > 0.0);

    // Engage hitstop freeze for 0.5 seconds.
    app.world_mut().resource_mut::<HitstopTimer>().0 = 0.5;

    // Advance FixedUpdate by 0.2s — hitstop should pause the surge timer.
    app.world_mut()
        .resource_mut::<Time<Fixed>>()
        .advance_by(Duration::from_millis(200));
    app.world_mut().run_schedule(FixedUpdate);

    let during_hitstop = app
        .world()
        .resource::<ActiveSession>()
        .state
        .time_remaining_sec
        .unwrap();
    assert!(
        (during_hitstop - initial_remaining).abs() < 1e-6,
        "hitstop should freeze surge timer (before={initial_remaining}, after={during_hitstop})"
    );
    assert!(app.world().resource::<HitstopTimer>().0 > 0.0);

    // Advance FixedUpdate until hitstop expires and surge timer ticks down to timeout.
    let mut saw_surge_tick = false;
    let mut saw_timeout = false;

    for _ in 0..200 {
        app.world_mut()
            .resource_mut::<Time<Fixed>>()
            .advance_by(Duration::from_millis(500));
        app.world_mut().run_schedule(FixedUpdate);

        for ev in drain_domain_outcomes(&mut app) {
            match ev {
                GameEvent::SurgeTick { .. } => saw_surge_tick = true,
                GameEvent::Timeout { .. } => saw_timeout = true,
                _ => {}
            }
        }
        if saw_timeout {
            break;
        }
    }

    assert!(
        saw_surge_tick,
        "surge timer countdown should emit SurgeTick events"
    );
    assert!(
        saw_timeout,
        "surge timer reaching zero should emit Timeout event"
    );
}

#[test]
fn deterministic_command_log_replay() {
    let mut app1 = build_headless_app();
    app1.world_mut().send_event(StartRunIntent {
        sector_index: Some(1),
    });
    app1.update();
    app1.update();

    // Reveal a hint step, fire at one wrong slot, then solve two puzzles.
    app1.world_mut().send_event(ToggleHintIntent);
    app1.world_mut().send_event(RevealNextHintStepIntent);
    app1.update();

    let wrong_slot = {
        let session = app1.world().resource::<ActiveSession>();
        let puzzle = session.state.current_puzzle.as_ref().unwrap();
        puzzle
            .options
            .iter()
            .enumerate()
            .find(|(_, opt)| !opt.is_correct)
            .map(|(idx, _)| idx)
            .unwrap()
    };
    app1.world_mut().send_event(FireSlotIntent(wrong_slot));
    app1.update();
    app1.update();

    // Solve 2 puzzles cleanly.
    let mut solved = 0usize;
    while solved < 2 {
        let target_slot = {
            let session = app1.world().resource::<ActiveSession>();
            let puzzle = session.state.current_puzzle.as_ref().unwrap();
            puzzle
                .options
                .iter()
                .enumerate()
                .find(|(idx, opt)| {
                    opt.is_correct && session.state.node_statuses[*idx] == NodeStatus::Idle
                })
                .map(|(idx, _)| idx)
                .unwrap()
        };
        app1.world_mut().send_event(FireSlotIntent(target_slot));
        app1.update();
        for ev in drain_domain_outcomes(&mut app1) {
            if matches!(
                ev,
                GameEvent::PuzzleSolved { .. } | GameEvent::SectorCleared { .. }
            ) {
                solved += 1;
            }
        }
        app1.update();
    }

    let s1 = app1.world().resource::<ActiveSession>().clone();
    assert!(!s1.command_log.is_empty());

    // Replay the exact command_log on a fresh headless App.
    let mut app2 = build_headless_app();
    for entry in &s1.command_log {
        match entry {
            CommandEntry::StartRun { sector_index, .. } => {
                app2.world_mut().send_event(StartRunIntent {
                    sector_index: Some(*sector_index),
                });
            }
            CommandEntry::FireAtSlot { slot_index } => {
                app2.world_mut().send_event(FireSlotIntent(*slot_index));
            }
            CommandEntry::ProceedToNextSector => {
                app2.world_mut().send_event(NextSectorIntent);
            }
            CommandEntry::ToggleHint => {
                app2.world_mut().send_event(ToggleHintIntent);
            }
            CommandEntry::RevealNextHintStep => {
                app2.world_mut().send_event(RevealNextHintStepIntent);
            }
            CommandEntry::SetPaused { .. } => {
                app2.world_mut().send_event(TogglePauseIntent);
            }
            CommandEntry::JumpToPuzzle {
                sector_index,
                puzzle_index,
            } => {
                app2.world_mut().send_event(JumpToPuzzleIntent {
                    sector_index: *sector_index,
                    puzzle_index: *puzzle_index,
                });
            }
            CommandEntry::Tick { dt_sec } => {
                app2.world_mut()
                    .resource_mut::<Time<Fixed>>()
                    .advance_by(Duration::from_secs_f64(*dt_sec));
                app2.world_mut().run_schedule(FixedUpdate);
                continue;
            }
        }
        app2.update();
        app2.update();
    }

    let s2 = app2.world().resource::<ActiveSession>();
    assert_eq!(s1.state.score, s2.state.score, "replayed score must match");
    assert_eq!(
        s1.state.integrity, s2.state.integrity,
        "replayed integrity must match"
    );
    assert_eq!(s1.state.combo, s2.state.combo, "replayed combo must match");
    assert_eq!(s1.mastery, s2.mastery, "replayed mastery must match");
    assert_eq!(s1.state.phase, s2.state.phase, "replayed phase must match");
}
