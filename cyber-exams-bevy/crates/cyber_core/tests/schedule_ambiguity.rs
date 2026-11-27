#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::collections::BTreeMap;

use bevy::ecs::schedule::{LogLevel, ScheduleBuildSettings};
use bevy::prelude::*;
use bevy::state::app::StatesPlugin;
use cyber_core::{ActiveSession, AppState, CatalogResource, CyberCorePlugin, PersistenceResource};
use cyber_domain::{CampaignCatalog, GameState};
use cyber_platform::MemoryPersistence;

#[test]
fn core_schedules_have_zero_system_ambiguities() {
    let mut app = App::new();
    app.add_plugins((MinimalPlugins, StatesPlugin, CyberCorePlugin));

    app.edit_schedule(Update, |schedule| {
        schedule.set_build_settings(ScheduleBuildSettings {
            ambiguity_detection: LogLevel::Error,
            ..default()
        });
    });

    app.edit_schedule(FixedUpdate, |schedule| {
        schedule.set_build_settings(ScheduleBuildSettings {
            ambiguity_detection: LogLevel::Error,
            ..default()
        });
    });

    app.insert_resource(CatalogResource(CampaignCatalog::new()))
        .insert_resource(ActiveSession {
            state: GameState::default(),
            selected_sector: 1,
            muted: false,
            mastery: BTreeMap::new(),
            command_log: Vec::new(),
            fixed_tick: 0,
        })
        .insert_resource(PersistenceResource(Box::new(MemoryPersistence::new())));

    // Run both Update and FixedUpdate schedules with strict ambiguity_detection = Error.
    app.update();
    app.world_mut()
        .resource_mut::<NextState<AppState>>()
        .set(AppState::InRun);
    app.update();
    app.world_mut().run_schedule(FixedUpdate);
}
