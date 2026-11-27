//! Sovereign Navy & Brushed Gold design system tokens and typography helpers.

use bevy::prelude::*;

// ---------------------------------------------------------------------------
// Sovereign Navy Surfaces
// ---------------------------------------------------------------------------

/// Deepest arena backdrop (`#030C15`).
pub const NAVY_ABYSS: Color = Color::srgb(3.0 / 255.0, 12.0 / 255.0, 21.0 / 255.0);

/// Primary elevated panel surface (`#07182A`).
pub const NAVY_SURFACE: Color = Color::srgb(7.0 / 255.0, 24.0 / 255.0, 42.0 / 255.0);

/// Translucent HUD card backdrop (`#07182A` at 88% alpha).
pub const NAVY_SURFACE_ALPHA: Color = Color::srgba(7.0 / 255.0, 24.0 / 255.0, 42.0 / 255.0, 0.88);

/// Secondary card / inset surface (`#091E35`).
pub const NAVY_ELEVATED: Color = Color::srgb(9.0 / 255.0, 30.0 / 255.0, 53.0 / 255.0);

/// Translucent modal scrim (`#030C15` at 82% alpha).
pub const NAVY_SCRIM: Color = Color::srgba(3.0 / 255.0, 12.0 / 255.0, 21.0 / 255.0, 0.82);

/// Structural border & divider navy (`#132B4B`).
pub const NAVY_BORDER: Color = Color::srgb(19.0 / 255.0, 43.0 / 255.0, 75.0 / 255.0);

// ---------------------------------------------------------------------------
// Sovereign Accents & Semantic Status
// ---------------------------------------------------------------------------

/// Brushed Gold primary accent (`#B09555`).
pub const GOLD_BRUSHED: Color = Color::srgb(176.0 / 255.0, 149.0 / 255.0, 85.0 / 255.0);

/// Highlighted Brushed Gold (`#D1B675`).
pub const GOLD_BRIGHT: Color = Color::srgb(209.0 / 255.0, 182.0 / 255.0, 117.0 / 255.0);

/// Sovereign Turquoise interactive highlight (`#3DC5BD`).
pub const TURQUOISE: Color = Color::srgb(61.0 / 255.0, 197.0 / 255.0, 189.0 / 255.0);

/// Subtle turquoise tint for hovered cards.
pub const TURQUOISE_SUBTLE: Color = Color::srgba(61.0 / 255.0, 197.0 / 255.0, 189.0 / 255.0, 0.16);

/// Primary warm ivory typography (`#F2EEE6`).
pub const IVORY: Color = Color::srgb(242.0 / 255.0, 238.0 / 255.0, 230.0 / 255.0);

/// Muted secondary ivory typography.
pub const IVORY_MUTED: Color = Color::srgba(242.0 / 255.0, 238.0 / 255.0, 230.0 / 255.0, 0.70);

/// Success / locked-root emerald (`#34C759`).
pub const SUCCESS: Color = Color::srgb(52.0 / 255.0, 199.0 / 255.0, 89.0 / 255.0);

/// Subtle success tint for mastered badges.
pub const SUCCESS_SUBTLE: Color = Color::srgba(52.0 / 255.0, 199.0 / 255.0, 89.0 / 255.0, 0.18);

/// Error / wrong-hit terracotta (`#D95338`).
pub const TERRACOTTA: Color = Color::srgb(217.0 / 255.0, 83.0 / 255.0, 56.0 / 255.0);

/// Subtle terracotta tint for error banners.
pub const TERRACOTTA_SUBTLE: Color = Color::srgba(217.0 / 255.0, 83.0 / 255.0, 56.0 / 255.0, 0.20);

// ---------------------------------------------------------------------------
// Typography & Layout Helpers
// ---------------------------------------------------------------------------

/// Creates a standard body [`TextFont`] at the given logical pixel size.
#[must_use]
pub fn font_body(size: f32) -> TextFont {
    TextFont {
        font_size: size,
        ..default()
    }
}

/// Creates a display / heading [`TextFont`] at the given logical pixel size.
#[must_use]
pub fn font_heading(size: f32) -> TextFont {
    TextFont {
        font_size: size,
        ..default()
    }
}

/// Creates a compact badge / label [`TextFont`].
#[must_use]
pub fn font_badge() -> TextFont {
    font_body(12.0)
}

/// Creates a primary [`TextColor`] in Sovereign Ivory.
#[must_use]
pub fn color_ivory() -> TextColor {
    TextColor(IVORY)
}

/// Creates a muted [`TextColor`] in 70% Sovereign Ivory.
#[must_use]
pub fn color_muted() -> TextColor {
    TextColor(IVORY_MUTED)
}

/// Creates a brushed-gold [`TextColor`].
#[must_use]
pub fn color_gold() -> TextColor {
    TextColor(GOLD_BRIGHT)
}

/// Parses a `#RRGGBB` hex string into a Bevy [`Color`], falling back to
/// [`TURQUOISE`] if malformed.
#[must_use]
pub fn parse_hex_color(hex: &str) -> Color {
    let trimmed = hex.trim().trim_start_matches('#');
    if trimmed.len() != 6 {
        return TURQUOISE;
    }
    let r = u8::from_str_radix(&trimmed[0..2], 16);
    let g = u8::from_str_radix(&trimmed[2..4], 16);
    let b = u8::from_str_radix(&trimmed[4..6], 16);
    match (r, g, b) {
        (Ok(r), Ok(g), Ok(b)) => Color::srgb(
            f32::from(r) / 255.0,
            f32::from(g) / 255.0,
            f32::from(b) / 255.0,
        ),
        _ => TURQUOISE,
    }
}
