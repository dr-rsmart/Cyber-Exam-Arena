//! Responsive viewport breakpoint & touch-ergonomics resource for Mobile,
//! Tablet, and Web Desktop viewports.

use bevy::prelude::*;
use bevy::window::PrimaryWindow;

/// Responsive layout breakpoint derived from the primary window width.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum LayoutBreakpoint {
    /// Phones and compact portrait screens (`< 640px`).
    Mobile,
    /// Tablets and small laptops (`640px..1024px`).
    Tablet,
    /// Desktop and widescreen web (`>= 1024px`).
    #[default]
    Desktop,
}

/// Reactive viewport metrics updated whenever the primary window resizes.
#[derive(Resource, Debug, Clone, Copy, PartialEq)]
pub struct ViewportProfile {
    /// Current responsive breakpoint.
    pub breakpoint: LayoutBreakpoint,
    /// Logical viewport width in pixels.
    pub width: f32,
    /// Logical viewport height in pixels.
    pub height: f32,
    /// True when viewport height exceeds width.
    pub is_portrait: bool,
}

impl Default for ViewportProfile {
    fn default() -> Self {
        Self {
            breakpoint: LayoutBreakpoint::Desktop,
            width: 1280.0,
            height: 720.0,
            is_portrait: false,
        }
    }
}

impl ViewportProfile {
    /// Classifies a logical viewport size into [`LayoutBreakpoint`].
    #[must_use]
    pub fn from_size(width: f32, height: f32) -> Self {
        let breakpoint = if width < 640.0 {
            LayoutBreakpoint::Mobile
        } else if width < 1024.0 {
            LayoutBreakpoint::Tablet
        } else {
            LayoutBreakpoint::Desktop
        };
        Self {
            breakpoint,
            width,
            height,
            is_portrait: height > width,
        }
    }

    /// Outer HUD/screen padding appropriate for the current device class.
    #[must_use]
    pub fn outer_padding(&self) -> f32 {
        match self.breakpoint {
            LayoutBreakpoint::Mobile => 8.0,
            LayoutBreakpoint::Tablet => 14.0,
            LayoutBreakpoint::Desktop => 20.0,
        }
    }

    /// Minimum touch-target height (`>= 48px` on touch-first viewports).
    #[must_use]
    pub fn touch_min_height(&self) -> f32 {
        match self.breakpoint {
            LayoutBreakpoint::Mobile | LayoutBreakpoint::Tablet => 48.0,
            LayoutBreakpoint::Desktop => 40.0,
        }
    }

    /// Whether the viewport is compact enough that side docks should collapse.
    #[must_use]
    pub fn is_compact(&self) -> bool {
        self.breakpoint == LayoutBreakpoint::Mobile
    }
}

/// Synchronizes [`ViewportProfile`] from the primary window when dimensions change.
pub fn sync_viewport_profile(
    windows: Query<&Window, With<PrimaryWindow>>,
    mut profile: ResMut<ViewportProfile>,
) {
    let Ok(window) = windows.get_single() else {
        return;
    };
    let next = ViewportProfile::from_size(window.width(), window.height());
    if *profile != next {
        *profile = next;
    }
}
