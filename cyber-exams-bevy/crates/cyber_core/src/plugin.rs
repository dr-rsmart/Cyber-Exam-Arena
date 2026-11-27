//! Headless [`CyberCorePlugin`] and core simulation systems.

use bevy::ecs::system::SystemParam;
use bevy::prelude::*;
use cyber_domain::{
    deserialize_save_or_default, fire_at_slot, jump_to_puzzle, proceed_to_next_sector,
    reveal_next_hint_step, serialize_save, set_paused, start_game_run, tick_timer,
    toggle_hint_protocol, CommandEntry, GameEvent, GamePhase, QuestionMastery, StartRunOptions,
};

use crate::events::{
    CampaignChangedEvent, DomainOutcomeEvent, FireSlotIntent, JumpToPuzzleIntent,
    MasteryUpdatedEvent, NextSectorIntent, RestartRunIntent, ReturnTitleIntent,
    RevealNextHintStepIntent, SelectCampaignIntent, SetOverlayIntent, StartRunIntent,
    ToggleHintIntent, ToggleMuteIntent, TogglePauseIntent, ToggleTimerIntent,
};
use crate::resources::{
    ActiveSession, CatalogResource, HitstopTimer, PersistenceResource, SAVE_STORAGE_KEY,
};
use crate::sets::{configure_core_sets, FixedSimSet, UpdateSet};
use crate::states::{sync_states_from_phase, AppState, OverlayState, RunPhase};

/// Grouped inbound intent event readers to keep [`apply_domain_commands`]
/// within Bevy's 16-parameter system limit.
#[derive(SystemParam)]
pub struct IntentReaders<'w, 's> {
    fire_slot: EventReader<'w, 's, FireSlotIntent>,
    start_run: EventReader<'w, 's, StartRunIntent>,
    next_sector: EventReader<'w, 's, NextSectorIntent>,
    restart_run: EventReader<'w, 's, RestartRunIntent>,
    return_title: EventReader<'w, 's, ReturnTitleIntent>,
    select_campaign: EventReader<'w, 's, SelectCampaignIntent>,
    toggle_timer: EventReader<'w, 's, ToggleTimerIntent>,
    toggle_hint: EventReader<'w, 's, ToggleHintIntent>,
    reveal_hint: EventReader<'w, 's, RevealNextHintStepIntent>,
    jump_puzzle: EventReader<'w, 's, JumpToPuzzleIntent>,
    toggle_pause: EventReader<'w, 's, TogglePauseIntent>,
    set_overlay: EventReader<'w, 's, SetOverlayIntent>,
    toggle_mute: EventReader<'w, 's, ToggleMuteIntent>,
}

/// Headless Bevy ECS plugin registering states, system sets, events, and core
/// domain simulation systems with zero GPU or windowing dependencies.
pub struct CyberCorePlugin;

impl Plugin for CyberCorePlugin {
    fn build(&self, app: &mut App) {
        app.init_state::<AppState>()
            .add_sub_state::<RunPhase>()
            .add_sub_state::<OverlayState>()
            .init_resource::<HitstopTimer>()
            // Inbound intent events
            .add_event::<FireSlotIntent>()
            .add_event::<StartRunIntent>()
            .add_event::<NextSectorIntent>()
            .add_event::<RestartRunIntent>()
            .add_event::<ReturnTitleIntent>()
            .add_event::<SelectCampaignIntent>()
            .add_event::<ToggleTimerIntent>()
            .add_event::<ToggleHintIntent>()
            .add_event::<RevealNextHintStepIntent>()
            .add_event::<JumpToPuzzleIntent>()
            .add_event::<TogglePauseIntent>()
            .add_event::<SetOverlayIntent>()
            .add_event::<ToggleMuteIntent>()
            // Outbound outcome events
            .add_event::<DomainOutcomeEvent>()
            .add_event::<CampaignChangedEvent>()
            .add_event::<MasteryUpdatedEvent>();

        configure_core_sets(app);

        app.add_systems(
            Update,
            (
                apply_domain_commands.in_set(UpdateSet::DomainCommandApply),
                persist_mastery_and_scores.in_set(UpdateSet::EventFanout),
            ),
        );

        app.add_systems(
            FixedUpdate,
            (
                fixed_hitstop_tick.in_set(FixedSimSet::HitstopTick),
                fixed_surge_timer_tick
                    .in_set(FixedSimSet::SurgeTimerTick)
                    .run_if(in_state(RunPhase::Playing)),
            ),
        );

        tracing::info!(
            target_platform = cyber_platform::platform_target_name(),
            "CyberCorePlugin initialized"
        );
    }
}

/// Applies all queued inbound intent events to [`ActiveSession`] via pure
/// `cyber_domain` transitions, syncs Bevy states, and emits outcome events.
#[allow(clippy::too_many_arguments)]
pub fn apply_domain_commands(
    mut intents: IntentReaders<'_, '_>,
    session_opt: Option<ResMut<ActiveSession>>,
    catalog_opt: Option<Res<CatalogResource>>,
    mut next_app: ResMut<NextState<AppState>>,
    mut next_run: ResMut<NextState<RunPhase>>,
    mut next_overlay: ResMut<NextState<OverlayState>>,
    mut outcome_writer: EventWriter<DomainOutcomeEvent>,
    mut campaign_writer: EventWriter<CampaignChangedEvent>,
) {
    let (Some(mut session), Some(catalog)) = (session_opt, catalog_opt) else {
        return;
    };

    for _ in intents.toggle_mute.read() {
        session.muted = !session.muted;
    }

    for intent in intents.set_overlay.read() {
        next_overlay.set(intent.0);
    }

    for _ in intents.toggle_timer.read() {
        session.state.timer_enabled = !session.state.timer_enabled;
    }

    for intent in intents.select_campaign.read() {
        if let Some(canonical) = catalog.0.resolve_campaign_id(&intent.0) {
            let canonical_id = canonical.to_owned();
            let first_sector = catalog.0.first_sector_index(&canonical_id).unwrap_or(1);
            session.state.campaign_id.clone_from(&canonical_id);
            session.selected_sector = first_sector;
            campaign_writer.send(CampaignChangedEvent {
                campaign_id: canonical_id,
            });
        } else {
            tracing::warn!(query = %intent.0, "Ignored SelectCampaignIntent for unknown campaign");
        }
    }

    for intent in intents.start_run.read() {
        let sector = intent.sector_index.unwrap_or(session.selected_sector);
        let options = StartRunOptions {
            campaign_id: Some(session.state.campaign_id.clone()),
            target_sector: Some(sector),
            timer_enabled: Some(session.state.timer_enabled),
            best_score: Some(session.state.best_score),
            highest_unlocked_sector: Some(session.state.highest_unlocked_sector),
            seed_offset: 0,
        };
        match start_game_run(&session.state, &catalog.0, options) {
            Ok(next_state) => {
                session.command_log.push(CommandEntry::StartRun {
                    campaign_id: next_state.campaign_id.clone(),
                    sector_index: next_state.sector_index,
                    seed_offset: 0,
                    timer_enabled: next_state.timer_enabled,
                });
                session.selected_sector = next_state.sector_index;
                let phase = next_state.phase;
                session.state = next_state;
                next_overlay.set(OverlayState::None);
                sync_states_from_phase(phase, &mut next_app, &mut next_run, &mut next_overlay);
            }
            Err(err) => {
                tracing::warn!(error = %err, "Failed to start game run");
            }
        }
    }

    for _ in intents.restart_run.read() {
        let options = StartRunOptions {
            campaign_id: Some(session.state.campaign_id.clone()),
            target_sector: Some(session.selected_sector),
            timer_enabled: Some(session.state.timer_enabled),
            best_score: Some(session.state.best_score),
            highest_unlocked_sector: Some(session.state.highest_unlocked_sector),
            seed_offset: 0,
        };
        match start_game_run(&session.state, &catalog.0, options) {
            Ok(next_state) => {
                session.command_log.push(CommandEntry::StartRun {
                    campaign_id: next_state.campaign_id.clone(),
                    sector_index: next_state.sector_index,
                    seed_offset: 0,
                    timer_enabled: next_state.timer_enabled,
                });
                let phase = next_state.phase;
                session.state = next_state;
                next_overlay.set(OverlayState::None);
                sync_states_from_phase(phase, &mut next_app, &mut next_run, &mut next_overlay);
            }
            Err(err) => {
                tracing::warn!(error = %err, "Failed to restart game run");
            }
        }
    }

    for _ in intents.return_title.read() {
        session.state.phase = GamePhase::Title;
        next_overlay.set(OverlayState::None);
        sync_states_from_phase(
            GamePhase::Title,
            &mut next_app,
            &mut next_run,
            &mut next_overlay,
        );
    }

    for _ in intents.next_sector.read() {
        match proceed_to_next_sector(&session.state, &catalog.0) {
            Ok(next_state) => {
                session.command_log.push(CommandEntry::ProceedToNextSector);
                let phase = next_state.phase;
                session.state = next_state;
                sync_states_from_phase(phase, &mut next_app, &mut next_run, &mut next_overlay);
            }
            Err(err) => {
                tracing::warn!(error = %err, "Failed to advance to next sector");
            }
        }
    }

    for _ in intents.toggle_hint.read() {
        session.state = toggle_hint_protocol(&session.state);
        session.command_log.push(CommandEntry::ToggleHint);
    }

    for _ in intents.reveal_hint.read() {
        session.state = reveal_next_hint_step(&session.state);
        session.command_log.push(CommandEntry::RevealNextHintStep);
    }

    for _ in intents.toggle_pause.read() {
        let should_pause = session.state.phase == GamePhase::Playing;
        let next_state = set_paused(&session.state, should_pause);
        if next_state.phase != session.state.phase {
            let phase = next_state.phase;
            session.state = next_state;
            session.command_log.push(CommandEntry::SetPaused {
                paused: should_pause,
            });
            sync_states_from_phase(phase, &mut next_app, &mut next_run, &mut next_overlay);
        }
    }

    for intent in intents.jump_puzzle.read() {
        match jump_to_puzzle(
            &session.state,
            &catalog.0,
            intent.sector_index,
            intent.puzzle_index,
        ) {
            Ok(next_state) => {
                session.command_log.push(CommandEntry::JumpToPuzzle {
                    sector_index: intent.sector_index,
                    puzzle_index: intent.puzzle_index,
                });
                let phase = next_state.phase;
                session.state = next_state;
                next_overlay.set(OverlayState::None);
                sync_states_from_phase(phase, &mut next_app, &mut next_run, &mut next_overlay);
            }
            Err(err) => {
                tracing::warn!(error = %err, "Failed to jump to puzzle");
            }
        }
    }

    for intent in intents.fire_slot.read() {
        let outcome = fire_at_slot(&session.state, &catalog.0, intent.0);
        session.command_log.push(CommandEntry::FireAtSlot {
            slot_index: intent.0,
        });
        let phase = outcome.state.phase;
        session.state = outcome.state;
        sync_states_from_phase(phase, &mut next_app, &mut next_run, &mut next_overlay);
        for event in outcome.events {
            outcome_writer.send(DomainOutcomeEvent(event));
        }
    }
}

/// Decrements [`HitstopTimer`] each fixed simulation tick.
pub fn fixed_hitstop_tick(time: Res<Time<Fixed>>, mut hitstop: ResMut<HitstopTimer>) {
    if hitstop.0 > 0.0 {
        hitstop.0 = (hitstop.0 - time.delta_secs()).max(0.0);
    }
}

/// Advances the deterministic sector surge timer on [`FixedUpdate`] while
/// [`RunPhase::Playing`] is active and hitstop is inactive (`<= 0.0`).
#[allow(clippy::too_many_arguments)]
pub fn fixed_surge_timer_tick(
    time: Res<Time<Fixed>>,
    hitstop: Res<HitstopTimer>,
    session_opt: Option<ResMut<ActiveSession>>,
    catalog_opt: Option<Res<CatalogResource>>,
    mut next_app: ResMut<NextState<AppState>>,
    mut next_run: ResMut<NextState<RunPhase>>,
    mut next_overlay: ResMut<NextState<OverlayState>>,
    mut outcome_writer: EventWriter<DomainOutcomeEvent>,
) {
    if hitstop.0 > 0.0 {
        return;
    }

    let (Some(mut session), Some(catalog)) = (session_opt, catalog_opt) else {
        return;
    };

    let dt_sec = f64::from(time.delta_secs());
    session.fixed_tick = session.fixed_tick.saturating_add(1);
    let outcome = tick_timer(&session.state, &catalog.0, dt_sec);
    session.command_log.push(CommandEntry::Tick { dt_sec });
    let phase = outcome.state.phase;
    session.state = outcome.state;
    sync_states_from_phase(phase, &mut next_app, &mut next_run, &mut next_overlay);
    for event in outcome.events {
        outcome_writer.send(DomainOutcomeEvent(event));
    }
}

/// Persists mastery updates and best scores atomically via [`PersistenceResource`],
/// keyed by `(campaign_id, puzzle_id)`, and emits [`MasteryUpdatedEvent`].
pub fn persist_mastery_and_scores(
    mut outcomes: EventReader<DomainOutcomeEvent>,
    session_opt: Option<ResMut<ActiveSession>>,
    persistence_opt: Option<Res<PersistenceResource>>,
    mut mastery_writer: EventWriter<MasteryUpdatedEvent>,
) {
    let Some(mut session) = session_opt else {
        return;
    };

    let mut dirty = false;
    let campaign_id = session.state.campaign_id.clone();

    for DomainOutcomeEvent(event) in outcomes.read() {
        let mastery_update: Option<(&str, QuestionMastery)> = match event {
            GameEvent::PuzzleSolved {
                puzzle_id, mastery, ..
            }
            | GameEvent::SectorCleared {
                puzzle_id, mastery, ..
            }
            | GameEvent::Victory {
                puzzle_id, mastery, ..
            } => Some((puzzle_id.as_str(), *mastery)),
            GameEvent::WrongHit {
                puzzle_id,
                is_game_over: true,
                ..
            } => Some((puzzle_id.as_str(), QuestionMastery::Missed)),
            _ => None,
        };

        if let Some((puzzle_id, status)) = mastery_update {
            session.mastery.insert(puzzle_id.to_owned(), status);
            mastery_writer.send(MasteryUpdatedEvent {
                campaign_id: campaign_id.clone(),
                puzzle_id: puzzle_id.to_owned(),
                status,
            });
            dirty = true;
        }
    }

    if !dirty {
        return;
    }

    let Some(persistence) = persistence_opt else {
        return;
    };

    let mut save = match persistence.0.read_string(SAVE_STORAGE_KEY) {
        Ok(Some(raw)) => deserialize_save_or_default(&raw),
        Ok(None) => deserialize_save_or_default(""),
        Err(err) => {
            tracing::warn!(error = %err, "Failed to read persisted save data");
            deserialize_save_or_default("")
        }
    };

    let prev_best = save.best_scores.get(&campaign_id).copied().unwrap_or(0);
    if session.state.best_score > prev_best {
        save.best_scores
            .insert(campaign_id.clone(), session.state.best_score);
    }

    let prev_unlocked = save
        .unlocked_sectors
        .get(&campaign_id)
        .copied()
        .unwrap_or(1);
    if session.state.highest_unlocked_sector > prev_unlocked {
        save.unlocked_sectors
            .insert(campaign_id.clone(), session.state.highest_unlocked_sector);
    }

    save.mastery.insert(campaign_id, session.mastery.clone());

    match serialize_save(&save) {
        Ok(json) => {
            if let Err(err) = persistence.0.write_string(SAVE_STORAGE_KEY, &json) {
                tracing::warn!(error = %err, "Failed to persist save data");
            }
        }
        Err(err) => {
            tracing::warn!(error = %err, "Failed to serialize save data");
        }
    }
}
