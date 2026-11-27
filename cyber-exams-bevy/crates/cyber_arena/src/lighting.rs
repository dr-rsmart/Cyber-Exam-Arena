//! Arena lighting rig and reactive sector palette synchronization.
//!
//! Uses a WebGL2-safe budget of at most 4 accent [`PointLight`]s alongside a
//! Sovereign Turquoise / PPS Navy ambient + directional key/rim rig.

use bevy::prelude::*;
use cyber_core::{ActiveSession, CatalogResource};

/// Maximum number of dynamic accent point lights (WebGL2 budget-safe).
pub const MAX_ACCENT_POINT_LIGHTS: usize = 4;

/// Sovereign Turquoise fallback color (`#00E5CC`).
pub const SOVEREIGN_TURQUOISE: Color = Color::srgb(0.0, 0.898, 0.8);

/// PPS Navy ambient tint (`#0B162C`).
pub const PPS_NAVY: Color = Color::srgb(0.043, 0.086, 0.173);

/// Marker component for the primary directional key light.
#[derive(Component)]
pub struct ArenaKeyLight;

/// High-contrast scene-wide color grading flash (warm golden-orange on correct
/// hits, harsh strobing crimson-red on wrong hits or surge timeouts).
#[derive(Resource, Debug, Clone, Copy)]
pub struct SceneColorFlash {
    /// Remaining normalized flash intensity (`0.0..=1.0`).
    pub intensity: f32,
    /// Target flash tint color.
    pub color: Color,
    /// When `true`, modulates intensity with a high-frequency warning strobe.
    pub strobe: bool,
}

impl Default for SceneColorFlash {
    fn default() -> Self {
        Self {
            intensity: 0.0,
            color: SOVEREIGN_TURQUOISE,
            strobe: false,
        }
    }
}

impl SceneColorFlash {
    /// Triggers a warm golden-orange celebratory scene flash.
    pub fn trigger_gold(&mut self, strength: f32) {
        self.intensity = strength.clamp(0.0, 1.0);
        self.color = Color::srgb(1.0, 0.72, 0.25);
        self.strobe = false;
    }

    /// Triggers a harsh crimson-red strobing error pulse.
    pub fn trigger_crimson_strobe(&mut self, strength: f32) {
        self.intensity = strength.clamp(0.0, 1.0);
        self.color = Color::srgb(1.0, 0.14, 0.12);
        self.strobe = true;
    }
}

/// Marker component for sector-reactive accent point lights.
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq)]
pub struct SectorAccentLight {
    /// When `true`, tracks the sector's `secondary_hex`; otherwise `accent_hex`.
    pub is_secondary: bool,
}

/// Parses a `#RRGGBB` hex string into a Bevy sRGB [`Color`], falling back to
/// [`SOVEREIGN_TURQUOISE`] on malformed input without panicking.
#[must_use]
pub fn parse_hex_color(hex: &str) -> Color {
    let trimmed = hex.trim().trim_start_matches('#');
    if trimmed.len() != 6 {
        return SOVEREIGN_TURQUOISE;
    }
    let Ok(r) = u8::from_str_radix(&trimmed[0..2], 16) else {
        return SOVEREIGN_TURQUOISE;
    };
    let Ok(g) = u8::from_str_radix(&trimmed[2..4], 16) else {
        return SOVEREIGN_TURQUOISE;
    };
    let Ok(b) = u8::from_str_radix(&trimmed[4..6], 16) else {
        return SOVEREIGN_TURQUOISE;
    };
    Color::srgb(
        f32::from(r) / 255.0,
        f32::from(g) / 255.0,
        f32::from(b) / 255.0,
    )
}

/// Spawns the Sovereign Turquoise / PPS Navy arena lighting rig on startup.
pub fn setup_arena_lighting(mut commands: Commands) {
    commands.insert_resource(AmbientLight {
        color: PPS_NAVY,
        brightness: 260.0,
    });

    // Primary key directional light (cool turquoise-white with soft neon-tinted shadows).
    commands.spawn((
        Name::new("ArenaKeyLight"),
        ArenaKeyLight,
        DirectionalLight {
            color: Color::srgb(0.84, 0.97, 0.96),
            illuminance: 14_000.0,
            shadows_enabled: true,
            ..default()
        },
        Transform::from_xyz(12.0, 22.0, 14.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));

    // Rim directional light (electric navy-cyan backlight, shadowless for WebGL2).
    commands.spawn((
        Name::new("ArenaRimLight"),
        DirectionalLight {
            color: Color::srgb(0.22, 0.62, 0.95),
            illuminance: 4_500.0,
            shadows_enabled: false,
            ..default()
        },
        Transform::from_xyz(-14.0, 11.0, -18.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));

    // 4 WebGL2-safe accent point lights reacting to sector palette changes.
    let accent_specs: [(Vec3, f32, bool, &str); MAX_ACCENT_POINT_LIGHTS] = [
        (
            Vec3::new(-7.5, 4.2, -3.5),
            180_000.0,
            false,
            "AccentLightWest",
        ),
        (
            Vec3::new(7.5, 4.2, -3.5),
            180_000.0,
            true,
            "AccentLightEast",
        ),
        (
            Vec3::new(0.0, 5.8, -9.5),
            240_000.0,
            false,
            "AccentLightGate",
        ),
        (
            Vec3::new(0.0, 3.6, 7.5),
            140_000.0,
            true,
            "AccentLightFront",
        ),
    ];

    for (pos, intensity, is_secondary, label) in accent_specs {
        commands.spawn((
            Name::new(label),
            SectorAccentLight { is_secondary },
            PointLight {
                color: if is_secondary {
                    Color::srgb(0.25, 0.55, 1.0)
                } else {
                    SOVEREIGN_TURQUOISE
                },
                intensity,
                range: 28.0,
                shadows_enabled: false,
                ..default()
            },
            Transform::from_translation(pos),
        ));
    }
}

/// Reactively updates [`SectorAccentLight`] colors when the active sector or
/// campaign catalog changes. Zero per-frame work when unchanged.
pub fn sync_sector_lighting(
    session: Option<Res<ActiveSession>>,
    catalog: Option<Res<CatalogResource>>,
    mut lights: Query<(&SectorAccentLight, &mut PointLight)>,
) {
    let (Some(session), Some(catalog)) = (session, catalog) else {
        return;
    };
    if !session.is_changed() && !catalog.is_changed() {
        return;
    }

    let Some(campaign) = catalog.0.get(&session.state.campaign_id) else {
        return;
    };
    let Some(sector) = campaign
        .sectors
        .iter()
        .find(|s| s.index == session.state.sector_index)
    else {
        return;
    };

    let primary = parse_hex_color(&sector.accent_hex);
    let secondary = parse_hex_color(&sector.secondary_hex);

    for (accent, mut point_light) in &mut lights {
        point_light.color = if accent.is_secondary {
            secondary
        } else {
            primary
        };
    }
}

/// Decays [`SceneColorFlash`] and modulates ambient + key lighting for high-contrast
/// golden-orange success flashes and crimson-red error strobes.
pub fn animate_scene_color_flash(
    time: Res<Time>,
    mut flash: ResMut<SceneColorFlash>,
    mut ambient: ResMut<AmbientLight>,
    mut key_lights: Query<&mut DirectionalLight, With<ArenaKeyLight>>,
) {
    let dt = time.delta_secs();
    if flash.intensity <= 0.001 {
        flash.intensity = 0.0;
        ambient.color = PPS_NAVY;
        ambient.brightness = 280.0;
        for mut key in &mut key_lights {
            key.color = Color::srgb(0.84, 0.97, 0.96);
            key.illuminance = 14_000.0;
        }
        return;
    }

    flash.intensity = (flash.intensity - dt * 2.4).max(0.0);
    let strobe_mult = if flash.strobe {
        0.55 + 0.45 * (time.elapsed_secs() * 38.0).sin().abs()
    } else {
        1.0
    };
    let strength = flash.intensity * strobe_mult;

    ambient.color = flash.color;
    ambient.brightness = 280.0 + strength * 620.0;
    for mut key in &mut key_lights {
        key.color = flash.color;
        key.illuminance = 14_000.0 + strength * 12_000.0;
    }
}
