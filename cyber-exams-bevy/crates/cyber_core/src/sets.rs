//! Explicit deterministic [`SystemSet`] pipelines for `Update` and `FixedUpdate`.

use bevy::prelude::*;

/// Ordered system sets executed each frame in [`Update`].
#[derive(SystemSet, Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum UpdateSet {
    /// Gather raw keyboard, pointer, and UI interactions.
    InputGather,
    /// Arbitrate competing inputs and emit canonical intent events.
    InputArbitration,
    /// Apply pure `cyber_domain` transitions and update [`crate::ActiveSession`].
    DomainCommandApply,
    /// Fan out domain outcomes to persistence, audio, and telemetry.
    EventFanout,
    /// Synchronize 3D arena entities and HUD presentation from core state.
    PresentationSync,
}

/// Ordered system sets executed on the fixed simulation timestep in [`FixedUpdate`].
#[derive(SystemSet, Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum FixedSimSet {
    /// Decrement hitstop freeze timer before simulation ticks.
    HitstopTick,
    /// Advance sector surge countdown timer when playing and not in hitstop.
    SurgeTimerTick,
    /// Step deterministic physics, recoil springs, and particle motion.
    PhysicsAndParticles,
    /// Apply damped orbital camera smoothing and trauma decay.
    CameraDamping,
}

/// Configures the explicit `Update` and `FixedUpdate` system-set chains on `app`.
pub fn configure_core_sets(app: &mut App) {
    app.configure_sets(
        Update,
        (
            UpdateSet::InputGather,
            UpdateSet::InputArbitration,
            UpdateSet::DomainCommandApply,
            UpdateSet::EventFanout,
            UpdateSet::PresentationSync,
        )
            .chain(),
    );
    app.configure_sets(
        FixedUpdate,
        (
            FixedSimSet::HitstopTick,
            FixedSimSet::SurgeTimerTick,
            FixedSimSet::PhysicsAndParticles,
            FixedSimSet::CameraDamping,
        )
            .chain(),
    );
}
