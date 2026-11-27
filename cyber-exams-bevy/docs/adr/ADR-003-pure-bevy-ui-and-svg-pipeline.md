# ADR-003: Pure Bevy UI and SVG Diagram Rasterization Pipeline

- **Status:** Accepted
- **Date:** 2026-11-26
- **Scope:** `cyber_ui`

## Context

The legacy TypeScript app renders its HUD, campaign selector, hint drawers, end screens, and 19 vector mathematics exam diagrams (`p1-q4-hyperbola`, `p2-q8-circle-thm`, etc.) using React + Tailwind + inline `<svg>` in the browser DOM.

In the Rust + Bevy rebuild, the application must run identically on both **Native desktop** (Windows, Linux, macOS—where no HTML DOM exists) and **WebAssembly** (browser canvas). Relying on HTML overlays for WASM would split the UI codebase in two and break parity with native builds.

## Decision

### 1. 100% Pure Bevy UI (`bevy_ui` + `bevy_text`)

All HUD panels, typography, buttons, progress bars, campaign cards, modal overlays, and interactive hint drawers are built natively with Bevy 0.15's ECS UI (`Node`, `BackgroundColor`, `BorderColor`, `Text`, `TextFont`, `Button`, `Interaction`, `ImageNode`).

- Design tokens (neon cyan/magenta/amber sector accents, dark cyber surfaces, monospace equation typography, spacing scale) are centralized in a `cyber_ui::theme` module.
- Responsive layouts use Flexbox/Grid percentages and `Val::Px`/`Val::Percent` rules so the interface adapts cleanly across desktop windows and embedded browser canvases.
- All interactive UI controls dispatch `cyber_core` intent events rather than mutating game state directly.

### 2. SVG Exam Diagram Pipeline (`resvg` + `tiny-skia`)

Because Bevy has no built-in runtime SVG vector renderer, all exam diagrams (all 19 NSC Paper 1 & Paper 2 geometric, statistical, trigonometric, and calculus diagrams, plus future schema-v1 diagrams) are authored as clean standalone SVG assets and rasterized on demand in pure Rust:

1. Parse SVG markup via `resvg::usvg::Tree::from_str` (with system/bundled font DB configured so mathematical labels like `f(x)`, `θ`, `A(2; 3)` render deterministically on Native and WASM).
2. Allocate a `tiny_skia::Pixmap` scaled to target HiDPI dimensions (e.g., 2x logical display resolution for crisp lines and text).
3. Render the SVG tree into the pixmap using `resvg::render`.
4. Convert premultiplied RGBA pixels into a `bevy::image::Image` (`TextureFormat::Rgba8UnormSrgb`, `RenderAssetUsages::RENDER_WORLD`).
5. Cache the resulting `Handle<Image>` in a `DiagramTextureCache` resource keyed by `(ExamDiagramId, pixel_width)` so each diagram is rasterized at most once per resolution bucket.
6. Display the cached handle inside a Bevy UI `ImageNode` within the equation/diagram panel.

## Consequences

- **Positive:** Single UI codebase with pixel-consistent rendering across Windows, Linux, macOS, and WebAssembly; zero DOM coupling or JS interop overhead for HUD updates.
- **Positive:** `resvg` + `tiny-skia` is pure Rust, compiles cleanly to both native and `wasm32-unknown-unknown`, and produces crisp anti-aliased mathematical diagrams without shipping large pre-baked PNG sprite sheets.
- **Trade-off:** Bundling a compact mathematical/sans font for `usvg` fontdb is required so SVG `<text>` elements render identically on headless/WASM targets where system fonts are unavailable.
