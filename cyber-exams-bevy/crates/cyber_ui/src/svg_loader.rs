//! On-demand SVG-to-GPU-texture asset loader (`resvg` + `tiny-skia`) and
//! exam diagram manifest registry.

use std::collections::BTreeMap;

use bevy::asset::{io::Reader, AssetLoader, LoadContext};
use bevy::image::Image;
use bevy::prelude::*;
use bevy::render::render_asset::RenderAssetUsages;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};
use serde::{Deserialize, Serialize};
use thiserror::Error;

/// Default rasterization scale factor for crisp retina-grade exam diagrams.
const DEFAULT_RASTER_SCALE: f32 = 2.0;

/// Maximum rasterized texture dimension (pixels) to protect GPU memory.
const MAX_RASTER_DIMENSION: u32 = 2048;

/// Bundled diagram manifest JSON embedded at compile time for zero-latency
/// availability on both Native Desktop and Web WASM.
const BUNDLED_DIAGRAM_MANIFEST_JSON: &str = include_str!("../../../assets/diagrams/manifest.json");

/// Metadata entry for a single SVG exam blueprint diagram.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DiagramMetadata {
    /// Canonical diagram identifier referenced by `PuzzleDef::diagram_id`.
    pub id: String,
    /// Relative asset path under `assets/` (e.g. `"diagrams/p1-q4-hyperbola.svg"`).
    pub path: String,
    /// Short exam badge label (e.g. `"NSC P1 · Q4"`).
    pub badge: String,
    /// Diagram display title.
    pub title: String,
    /// Descriptive caption / given conditions.
    pub caption: String,
}

/// Registry of all bundled SVG exam diagrams loaded from `assets/diagrams/manifest.json`.
#[derive(Resource, Debug, Clone, Default)]
pub struct DiagramRegistry {
    entries: BTreeMap<String, DiagramMetadata>,
}

impl DiagramRegistry {
    /// Loads the bundled diagram manifest embedded at compile time.
    #[must_use]
    pub fn from_bundled_manifest() -> Self {
        match serde_json::from_str::<BTreeMap<String, DiagramMetadata>>(
            BUNDLED_DIAGRAM_MANIFEST_JSON,
        ) {
            Ok(entries) => Self { entries },
            Err(err) => {
                tracing::error!(error = %err, "Failed to parse bundled diagrams/manifest.json");
                Self::default()
            }
        }
    }

    /// Looks up diagram metadata by its canonical `diagram_id`.
    #[must_use]
    pub fn get(&self, diagram_id: &str) -> Option<&DiagramMetadata> {
        self.entries.get(diagram_id)
    }

    /// Returns the total number of registered diagrams.
    #[must_use]
    pub fn len(&self) -> usize {
        self.entries.len()
    }

    /// Returns `true` if no diagrams are registered.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }
}

/// Error type returned by [`SvgImageAssetLoader`].
#[derive(Debug, Error)]
pub enum SvgLoadError {
    /// I/O error reading the `.svg` asset bytes.
    #[error("failed to read SVG bytes: {0}")]
    Io(#[from] std::io::Error),
    /// `resvg::usvg` failed to parse the SVG document.
    #[error("failed to parse SVG document: {0}")]
    Parse(#[from] resvg::usvg::Error),
    /// Invalid or zero target raster dimensions.
    #[error("failed to allocate tiny-skia pixmap of size {width}x{height}")]
    InvalidPixmap {
        /// Requested width in pixels.
        width: u32,
        /// Requested height in pixels.
        height: u32,
    },
}

/// Settings for [`SvgImageAssetLoader`].
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SvgLoaderSettings {
    /// Logical-to-physical rasterization scale factor.
    pub scale: f32,
}

impl Default for SvgLoaderSettings {
    fn default() -> Self {
        Self {
            scale: DEFAULT_RASTER_SCALE,
        }
    }
}

/// Bevy [`AssetLoader`] that parses `.svg` files via `resvg::usvg` and
/// rasterizes them on demand into GPU-ready [`Image`] assets (`Rgba8UnormSrgb`).
#[derive(Default)]
pub struct SvgImageAssetLoader;

impl AssetLoader for SvgImageAssetLoader {
    type Asset = Image;
    type Settings = SvgLoaderSettings;
    type Error = SvgLoadError;

    async fn load(
        &self,
        reader: &mut dyn Reader,
        settings: &Self::Settings,
        _load_context: &mut LoadContext<'_>,
    ) -> Result<Self::Asset, Self::Error> {
        let mut bytes = Vec::new();
        reader.read_to_end(&mut bytes).await?;
        rasterize_svg_bytes(&bytes, settings.scale)
    }

    fn extensions(&self) -> &[&str] {
        &["svg"]
    }
}

/// Parses and rasterizes raw SVG bytes into a Bevy [`Image`].
pub fn rasterize_svg_bytes(bytes: &[u8], scale: f32) -> Result<Image, SvgLoadError> {
    let options = resvg::usvg::Options::default();
    let tree = resvg::usvg::Tree::from_data(bytes, &options)?;

    let size = tree.size();
    let clamped_scale = if scale.is_finite() && scale > 0.0 {
        scale
    } else {
        DEFAULT_RASTER_SCALE
    };

    let raw_w = (size.width() * clamped_scale).ceil().max(1.0);
    let raw_h = (size.height() * clamped_scale).ceil().max(1.0);
    let max_dim = MAX_RASTER_DIMENSION as f32;
    let fit_factor = if raw_w > max_dim || raw_h > max_dim {
        (max_dim / raw_w).min(max_dim / raw_h)
    } else {
        1.0
    };

    let effective_scale = clamped_scale * fit_factor;
    let width = ((size.width() * effective_scale).ceil() as u32).clamp(1, MAX_RASTER_DIMENSION);
    let height = ((size.height() * effective_scale).ceil() as u32).clamp(1, MAX_RASTER_DIMENSION);

    let mut pixmap = tiny_skia::Pixmap::new(width, height)
        .ok_or(SvgLoadError::InvalidPixmap { width, height })?;

    let transform = tiny_skia::Transform::from_scale(effective_scale, effective_scale);
    resvg::render(&tree, transform, &mut pixmap.as_mut());

    // Convert premultiplied RGBA from tiny-skia to straight RGBA for Bevy sRGB textures.
    let mut rgba = pixmap.take();
    for pixel in rgba.chunks_exact_mut(4) {
        let a = pixel[3];
        if a > 0 && a < 255 {
            let alpha = f32::from(a) / 255.0;
            pixel[0] = ((f32::from(pixel[0]) / alpha).round()).clamp(0.0, 255.0) as u8;
            pixel[1] = ((f32::from(pixel[1]) / alpha).round()).clamp(0.0, 255.0) as u8;
            pixel[2] = ((f32::from(pixel[2]) / alpha).round()).clamp(0.0, 255.0) as u8;
        }
    }

    Ok(Image::new(
        Extent3d {
            width,
            height,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        rgba,
        TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::RENDER_WORLD,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_diagram_manifest_loads_all_entries() {
        let registry = DiagramRegistry::from_bundled_manifest();
        assert!(!registry.is_empty());
        assert!(registry.get("p1-q4-hyperbola").is_some());
    }

    #[test]
    fn rasterizes_minimal_svg_into_rgba_image() {
        let svg = br##"<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32"><rect width="64" height="32" fill="#3DC5BD"/></svg>"##;
        let image = rasterize_svg_bytes(svg, 2.0);
        assert!(image.is_ok());
        if let Ok(img) = image {
            assert_eq!(img.texture_descriptor.size.width, 128);
            assert_eq!(img.texture_descriptor.size.height, 64);
        }
    }
}
