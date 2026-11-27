# ADR-004: Cross-Platform Native Desktop and WebAssembly Architecture

- **Status:** Accepted
- **Date:** 2026-11-26
- **Scope:** `cyber_platform`, `cyber_app`, build & deployment tooling

## Context

Cyber Exams must run both as:
1. A fast, installable **Native desktop binary** (`cyber-exams`) on Windows, Linux, and macOS with local file persistence, CLI launch flags, multi-threaded ECS execution, and native graphics backends (Vulkan / DX12 / Metal via `wgpu`).
2. A zero-install **WebAssembly browser build** (`wasm32-unknown-unknown`) served cleanly via Trunk with WebGL2 rendering, `localStorage` persistence, URL query parameter launch overrides, and Web Audio synthesis.

## Decision

### 1. Strict Target Isolation in `cyber_platform`

All `#[cfg(target_arch = "wasm32")]` and `#[cfg(not(target_arch = "wasm32"))]` conditional compilation is confined to `cyber_platform` and the `cyber_app` composition root:

| Capability | Native (`not(wasm32)`) | WebAssembly (`wasm32`) |
|---|---|---|
| **Persistence (`StoragePort`)** | JSON file in OS app-data directory via `directories` crate (`ProjectDirs`) | Browser `window.localStorage` via `web-sys` (`Window`, `Storage`) |
| **Launch Overrides (`LaunchConfig`)** | CLI flags parsed via `clap` (`--campaign`, `--sector`, `--no-timer`) | URL query params parsed via `web-sys` (`Location`, `UrlSearchParams`, e.g. `?campaign=nsc-2025-p1`) |
| **Audio Synthesis** | Bevy audio / procedural PCM buffers | Web Audio API (`AudioContext`, `OscillatorNode`, `GainNode`, `BiquadFilterNode`) or unified Bevy audio bridge |
| **Graphics Backend** | Native `wgpu` (DX12 / Vulkan / Metal) + `multi_threaded` | `bevy/webgl2` attached to `#cyber-exams-canvas` (`fit_canvas_to_parent: true`) |
| **Telemetry / Logging** | `tracing` structured stdout/file logs | `tracing` -> browser console via `bevy_log` |

### 2. Build Profiles & Tooling

- **`rust-toolchain.toml`:** Pins `channel = "stable"` with `rustfmt`, `clippy`, and `wasm32-unknown-unknown` target so every developer and CI runner shares an identical toolchain.
- **Fast dev iteration:** `[profile.dev]` sets `opt-level = 1` for workspace crates and `[profile.dev.package."*"]` sets `opt-level = 3` so Bevy 3D rendering runs at full framerate during development. Optional `dynamic_linking` and `dev-tools` features live on `cyber_app` without polluting release builds.
- **Native release:** `[profile.release]` uses `lto = "thin"` and `codegen-units = 1` for optimal runtime performance with reasonable link times.
- **WASM release:** `[profile.wasm-release]` inherits `release` with `opt-level = "z"`, `strip = "symbols"`, and `panic = "abort"`, paired with Trunk (`Trunk.toml` + `index.html` with `data-wasm-opt="z"`) to keep browser download sizes compact.
- **Supply-chain hygiene:** `deny.toml` enforces `cargo-deny` checks across all four primary targets (`x86_64-pc-windows-msvc`, `x86_64-unknown-linux-gnu`, `aarch64-apple-darwin`, `wasm32-unknown-unknown`).

### 3. Linker Portability

`.cargo/config.toml` intentionally defaults to each platform's standard linker (MSVC `link.exe` on Windows, `cc` on Linux/macOS) rather than hardcoding `mold` or external linkers that may not be installed on contributor or CI machines. Optional `rust-lld` / `mold` snippets are documented as comments for local opt-in speedups.

## Consequences

- **Positive:** `cyber_domain`, `cyber_core`, `cyber_arena`, and `cyber_ui` remain 100% free of `web-sys`, `clap`, or filesystem calls.
- **Positive:** Both `cargo test --workspace` (native) and `trunk build` / `cargo check --target wasm32-unknown-unknown` work cleanly from the same workspace.
- **Trade-off:** Browser builds run single-threaded under WebGL2; heavy work (such as SVG diagram rasterization) is cached and kept lazy per active puzzle to prevent frame hitches on WASM.
