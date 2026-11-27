//! Modal overlays and run-phase status screens:
//! - [`ExamLedgerDrawer`] (`StateScoped(OverlayState::ExamLedger)`)
//! - [`BlueprintZoomModal`] (`StateScoped(OverlayState::BlueprintZoom)`)
//! - [`StatusModal`] for `Paused`, `SectorClear`, `Victory`, and `GameOver`

use bevy::prelude::*;
use cyber_core::{
    ActiveSession, CatalogResource, JumpToPuzzleIntent, NextSectorIntent, OverlayState,
    RestartRunIntent, ReturnTitleIntent, RunPhase, SetOverlayIntent, TogglePauseIntent,
};
use cyber_domain::QuestionMastery;

use crate::svg_loader::DiagramRegistry;
use crate::theme::{
    color_gold, color_ivory, color_muted, font_badge, font_body, font_heading, GOLD_BRIGHT,
    GOLD_BRUSHED, IVORY, NAVY_ABYSS, NAVY_BORDER, NAVY_ELEVATED, NAVY_SCRIM, NAVY_SURFACE, SUCCESS,
    SUCCESS_SUBTLE, TERRACOTTA, TERRACOTTA_SUBTLE, TURQUOISE,
};

/// Action button variants inside modals.
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq)]
pub enum ModalAction {
    /// Close active overlay (`OverlayState::None`).
    CloseOverlay,
    /// Resume from `RunPhase::Paused`.
    Resume,
    /// Proceed to next sector from `RunPhase::SectorClear`.
    NextSector,
    /// Restart current run.
    Restart,
    /// Return to `AppState::Title`.
    ReturnTitle,
    /// Jump directly to a specific sector & puzzle index from the Exam Ledger.
    JumpToPuzzle {
        /// 1-based sector index.
        sector_index: usize,
        /// 0-based puzzle index within the sector.
        puzzle_index: usize,
    },
}

/// Spawns the `StateScoped(OverlayState::ExamLedger)` question mastery drawer.
pub fn spawn_exam_ledger_drawer(
    mut commands: Commands,
    catalog: Option<Res<CatalogResource>>,
    session: Option<Res<ActiveSession>>,
) {
    let (Some(catalog), Some(session)) = (catalog.as_deref(), session.as_deref()) else {
        return;
    };
    let Ok(campaign) = catalog.0.get(&session.state.campaign_id) else {
        return;
    };

    commands
        .spawn((
            Name::new("ExamLedgerDrawer"),
            StateScoped(OverlayState::ExamLedger),
            Node {
                position_type: PositionType::Absolute,
                width: Val::Percent(100.0),
                height: Val::Percent(100.0),
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                padding: UiRect::all(Val::Px(28.0)),
                ..default()
            },
            BackgroundColor(NAVY_SCRIM),
            ZIndex(50),
        ))
        .with_children(|scrim| {
            scrim
                .spawn((
                    Node {
                        width: Val::Percent(92.0),
                        max_width: Val::Px(960.0),
                        max_height: Val::Percent(88.0),
                        flex_direction: FlexDirection::Column,
                        row_gap: Val::Px(14.0),
                        padding: UiRect::all(Val::Px(22.0)),
                        border: UiRect::all(Val::Px(1.5)),
                        overflow: Overflow::clip_y(),
                        ..default()
                    },
                    BackgroundColor(NAVY_SURFACE),
                    BorderColor(GOLD_BRUSHED),
                    BorderRadius::all(Val::Px(14.0)),
                ))
                .with_children(|panel| {
                    panel
                        .spawn(Node {
                            width: Val::Percent(100.0),
                            justify_content: JustifyContent::SpaceBetween,
                            align_items: AlignItems::Center,
                            ..default()
                        })
                        .with_children(|hdr| {
                            hdr.spawn((
                                Text::new(format!("EXAM LEDGER · {}", campaign.name)),
                                font_heading(20.0),
                                color_gold(),
                            ));
                            hdr.spawn((
                                ModalAction::CloseOverlay,
                                Button,
                                Node {
                                    padding: UiRect::axes(Val::Px(14.0), Val::Px(8.0)),
                                    border: UiRect::all(Val::Px(1.0)),
                                    ..default()
                                },
                                BackgroundColor(NAVY_ELEVATED),
                                BorderColor(GOLD_BRIGHT),
                                BorderRadius::all(Val::Px(8.0)),
                            ))
                            .with_children(|btn| {
                                btn.spawn((Text::new("CLOSE [ESC]"), font_badge(), color_ivory()));
                            });
                        });

                    for sector in &campaign.sectors {
                        panel.spawn((
                            Text::new(format!("{} · {}", sector.code, sector.name)),
                            font_heading(14.0),
                            color_ivory(),
                        ));
                        panel
                            .spawn(Node {
                                width: Val::Percent(100.0),
                                flex_direction: FlexDirection::Row,
                                flex_wrap: FlexWrap::Wrap,
                                column_gap: Val::Px(8.0),
                                row_gap: Val::Px(8.0),
                                ..default()
                            })
                            .with_children(|row| {
                                for (p_idx, puzzle) in sector.puzzles.iter().enumerate() {
                                    let mastery = session.mastery.get(&puzzle.id).copied();
                                    let (bg, border, tag) = match mastery {
                                        Some(QuestionMastery::Mastered) => {
                                            (SUCCESS_SUBTLE, SUCCESS, "MASTERED")
                                        }
                                        Some(QuestionMastery::Assisted) => {
                                            (NAVY_ELEVATED, GOLD_BRIGHT, "ASSISTED")
                                        }
                                        Some(QuestionMastery::Missed) => {
                                            (TERRACOTTA_SUBTLE, TERRACOTTA, "MISSED")
                                        }
                                        None => (NAVY_ELEVATED, NAVY_BORDER, "OPEN"),
                                    };
                                    let label = puzzle
                                        .exam_ref
                                        .as_deref()
                                        .unwrap_or(&puzzle.category_label);
                                    row.spawn((
                                        ModalAction::JumpToPuzzle {
                                            sector_index: sector.index,
                                            puzzle_index: p_idx,
                                        },
                                        Button,
                                        Node {
                                            padding: UiRect::axes(Val::Px(10.0), Val::Px(6.0)),
                                            border: UiRect::all(Val::Px(1.0)),
                                            ..default()
                                        },
                                        BackgroundColor(bg),
                                        BorderColor(border),
                                        BorderRadius::all(Val::Px(8.0)),
                                    ))
                                    .with_children(|chip| {
                                        chip.spawn((
                                            Text::new(format!("{label} · {tag}")),
                                            font_badge(),
                                            color_ivory(),
                                        ));
                                    });
                                }
                            });
                    }
                });
        });
}

/// Spawns the fullscreen `StateScoped(OverlayState::BlueprintZoom)` diagram modal.
pub fn spawn_blueprint_zoom_modal(
    mut commands: Commands,
    session: Option<Res<ActiveSession>>,
    diagrams: Res<DiagramRegistry>,
    asset_server: Res<AssetServer>,
) {
    let diagram_id = session
        .as_deref()
        .and_then(|s| s.state.puzzle.diagram_id.as_deref());
    let meta = diagram_id.and_then(|id| diagrams.get(id));

    commands
        .spawn((
            Name::new("BlueprintZoomModal"),
            StateScoped(OverlayState::BlueprintZoom),
            Node {
                position_type: PositionType::Absolute,
                width: Val::Percent(100.0),
                height: Val::Percent(100.0),
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                padding: UiRect::all(Val::Px(24.0)),
                ..default()
            },
            BackgroundColor(NAVY_SCRIM),
            ZIndex(60),
        ))
        .with_children(|scrim| {
            scrim
                .spawn((
                    Node {
                        width: Val::Percent(88.0),
                        max_width: Val::Px(980.0),
                        flex_direction: FlexDirection::Column,
                        align_items: AlignItems::Center,
                        row_gap: Val::Px(12.0),
                        padding: UiRect::all(Val::Px(20.0)),
                        border: UiRect::all(Val::Px(1.5)),
                        ..default()
                    },
                    BackgroundColor(NAVY_SURFACE),
                    BorderColor(TURQUOISE),
                    BorderRadius::all(Val::Px(14.0)),
                ))
                .with_children(|panel| {
                    if let Some(meta) = meta {
                        panel.spawn((
                            Text::new(format!("{} · {}", meta.badge, meta.title)),
                            font_heading(20.0),
                            color_gold(),
                        ));
                        let handle: Handle<Image> = asset_server.load(meta.path.clone());
                        panel.spawn((
                            ImageNode::new(handle),
                            Node {
                                width: Val::Percent(100.0),
                                height: Val::Px(460.0),
                                ..default()
                            },
                        ));
                        panel.spawn((
                            Text::new(meta.caption.clone()),
                            font_body(14.0),
                            color_muted(),
                        ));
                    } else {
                        panel.spawn((
                            Text::new("No blueprint diagram attached to this question."),
                            font_body(15.0),
                            color_muted(),
                        ));
                    }

                    panel
                        .spawn((
                            ModalAction::CloseOverlay,
                            Button,
                            Node {
                                padding: UiRect::axes(Val::Px(20.0), Val::Px(10.0)),
                                border: UiRect::all(Val::Px(1.5)),
                                ..default()
                            },
                            BackgroundColor(NAVY_ELEVATED),
                            BorderColor(GOLD_BRIGHT),
                            BorderRadius::all(Val::Px(8.0)),
                        ))
                        .with_children(|btn| {
                            btn.spawn((Text::new("CLOSE [ESC / B]"), font_badge(), color_ivory()));
                        });
                });
        });
}

/// Spawns the `StateScoped(RunPhase::Paused)` status modal.
pub fn spawn_paused_modal(commands: Commands) {
    spawn_status_modal(
        commands,
        RunPhase::Paused,
        "SIMULATION PAUSED",
        "Take a breath. Your surge timer is frozen.",
        &[
            ("RESUME [ESC / P]", ModalAction::Resume, true),
            ("RESTART [R]", ModalAction::Restart, false),
            ("TITLE SCREEN", ModalAction::ReturnTitle, false),
        ],
    );
}

/// Spawns the `StateScoped(RunPhase::SectorClear)` status modal.
pub fn spawn_sector_clear_modal(commands: Commands, session: Option<Res<ActiveSession>>) {
    let detail = session.as_deref().map_or_else(
        || "Sector cleared. Ready to advance.".to_string(),
        |s| {
            format!(
                "Score {} · Max Combo x{} · Equations Solved {}",
                s.state.score, s.state.max_combo, s.state.equations_solved
            )
        },
    );
    spawn_status_modal(
        commands,
        RunPhase::SectorClear,
        "SECTOR CLEARED",
        &detail,
        &[
            ("NEXT SECTOR [ENTER]", ModalAction::NextSector, true),
            ("TITLE SCREEN", ModalAction::ReturnTitle, false),
        ],
    );
}

/// Spawns the `StateScoped(RunPhase::Victory)` status modal.
pub fn spawn_victory_modal(commands: Commands, session: Option<Res<ActiveSession>>) {
    let detail = session
        .as_deref()
        .and_then(|s| s.state.end_snapshot.as_ref())
        .map_or_else(
            || "Campaign mastered!".to_string(),
            |snap| {
                format!(
                    "Final Score {} (Best {}) · Accuracy {}% · Max Combo x{}",
                    snap.score, snap.best_score, snap.accuracy, snap.max_combo
                )
            },
        );
    spawn_status_modal(
        commands,
        RunPhase::Victory,
        "CAMPAIGN VICTORY",
        &detail,
        &[
            ("PLAY AGAIN [R]", ModalAction::Restart, true),
            ("TITLE SCREEN", ModalAction::ReturnTitle, false),
        ],
    );
}

/// Spawns the `StateScoped(RunPhase::GameOver)` status modal.
pub fn spawn_game_over_modal(commands: Commands, session: Option<Res<ActiveSession>>) {
    let detail = session
        .as_deref()
        .and_then(|s| s.state.end_snapshot.as_ref())
        .map_or_else(
            || "Shield integrity depleted.".to_string(),
            |snap| {
                format!(
                    "Score {} · Reached {} · Accuracy {}%",
                    snap.score, snap.sector_name, snap.accuracy
                )
            },
        );
    spawn_status_modal(
        commands,
        RunPhase::GameOver,
        "SHIELD INTEGRITY DEPLETED",
        &detail,
        &[
            ("RETRY SECTOR [R]", ModalAction::Restart, true),
            ("TITLE SCREEN", ModalAction::ReturnTitle, false),
        ],
    );
}

fn spawn_status_modal(
    mut commands: Commands,
    phase: RunPhase,
    title: &str,
    subtitle: &str,
    buttons: &[(&str, ModalAction, bool)],
) {
    commands
        .spawn((
            Name::new(format!("StatusModal_{phase:?}")),
            StateScoped(phase),
            Node {
                position_type: PositionType::Absolute,
                width: Val::Percent(100.0),
                height: Val::Percent(100.0),
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BackgroundColor(NAVY_SCRIM),
            ZIndex(55),
        ))
        .with_children(|scrim| {
            scrim
                .spawn((
                    Node {
                        width: Val::Px(480.0),
                        flex_direction: FlexDirection::Column,
                        align_items: AlignItems::Center,
                        row_gap: Val::Px(14.0),
                        padding: UiRect::all(Val::Px(26.0)),
                        border: UiRect::all(Val::Px(1.5)),
                        ..default()
                    },
                    BackgroundColor(NAVY_SURFACE),
                    BorderColor(GOLD_BRUSHED),
                    BorderRadius::all(Val::Px(14.0)),
                ))
                .with_children(|card| {
                    card.spawn((Text::new(title), font_heading(24.0), color_gold()));
                    card.spawn((Text::new(subtitle), font_body(14.0), color_muted()));
                    card.spawn(Node {
                        flex_direction: FlexDirection::Row,
                        flex_wrap: FlexWrap::Wrap,
                        justify_content: JustifyContent::Center,
                        column_gap: Val::Px(10.0),
                        row_gap: Val::Px(10.0),
                        margin: UiRect::top(Val::Px(8.0)),
                        ..default()
                    })
                    .with_children(|row| {
                        for &(label, action, primary) in buttons {
                            row.spawn((
                                action,
                                Button,
                                Node {
                                    padding: UiRect::axes(Val::Px(18.0), Val::Px(10.0)),
                                    border: UiRect::all(Val::Px(1.5)),
                                    ..default()
                                },
                                BackgroundColor(if primary { GOLD_BRUSHED } else { NAVY_ELEVATED }),
                                BorderColor(if primary { GOLD_BRIGHT } else { NAVY_BORDER }),
                                BorderRadius::all(Val::Px(8.0)),
                            ))
                            .with_children(|btn| {
                                btn.spawn((
                                    Text::new(label),
                                    font_heading(14.0),
                                    TextColor(if primary { NAVY_ABYSS } else { IVORY }),
                                ));
                            });
                        }
                    });
                });
        });
}

/// Handles clicks on all [`ModalAction`] buttons.
pub fn handle_modal_interactions(
    query: Query<(&ModalAction, &Interaction), Changed<Interaction>>,
    mut overlay_events: EventWriter<SetOverlayIntent>,
    mut pause_events: EventWriter<TogglePauseIntent>,
    mut next_sector_events: EventWriter<NextSectorIntent>,
    mut restart_events: EventWriter<RestartRunIntent>,
    mut return_title_events: EventWriter<ReturnTitleIntent>,
    mut jump_events: EventWriter<JumpToPuzzleIntent>,
) {
    for (action, interaction) in &query {
        if *interaction != Interaction::Pressed {
            continue;
        }
        match *action {
            ModalAction::CloseOverlay => {
                overlay_events.send(SetOverlayIntent(OverlayState::None));
            }
            ModalAction::Resume => {
                pause_events.send(TogglePauseIntent);
            }
            ModalAction::NextSector => {
                next_sector_events.send(NextSectorIntent);
            }
            ModalAction::Restart => {
                restart_events.send(RestartRunIntent);
            }
            ModalAction::ReturnTitle => {
                return_title_events.send(ReturnTitleIntent);
            }
            ModalAction::JumpToPuzzle {
                sector_index,
                puzzle_index,
            } => {
                jump_events.send(JumpToPuzzleIntent {
                    sector_index,
                    puzzle_index,
                });
                overlay_events.send(SetOverlayIntent(OverlayState::None));
            }
        }
    }
}
