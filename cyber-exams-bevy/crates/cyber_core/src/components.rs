//! Fine-grained ECS components for arena entities and camera rigs.
//!
//! All components here are pure data with zero rendering or DOM coupling so
//! headless simulation tests can inspect and mutate them directly.

use bevy::prelude::*;
use cyber_domain::NodeStatus;

/// Marker component identifying an interactive arena answer node.
#[derive(Component, Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct EnergyNode;

/// Zero-based slot index (`0..6`) binding an arena node to keyboard/UI input.
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct SlotIndex(pub u8);

/// Answer payload displayed on an [`EnergyNode`].
#[derive(Component, Debug, Clone, PartialEq, Eq)]
pub struct NodeAnswer {
    /// Formatted mathematical label rendered on the node.
    pub label: String,
    /// Whether selecting this node satisfies an answer root of the puzzle.
    pub is_answer: bool,
}

/// Visual & logical status mirror of [`cyber_domain::NodeStatus`].
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq)]
pub struct NodeVisualStatus(pub NodeStatus);

/// Sinusoidal vertical hover motion parameters for floating arena nodes.
#[derive(Component, Debug, Clone, Copy, PartialEq)]
pub struct FloatBob {
    /// Resting vertical Y coordinate.
    pub base_y: f32,
    /// Initial phase offset in radians.
    pub phase: f32,
    /// Peak vertical displacement amplitude.
    pub amplitude: f32,
}

/// Spring recoil displacement applied when a node is struck.
#[derive(Component, Debug, Default, Clone, Copy, PartialEq)]
pub struct RecoilSpring(pub f32);

/// Transient emissive hit-flash timer triggered on shot impact.
#[derive(Component, Debug, Clone)]
pub struct HitFlash(pub Timer);

/// Marker component attached to the currently pointer-hovered [`EnergyNode`].
#[derive(Component, Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct HoveredNode;

/// Marker component identifying the central harmonic gate / boss core assembly.
#[derive(Component, Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct HarmonicGate;

/// Gyroscopic ring rotation parameters on the harmonic gate.
#[derive(Component, Debug, Clone, Copy, PartialEq)]
pub struct GyroRing {
    /// Normalized local rotation axis.
    pub axis: Vec3,
    /// Angular speed in radians per second.
    pub speed: f32,
}

/// Discrete boss core health tracker for boss-sector harmonic gates.
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq)]
pub struct BossCoreHealth {
    /// Current remaining health points.
    pub current: u8,
    /// Maximum health points.
    pub max: u8,
}

/// Intensity (`0.0..=1.0`) of the harmonic gate surge warning flash.
#[derive(Component, Debug, Default, Clone, Copy, PartialEq)]
pub struct GateSurgeFlash(pub f32);

/// Damped spherical orbital camera rig state.
#[derive(Component, Debug, Clone, Copy, PartialEq)]
pub struct OrbitalCamera {
    /// Current yaw angle in radians.
    pub yaw: f32,
    /// Current pitch angle in radians.
    pub pitch: f32,
    /// Current radial distance from the focal point.
    pub dist: f32,
    /// Target yaw angle in radians.
    pub target_yaw: f32,
    /// Target pitch angle in radians.
    pub target_pitch: f32,
    /// Target radial distance from the focal point.
    pub target_dist: f32,
}

/// Normalized camera shake trauma (`0.0..=1.0`) decaying over fixed ticks.
#[derive(Component, Debug, Default, Clone, Copy, PartialEq)]
pub struct CameraTrauma(pub f32);
