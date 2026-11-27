# ADR-001: Hexagonal 6-Crate Workspace Boundary

- **Status:** Accepted
- **Date:** 2026-11-26
- **Scope:** Workspace architecture (`cyber-exams-bevy`)

## Context

The TypeScript/Three.js version of Cyber Exams separates pure game rules (`gameState.ts`, `mathEngine.ts`, `campaignRegistry.ts`) from rendering (`ArenaScene.ts`), browser platform integration (`storage.ts`, `audioEngine.ts`, `telemetry.ts`), and React UI (`components/`). In the Rust + Bevy ECS rebuild, we want the compiler itself—not just convention—to enforce strict architectural boundaries, enable instant headless unit/property testing without GPU or windowing initialization, and support both Native desktop and WebAssembly targets from one codebase.

## Decision

We organize `cyber-exams-bevy` as a Cargo workspace with **6 crates arranged in a strict one-way dependency DAG**:

```text
                    +------------------+
                    |   cyber_domain   |  (Zero Bevy, zero OS/web deps)
                    +------------------+
                       ^      ^       ^
                       |      |       |
            +----------+      |       +---------------+
            |                 |                       |
   +----------------+         |                       |
   | cyber_platform |         |                       |
   +----------------+         |                       |
            ^                 |                       |
            |                 |                       |
            +--------+  +-----+                       |
                     |  |                             |
                  +------------+                      |
                  | cyber_core |  (Headless Bevy ECS) |
                  +------------+                      |
                     ^      ^                         |
                     |      |                         |
         +-----------+      +-----------+             |
         |                              |             |
   +-------------+               +------------+       |
   | cyber_arena |               |  cyber_ui  |-------+
   +-------------+               +------------+
         ^                              ^
         |                              |
         +--------------+---------------+
                        |
                  +-----------+
                  | cyber_app |  (Composition root binary: `cyber-exams`)
                  +-----------+
```

### Crate Responsibilities & Allowed Dependencies

1. **`cyber_domain`**
   - Pure domain types, campaign pack models, math/puzzle engine, deterministic PRNG option shuffling, scoring/combo/integrity rules, mastery recording, and state transitions.
   - **Dependencies:** `serde`, `serde_json`, `thiserror`, `tracing` (`proptest` in dev-dependencies).
   - **Hard invariant:** Zero `bevy` dependencies and zero OS/web APIs.

2. **`cyber_platform`**
   - Platform ports (`StoragePort`, launch config parsing, audio synthesis bridge, telemetry sinks) and target-specific adapters.
   - **Dependencies:** `cyber_domain`, `serde`, `serde_json`, `thiserror`, `tracing`, plus `directories` + `clap` on non-WASM and `web-sys` + `wasm-bindgen` on `wasm32`.

3. **`cyber_core`**
   - Headless Bevy ECS plugin (`CyberCorePlugin`), `AppState`, gameplay resources, ECS events, command/tick systems, and persistence synchronization.
   - **Dependencies:** `cyber_domain`, `cyber_platform`, `tracing`, `bevy` (`bevy_state`, `bevy_asset` only).
   - **Hard invariant:** Must boot and test cleanly under `MinimalPlugins` + `StatesPlugin` with no windowing or GPU context.

4. **`cyber_arena`**
   - 3D arena environment, PBR target nodes, lighting/post-processing, 3D picking, gizmos, camera rig, and spatial VFX/audio reactions.
   - **Dependencies:** `cyber_domain`, `cyber_core`, `tracing`, `bevy` (3D rendering, PBR, gizmos, picking, audio).
   - **Hard invariant:** Never mutates domain rules directly; emits shot/selection intents to `cyber_core` and observes `cyber_core` events/state.

5. **`cyber_ui`**
   - Pure Bevy UI HUD, campaign selection, sector banners, hint drawer, victory/gameover overlays, and `resvg` + `tiny-skia` exam diagram rasterization.
   - **Dependencies:** `cyber_domain`, `cyber_core`, `tracing`, `resvg`, `tiny-skia`, `serde`, `serde_json`, `bevy` (UI, text, render, asset).
   - **Hard invariant:** Never imports `cyber_arena` directly; coordinates exclusively via `cyber_core` state and events.

6. **`cyber_app`**
   - Thin binary composition root (`cyber-exams`) wiring `DefaultPlugins` (with platform features such as `multi_threaded` on native and `webgl2` on WASM), `CyberCorePlugin`, `CyberArenaPlugin`, and `CyberUiPlugin`.

### Workspace Safety & Quality Gates

All crates inherit `[workspace.lints.clippy]` denying `unwrap_used`, `expect_used`, `panic`, `todo`, and `dbg_macro`, and warning on `clippy::all`.

## Consequences

- **Positive:** Cargo enforces the hexagonal boundary at compile time; `cyber_domain` and `cyber_core` test suites run in milliseconds in CI without display servers; `cyber_arena` and `cyber_ui` can evolve in parallel without merge conflicts.
- **Trade-off:** Cross-cutting data must be modeled explicitly as `cyber_core` resources or events rather than ad-hoc direct calls between UI and 3D scene modules.
