//! Headless Bevy ECS core plugin for Cyber Exams.
//!
//! Bridges pure `cyber_domain` rules and `cyber_platform` ports into Bevy
//! `States`, `SubStates`, `SystemSet`s, `Resource`s, `Component`s, and `Event`s
//! without depending on rendering or windowing crates, enabling fast headless
//! integration tests via `MinimalPlugins` + `StatesPlugin`.

pub mod components;
pub mod events;
pub mod plugin;
pub mod resources;
pub mod sets;
pub mod states;

pub use components::{
    BossCoreHealth, CameraTrauma, EnergyNode, FloatBob, GateSurgeFlash, GyroRing, HarmonicGate,
    HitFlash, HoveredNode, NodeAnswer, NodeVisualStatus, OrbitalCamera, RecoilSpring, SlotIndex,
};
pub use events::{
    CampaignChangedEvent, DomainOutcomeEvent, FireSlotIntent, JumpToPuzzleIntent,
    MasteryUpdatedEvent, NextSectorIntent, RestartRunIntent, ReturnTitleIntent,
    RevealNextHintStepIntent, SelectCampaignIntent, SetOverlayIntent, StartRunIntent,
    ToggleHintIntent, ToggleMuteIntent, TogglePauseIntent, ToggleTimerIntent,
};
pub use plugin::{
    apply_domain_commands, fixed_hitstop_tick, fixed_surge_timer_tick, persist_mastery_and_scores,
    CyberCorePlugin,
};
pub use resources::{
    ActiveSession, CatalogResource, HitstopTimer, LaunchConfigResource, PersistenceResource,
    SAVE_STORAGE_KEY,
};
pub use sets::{configure_core_sets, FixedSimSet, UpdateSet};
pub use states::{gameplay_input_active, sync_states_from_phase, AppState, OverlayState, RunPhase};

#[cfg(test)]
mod tests {
    use super::*;
    use bevy::prelude::*;
    use bevy::state::app::StatesPlugin;

    #[test]
    fn headless_core_plugin_initializes_loading_state_and_substates() {
        let mut app = App::new();
        app.add_plugins((MinimalPlugins, StatesPlugin, CyberCorePlugin));
        app.update();

        let state = app.world().resource::<State<AppState>>();
        assert_eq!(*state.get(), AppState::Loading);
        assert!(app.world().get_resource::<State<RunPhase>>().is_none());
        assert!(app.world().get_resource::<State<OverlayState>>().is_none());

        // Transition into InRun and verify default substates activate.
        app.world_mut()
            .resource_mut::<NextState<AppState>>()
            .set(AppState::InRun);
        app.update();

        assert_eq!(
            *app.world().resource::<State<AppState>>().get(),
            AppState::InRun
        );
        assert_eq!(
            *app.world().resource::<State<RunPhase>>().get(),
            RunPhase::Playing
        );
        assert_eq!(
            *app.world().resource::<State<OverlayState>>().get(),
            OverlayState::None
        );
    }
}
