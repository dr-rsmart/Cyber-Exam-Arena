# ADR-002: ECS Components, Resources, Events, and States

- **Status:** Accepted
- **Date:** 2026-11-26
- **Scope:** `cyber_core`, `cyber_arena`, `cyber_ui`

## Context

Cyber Exams has a well-defined turn-and-timer gameplay loop:
- 6 lifecycle phases (`Title`, `Playing`, `Paused`, `SectorClear`, `Victory`, `GameOver`).
- Campaigns composed of ordered sectors (1..4, where sector 4 is a boss encounter with 0..100 HP).
- Active puzzles with 1 or 2 required answer values (e.g., single-root linear/exponential or dual-root quadratic equations) mapped onto 6 interactive target nodes (keyboard slots `1..6` or 3D pointer picking).
- Combo multipliers, integrity (lives), optional per-puzzle countdown timers with surge warning ticks, multi-step progressive hints, and per-question mastery tracking (`mastered`, `assisted`, `missed`).

In Bevy 0.15, we must design an idiomatic ECS model that avoids scattered mutable state while keeping `cyber_domain` as the single source of truth for game rules.

## Decision

### 1. Application State (`AppState`)

`cyber_core::AppState` derives `bevy::state::state::States` and mirrors `cyber_domain::GamePhase` 1-to-1:

- `AppState::Title` (default)
- `AppState::Playing`
- `AppState::Paused`
- `AppState::SectorClear`
- `AppState::Victory`
- `AppState::GameOver`

Systems in `cyber_arena` and `cyber_ui` gate their execution via `in_state(AppState::...)` and handle screen/entity lifecycle cleanly with `OnEnter(...)` and `OnExit(...)` schedules (or `StateScoped` entities).

### 2. Core Resources (`cyber_core`)

- `CampaignRegistryRes`: Loaded and validated campaign packs (`classic`, `nsc-2025-p1`, `nsc-2025-p2`, plus any JSON packs conforming to `campaign-schema-v1`).
- `GameSessionRes`: Wraps the pure `cyber_domain::GameState` aggregate (active campaign, sector, puzzle, node statuses, locked roots, score, combo, integrity, boss HP, timer, hints, run snapshot).
- `PlatformServicesRes`: Holds boxed `StoragePort` / audio / telemetry trait objects injected by `cyber_app` (or in-memory test doubles in headless tests).

### 3. Bidirectional Event Bus (`cyber_core`)

To preserve decoupling between input/UI/3D and domain simulation:

- **Command / Intent Events (Adapters → Core):**
  - `StartCampaignEvent { campaign_id, sector_id, timer_enabled }`
  - `FireSlotEvent { slot_index: usize }` (emitted identically by keyboard `1..6`, 3D node click/picking in `cyber_arena`, or UI button click in `cyber_ui`)
  - `TogglePauseEvent`
  - `AdvanceSectorEvent`
  - `RequestHintEvent`
  - `ReturnToTitleEvent`
- **Domain Outcome Events (Core → Arena, UI, Audio, Telemetry):**
  - `DomainEvent` mirroring `cyber_domain::GameEvent`:
    - `ShotFired`, `RootLocked`, `PuzzleSolved`, `SectorCleared`, `Victory`, `WrongHit`, `Timeout`, `SurgeTick`.

### 4. Scene & UI Entity Components

- **`cyber_arena` components:** `TargetNode { slot_index: usize }`, `ArenaCameraRig`, `BossCoreEntity`, `ProjectileBeam`, `ImpactBurst`, `SectorLightingTag`.
- **`cyber_ui` components:** `HudRoot`, `EquationDisplayText`, `ScoreText`, `ComboText`, `IntegrityBar`, `TimerText`, `BossHpBar`, `HintDrawer`, `DiagramViewport`, `SlotButton { slot_index: usize }`.

### 5. Deterministic Schedule Ordering

`cyber_core` defines explicit system sets in `Update`:
1. `CyberSet::Input` — captures keyboard/pointer/UI intents into command events.
2. `CyberSet::Simulation` — applies pure `cyber_domain` transitions, updates `GameSessionRes`, syncs `NextState<AppState>`, and emits `DomainEvent`s.
3. `CyberSet::Presentation` — `cyber_arena` and `cyber_ui` react to updated resources and `DomainEvent`s within the same frame.

## Consequences

- **Positive:** All input modalities (keyboard `1..6`, 3D mesh clicking, UI buttons) funnel through one `FireSlotEvent`, guaranteeing identical behavior and effortless headless simulation tests.
- **Positive:** `cyber_arena` and `cyber_ui` stay reactive views over `GameSessionRes` and `DomainEvent`, eliminating desync bugs between HUD and 3D arena.
- **Trade-off:** Introducing new gameplay interactions requires adding an intent event and domain transition rather than mutating component state directly.
