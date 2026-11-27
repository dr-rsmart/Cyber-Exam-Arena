# Cyber Exams — Rust + Bevy Strict ECS Rebuild

Hexagonal Rust + Bevy (`0.15.3`) strict ECS rebuild of **The Quadratic City — Cyber-Math Arena**, targeting **Native Desktop** and **Web (WASM)** from a single codebase.

## Workspace Architecture
- `crates/cyber_domain` — Pure deterministic game rules, scoring, sticky hint tracking, dynamic `Vec<SectorDef>`, seeded LCG shuffle, `thiserror` errors, versioned save recovery (zero Bevy deps).
- `crates/cyber_platform` — Cross-platform ports (`PersistencePort` for atomic desktop files & WASM `localStorage`, CLI + URL query `LaunchConfig`).
- `crates/cyber_core` — Headless Bevy ECS simulation (`AppState`, `SubStates<RunPhase>`, `SubStates<OverlayState>`, `UpdateSet` & `FixedSimSet` causal DAG, Intent/Outcome event bus).
- `crates/cyber_arena` — 3D PBR arena, instanced skyline, Harmonic Gate, 6 `bevy_picking` Energy Nodes, orbital camera + trauma shake, pooled VFX, procedural audio.
- `crates/cyber_ui` — Pure `bevy_ui` Title/HUD/Quick-Fire Deck/Exam Ledger/Memo/Modals, custom `resvg` + `tiny-skia` `.svg` Blueprint `AssetLoader`, world-space projected node plates.
- `crates/cyber_app` — Thin Native Desktop + `wasm32-unknown-unknown` binary wiring all plugins, diagnostics, and feature-gated `dev-tools`.

## Commands
```bash
# Format & strict Clippy lints (unwrap_used/expect_used/panic denied)
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings

# Pure domain + headless ECS + schedule ambiguity + asset contract tests
cargo test --workspace

# Run Native Desktop
cargo run -p cyber_app

# Run Native Desktop with dev-tools diagnostics
cargo run -p cyber_app --features dev-tools

# Verify WebAssembly target & build with Trunk
cargo check --workspace --target wasm32-unknown-unknown
trunk serve
```

## Architecture Decision Records
See `docs/adr/` (`ADR-001` through `ADR-004`) and `docs/campaign-schema-v1.md`.
