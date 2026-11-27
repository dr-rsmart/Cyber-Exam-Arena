//! Active In-Run HUD (`StateScoped(AppState::InRun)`):
//! - Top-Left: Sector card + Shield integrity sockets + Ledger button (`[Q]`)
//! - Top-Center: Exam ref, marks badge, prompt, equation, multi-root tracker,
//!   Boss HP & Surge Timer bars, feedback pill
//! - Top-Right: Score + combo + utility bar (`Memo [H]`, `Ledger [Q]`,
//!   `Mute [M]`, `Pause [P]`, `Restart [R]`)
//! - Right-side Intelligence Dock: lazy-loaded `.svg` Blueprint card (`ImageNode`)
//!   + step-by-step Memo/Hint drawer (`RevealNextHintStepIntent`)
//! - Bottom Quick-Fire Deck (6 buttons emitting `FireSlotIntent(idx)`)

use bevy::prelude::*;
use cyber_core::{
    ActiveSession, AppState, CatalogResource, FireSlotIntent, OverlayState, RestartRunIntent,
    RevealNextHintStepIntent, SetOverlayIntent, ToggleHintIntent, ToggleMuteIntent,
    TogglePauseIntent,
};
use cyber_domain::{FeedbackKind, NodeStatus, MAX_INTEGRITY};

use crate::responsive::ViewportProfile;
use crate::svg_loader::DiagramRegistry;
use crate::theme::{
    color_gold, color_ivory, color_muted, font_badge, font_body, font_heading, GOLD_BRIGHT,
    GOLD_BRUSHED, IVORY, NAVY_BORDER, NAVY_ELEVATED, NAVY_SURFACE_ALPHA, SUCCESS, SUCCESS_SUBTLE,
    TERRACOTTA, TERRACOTTA_SUBTLE, TURQUOISE, TURQUOISE_SUBTLE,
};

/// Utility action kinds for the top-right HUD utility bar.
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq)]
pub enum HudUtilityAction {
    /// Toggle hint / memo drawer (`[H]`).
    Memo,
    /// Open Exam Ledger (`[Q]`).
    Ledger,
    /// Toggle mute (`[M]`).
    Mute,
    /// Toggle pause (`[P]`).
    Pause,
    /// Restart run (`[R]`).
    Restart,
    /// Open fullscreen Blueprint Zoom (`[B]`).
    BlueprintZoom,
    /// Reveal next progressive hint step.
    NextHintStep,
}

/// Marker for a Quick-Fire Deck button (`0..6`).
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq)]
pub struct QuickFireButton(pub usize);

/// Marker for the text inside a [`QuickFireButton`].
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq)]
pub struct QuickFireLabel(pub usize);

/// Marker for a shield integrity pip (`0..MAX_INTEGRITY`).
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq)]
pub struct IntegrityPip(pub u32);

/// Marker for the sector title text in the Top-Left card.
#[derive(Component)]
pub struct HudSectorText;

/// Marker for the puzzle progress text in the Top-Left card.
#[derive(Component)]
pub struct HudProgressText;

/// Marker for the exam ref & marks badge in the Top-Center bar.
#[derive(Component)]
pub struct HudExamBadgeText;

/// Marker for the prompt instruction text.
#[derive(Component)]
pub struct HudPromptText;

/// Marker for the primary equation display text.
#[derive(Component)]
pub struct HudEquationText;

/// Marker for the multi-root tracker & secondary line text.
#[derive(Component)]
pub struct HudSecondaryText;

/// Marker for the Boss HP fill bar.
#[derive(Component)]
pub struct HudBossHpFill;

/// Marker for the Surge Timer fill bar.
#[derive(Component)]
pub struct HudTimerFill;

/// Marker for the feedback pill container.
#[derive(Component)]
pub struct HudFeedbackPill;

/// Marker for the feedback pill text.
#[derive(Component)]
pub struct HudFeedbackText;

/// Marker for the score & combo text in Top-Right.
#[derive(Component)]
pub struct HudScoreText;

/// Marker for the Blueprint card container on the right intelligence dock.
#[derive(Component)]
pub struct HudBlueprintCard;

/// Marker for the Blueprint `ImageNode` preview.
#[derive(Component)]
pub struct HudBlueprintImage;

/// Marker for the Blueprint title text.
#[derive(Component)]
pub struct HudBlueprintTitle;

/// Marker for the Hint / Memo drawer container.
#[derive(Component)]
pub struct HudHintDrawer;

/// Marker for the Hint / Memo body text.
#[derive(Component)]
pub struct HudHintBodyText;

/// Tracks which `diagram_id` is currently loaded into [`HudBlueprintImage`].
#[derive(Resource, Default, Debug)]
pub struct ActiveBlueprintCache {
    /// Currently loaded diagram ID, if any.
    pub diagram_id: Option<String>,
    /// Loaded Bevy `Image` handle for the active diagram.
    pub handle: Option<Handle<Image>>,
}

/// Marker for the root HUD container (updated reactively by [`sync_responsive_hud`]).
#[derive(Component)]
pub struct HudRootContainer;

/// Spawns the `StateScoped(AppState::InRun)` HUD layout.
pub fn spawn_hud(mut commands: Commands) {
    commands
        .spawn((
            Name::new("HudRoot"),
            HudRootContainer,
            StateScoped(AppState::InRun),
            Node {
                width: Val::Percent(100.0),
                height: Val::Percent(100.0),
                flex_direction: FlexDirection::Column,
                justify_content: JustifyContent::SpaceBetween,
                padding: UiRect::all(Val::Px(16.0)),
                ..default()
            },
            ZIndex(20),
        ))
        .with_children(|root| {
            // ---------------- TOP BAR ----------------
            root.spawn((
                Name::new("HudTopBar"),
                Node {
                    width: Val::Percent(100.0),
                    flex_direction: FlexDirection::Row,
                    justify_content: JustifyContent::SpaceBetween,
                    align_items: AlignItems::Start,
                    column_gap: Val::Px(14.0),
                    ..default()
                },
            ))
            .with_children(|top| {
                // Top-Left: Sector Card + Integrity Sockets + Ledger [Q]
                top.spawn((
                    Name::new("HudTopLeft"),
                    Node {
                        width: Val::Px(260.0),
                        flex_direction: FlexDirection::Column,
                        row_gap: Val::Px(8.0),
                        padding: UiRect::all(Val::Px(12.0)),
                        border: UiRect::all(Val::Px(1.5)),
                        ..default()
                    },
                    BackgroundColor(NAVY_SURFACE_ALPHA),
                    BorderColor(NAVY_BORDER),
                    BorderRadius::all(Val::Px(12.0)),
                ))
                .with_children(|left| {
                    left.spawn((
                        HudSectorText,
                        Text::new("SECTOR 01"),
                        font_heading(15.0),
                        color_gold(),
                    ));
                    left.spawn((
                        HudProgressText,
                        Text::new("Q1 / 5"),
                        font_body(12.0),
                        color_muted(),
                    ));
                    left.spawn(Node {
                        flex_direction: FlexDirection::Row,
                        column_gap: Val::Px(6.0),
                        ..default()
                    })
                    .with_children(|pips| {
                        for idx in 0..MAX_INTEGRITY {
                            pips.spawn((
                                IntegrityPip(idx),
                                Node {
                                    width: Val::Px(22.0),
                                    height: Val::Px(8.0),
                                    ..default()
                                },
                                BackgroundColor(TURQUOISE),
                                BorderRadius::all(Val::Px(4.0)),
                            ));
                        }
                    });
                    left.spawn((
                        HudUtilityAction::Ledger,
                        Button,
                        Node {
                            padding: UiRect::axes(Val::Px(10.0), Val::Px(6.0)),
                            border: UiRect::all(Val::Px(1.0)),
                            ..default()
                        },
                        BackgroundColor(NAVY_ELEVATED),
                        BorderColor(GOLD_BRUSHED),
                        BorderRadius::all(Val::Px(8.0)),
                    ))
                    .with_children(|btn| {
                        btn.spawn((Text::new("EXAM LEDGER [Q]"), font_badge(), color_gold()));
                    });
                });

                // Top-Center: Equation Bar
                top.spawn((
                    Name::new("HudTopCenter"),
                    Node {
                        flex_grow: 1.0,
                        max_width: Val::Px(620.0),
                        flex_direction: FlexDirection::Column,
                        align_items: AlignItems::Center,
                        row_gap: Val::Px(6.0),
                        padding: UiRect::axes(Val::Px(18.0), Val::Px(12.0)),
                        border: UiRect::all(Val::Px(1.5)),
                        ..default()
                    },
                    BackgroundColor(NAVY_SURFACE_ALPHA),
                    BorderColor(GOLD_BRUSHED),
                    BorderRadius::all(Val::Px(14.0)),
                ))
                .with_children(|center| {
                    center.spawn((
                        HudExamBadgeText,
                        Text::new("ARENA"),
                        font_badge(),
                        color_gold(),
                    ));
                    center.spawn((
                        HudPromptText,
                        Text::new("Solve for x"),
                        font_body(13.0),
                        color_muted(),
                    ));
                    center.spawn((
                        HudEquationText,
                        Text::new("—"),
                        font_heading(24.0),
                        color_ivory(),
                    ));
                    center.spawn((
                        HudSecondaryText,
                        Text::new(""),
                        font_body(12.0),
                        color_muted(),
                    ));

                    // Surge Timer & Boss HP bars
                    center
                        .spawn((
                            Node {
                                width: Val::Percent(100.0),
                                height: Val::Px(6.0),
                                ..default()
                            },
                            BackgroundColor(NAVY_ELEVATED),
                            BorderRadius::all(Val::Px(3.0)),
                        ))
                        .with_children(|bar| {
                            bar.spawn((
                                HudTimerFill,
                                Node {
                                    width: Val::Percent(100.0),
                                    height: Val::Percent(100.0),
                                    ..default()
                                },
                                BackgroundColor(TURQUOISE),
                                BorderRadius::all(Val::Px(3.0)),
                            ));
                        });

                    center
                        .spawn((
                            Node {
                                width: Val::Percent(100.0),
                                height: Val::Px(5.0),
                                ..default()
                            },
                            BackgroundColor(NAVY_ELEVATED),
                            BorderRadius::all(Val::Px(3.0)),
                        ))
                        .with_children(|bar| {
                            bar.spawn((
                                HudBossHpFill,
                                Node {
                                    width: Val::Percent(0.0),
                                    height: Val::Percent(100.0),
                                    ..default()
                                },
                                BackgroundColor(TERRACOTTA),
                                BorderRadius::all(Val::Px(3.0)),
                            ));
                        });

                    // Feedback Pill
                    center
                        .spawn((
                            HudFeedbackPill,
                            Node {
                                display: Display::None,
                                padding: UiRect::axes(Val::Px(12.0), Val::Px(4.0)),
                                border: UiRect::all(Val::Px(1.0)),
                                ..default()
                            },
                            BackgroundColor(SUCCESS_SUBTLE),
                            BorderColor(SUCCESS),
                            BorderRadius::all(Val::Px(8.0)),
                        ))
                        .with_children(|pill| {
                            pill.spawn((
                                HudFeedbackText,
                                Text::new(""),
                                font_badge(),
                                color_ivory(),
                            ));
                        });
                });

                // Top-Right: Score + Combo + Utility Bar
                top.spawn((
                    Name::new("HudTopRight"),
                    Node {
                        width: Val::Px(280.0),
                        flex_direction: FlexDirection::Column,
                        align_items: AlignItems::End,
                        row_gap: Val::Px(8.0),
                        padding: UiRect::all(Val::Px(12.0)),
                        border: UiRect::all(Val::Px(1.5)),
                        ..default()
                    },
                    BackgroundColor(NAVY_SURFACE_ALPHA),
                    BorderColor(NAVY_BORDER),
                    BorderRadius::all(Val::Px(12.0)),
                ))
                .with_children(|right| {
                    right.spawn((
                        HudScoreText,
                        Text::new("SCORE 0  ·  COMBO x0"),
                        font_heading(15.0),
                        color_ivory(),
                    ));
                    right
                        .spawn(Node {
                            flex_direction: FlexDirection::Row,
                            flex_wrap: FlexWrap::Wrap,
                            justify_content: JustifyContent::End,
                            column_gap: Val::Px(6.0),
                            row_gap: Val::Px(6.0),
                            ..default()
                        })
                        .with_children(|bar| {
                            for (label, action) in [
                                ("Memo [H]", HudUtilityAction::Memo),
                                ("Ledger [Q]", HudUtilityAction::Ledger),
                                ("Mute [M]", HudUtilityAction::Mute),
                                ("Pause [P]", HudUtilityAction::Pause),
                                ("Restart [R]", HudUtilityAction::Restart),
                            ] {
                                bar.spawn((
                                    action,
                                    Button,
                                    Node {
                                        padding: UiRect::axes(Val::Px(8.0), Val::Px(5.0)),
                                        border: UiRect::all(Val::Px(1.0)),
                                        ..default()
                                    },
                                    BackgroundColor(NAVY_ELEVATED),
                                    BorderColor(NAVY_BORDER),
                                    BorderRadius::all(Val::Px(6.0)),
                                ))
                                .with_children(|btn| {
                                    btn.spawn((Text::new(label), font_badge(), color_ivory()));
                                });
                            }
                        });
                });
            });

            // ---------------- RIGHT INTELLIGENCE DOCK ----------------
            root.spawn((
                Name::new("HudIntelligenceDock"),
                Node {
                    align_self: AlignSelf::End,
                    width: Val::Px(300.0),
                    flex_direction: FlexDirection::Column,
                    row_gap: Val::Px(10.0),
                    ..default()
                },
            ))
            .with_children(|dock| {
                // Lazy-loaded SVG Blueprint Card
                dock.spawn((
                    HudBlueprintCard,
                    HudUtilityAction::BlueprintZoom,
                    Button,
                    Node {
                        display: Display::None,
                        flex_direction: FlexDirection::Column,
                        row_gap: Val::Px(6.0),
                        padding: UiRect::all(Val::Px(10.0)),
                        border: UiRect::all(Val::Px(1.5)),
                        ..default()
                    },
                    BackgroundColor(NAVY_SURFACE_ALPHA),
                    BorderColor(TURQUOISE),
                    BorderRadius::all(Val::Px(12.0)),
                ))
                .with_children(|card| {
                    card.spawn((
                        HudBlueprintTitle,
                        Text::new("BLUEPRINT [B]"),
                        font_badge(),
                        color_gold(),
                    ));
                    card.spawn((
                        HudBlueprintImage,
                        ImageNode::default(),
                        Node {
                            width: Val::Percent(100.0),
                            height: Val::Px(156.0),
                            ..default()
                        },
                    ));
                });

                // Step-by-step Memo / Hint Drawer
                dock.spawn((
                    HudHintDrawer,
                    Node {
                        display: Display::None,
                        flex_direction: FlexDirection::Column,
                        row_gap: Val::Px(8.0),
                        padding: UiRect::all(Val::Px(12.0)),
                        border: UiRect::all(Val::Px(1.5)),
                        ..default()
                    },
                    BackgroundColor(NAVY_SURFACE_ALPHA),
                    BorderColor(GOLD_BRUSHED),
                    BorderRadius::all(Val::Px(12.0)),
                ))
                .with_children(|drawer| {
                    drawer.spawn((
                        Text::new("WORKED MEMO PROTOCOL"),
                        font_badge(),
                        color_gold(),
                    ));
                    drawer.spawn((
                        HudHintBodyText,
                        Text::new(""),
                        font_body(13.0),
                        color_ivory(),
                    ));
                    drawer
                        .spawn((
                            HudUtilityAction::NextHintStep,
                            Button,
                            Node {
                                padding: UiRect::axes(Val::Px(10.0), Val::Px(6.0)),
                                border: UiRect::all(Val::Px(1.0)),
                                ..default()
                            },
                            BackgroundColor(NAVY_ELEVATED),
                            BorderColor(GOLD_BRIGHT),
                            BorderRadius::all(Val::Px(8.0)),
                        ))
                        .with_children(|btn| {
                            btn.spawn((Text::new("REVEAL NEXT STEP"), font_badge(), color_gold()));
                        });
                });
            });

            // ---------------- BOTTOM QUICK-FIRE DECK ----------------
            root.spawn((
                Name::new("HudQuickFireDeck"),
                Node {
                    width: Val::Percent(100.0),
                    flex_direction: FlexDirection::Row,
                    justify_content: JustifyContent::Center,
                    column_gap: Val::Px(10.0),
                    ..default()
                },
            ))
            .with_children(|deck| {
                for slot in 0..6_usize {
                    deck.spawn((
                        QuickFireButton(slot),
                        Button,
                        Node {
                            min_width: Val::Px(136.0),
                            padding: UiRect::axes(Val::Px(14.0), Val::Px(10.0)),
                            flex_direction: FlexDirection::Row,
                            justify_content: JustifyContent::Center,
                            align_items: AlignItems::Center,
                            column_gap: Val::Px(8.0),
                            border: UiRect::all(Val::Px(1.5)),
                            ..default()
                        },
                        BackgroundColor(NAVY_SURFACE_ALPHA),
                        BorderColor(NAVY_BORDER),
                        BorderRadius::all(Val::Px(10.0)),
                    ))
                    .with_children(|btn| {
                        btn.spawn((
                            Text::new(format!("[{}]", slot + 1)),
                            font_badge(),
                            color_gold(),
                        ));
                        btn.spawn((
                            QuickFireLabel(slot),
                            Text::new("—"),
                            font_heading(15.0),
                            color_ivory(),
                        ));
                    });
                }
            });
        });
}

/// Synchronizes HUD text, bars, integrity pips, quick-fire deck, blueprint
/// preview, and hint drawer from [`ActiveSession`].
#[allow(clippy::too_many_arguments, clippy::type_complexity)]
pub fn sync_hud_from_session(
    session: Option<Res<ActiveSession>>,
    catalog: Option<Res<CatalogResource>>,
    diagrams: Res<DiagramRegistry>,
    asset_server: Res<AssetServer>,
    mut blueprint_cache: ResMut<ActiveBlueprintCache>,
    mut text_queries: ParamSet<(
        Query<&mut Text, With<HudSectorText>>,
        Query<&mut Text, With<HudProgressText>>,
        Query<&mut Text, With<HudExamBadgeText>>,
        Query<&mut Text, With<HudPromptText>>,
        Query<&mut Text, With<HudEquationText>>,
        Query<&mut Text, With<HudSecondaryText>>,
        Query<&mut Text, With<HudScoreText>>,
        Query<&mut Text, With<HudFeedbackText>>,
        Query<&mut Text, With<HudBlueprintTitle>>,
        Query<&mut Text, With<HudHintBodyText>>,
    )>,
    mut pip_q: Query<(&IntegrityPip, &mut BackgroundColor)>,
    mut timer_q: Query<
        &mut Node,
        (
            With<HudTimerFill>,
            Without<HudBossHpFill>,
            Without<HudFeedbackPill>,
            Without<HudBlueprintCard>,
            Without<HudHintDrawer>,
        ),
    >,
    mut boss_q: Query<
        &mut Node,
        (
            With<HudBossHpFill>,
            Without<HudTimerFill>,
            Without<HudFeedbackPill>,
            Without<HudBlueprintCard>,
            Without<HudHintDrawer>,
        ),
    >,
    mut feedback_q: Query<
        (&mut Node, &mut BackgroundColor, &mut BorderColor),
        (With<HudFeedbackPill>, Without<IntegrityPip>),
    >,
    mut blueprint_card_q: Query<
        &mut Node,
        (
            With<HudBlueprintCard>,
            Without<HudTimerFill>,
            Without<HudBossHpFill>,
            Without<HudFeedbackPill>,
            Without<HudHintDrawer>,
        ),
    >,
    mut blueprint_img_q: Query<&mut ImageNode, With<HudBlueprintImage>>,
    mut hint_drawer_q: Query<
        &mut Node,
        (
            With<HudHintDrawer>,
            Without<HudTimerFill>,
            Without<HudBossHpFill>,
            Without<HudFeedbackPill>,
            Without<HudBlueprintCard>,
        ),
    >,
    mut quick_btn_q: Query<
        (&QuickFireButton, &mut BackgroundColor, &mut BorderColor),
        (Without<IntegrityPip>, Without<HudFeedbackPill>),
    >,
    mut quick_lbl_q: Query<(&QuickFireLabel, &mut Text)>,
) {
    let Some(session) = session.as_deref() else {
        return;
    };
    let state = &session.state;
    let puzzle = &state.puzzle;

    let sector_def = catalog
        .as_deref()
        .and_then(|c| c.0.sector(&state.campaign_id, state.sector_index).ok());

    if let Ok(mut t) = text_queries.p0().get_single_mut() {
        t.0 = sector_def.map_or_else(
            || format!("SECTOR {:02}", state.sector_index),
            |s| format!("{} · {}", s.code, s.name),
        );
    }
    if let Ok(mut t) = text_queries.p1().get_single_mut() {
        let total = sector_def.map_or(1, |s| s.puzzle_count);
        t.0 = format!("Q{} / {}", state.puzzle_index_in_sector + 1, total);
    }
    if let Ok(mut t) = text_queries.p2().get_single_mut() {
        let exam_ref = puzzle.exam_ref.as_deref().unwrap_or(&puzzle.category_label);
        t.0 = match puzzle.marks {
            Some(m) => format!("{exam_ref}  ·  {m} MARKS"),
            None => exam_ref.to_string(),
        };
    }
    if let Ok(mut t) = text_queries.p3().get_single_mut() {
        t.0 = puzzle.prompt_label.clone();
    }
    if let Ok(mut t) = text_queries.p4().get_single_mut() {
        t.0 = puzzle.equation_display.clone();
    }
    if let Ok(mut t) = text_queries.p5().get_single_mut() {
        let mut parts = Vec::new();
        if let Some(sec) = &puzzle.secondary_line {
            parts.push(sec.clone());
        }
        if puzzle.answers.len() > 1 {
            parts.push(format!(
                "Roots locked: {} / {}",
                state.locked_values.len(),
                puzzle.answers.len()
            ));
        }
        t.0 = parts.join("  ·  ");
    }
    if let Ok(mut t) = text_queries.p6().get_single_mut() {
        t.0 = format!("SCORE {}  ·  COMBO x{}", state.score, state.combo);
    }

    for (pip, mut bg) in &mut pip_q {
        *bg = BackgroundColor(if pip.0 < state.integrity {
            TURQUOISE
        } else {
            NAVY_BORDER
        });
    }

    if let Ok(mut timer_node) = timer_q.get_single_mut() {
        let pct = match (state.time_remaining_sec, state.time_limit_sec) {
            (Some(rem), Some(limit)) if limit > 0 => {
                ((rem / f64::from(limit)) * 100.0).clamp(0.0, 100.0) as f32
            }
            _ => 100.0,
        };
        timer_node.width = Val::Percent(pct);
    }

    if let Ok(mut boss_node) = boss_q.get_single_mut() {
        let is_boss = sector_def.is_some_and(|s| s.is_boss);
        boss_node.width = Val::Percent(if is_boss {
            (state.boss_hp as f32).clamp(0.0, 100.0)
        } else {
            0.0
        });
    }

    if let Ok((mut node, mut bg, mut border)) = feedback_q.get_single_mut() {
        if let Some(fb) = &state.feedback {
            node.display = Display::Flex;
            match fb.kind {
                FeedbackKind::Hit | FeedbackKind::RootLock | FeedbackKind::Clear => {
                    *bg = BackgroundColor(SUCCESS_SUBTLE);
                    *border = BorderColor(SUCCESS);
                }
                FeedbackKind::Wrong | FeedbackKind::Timeout => {
                    *bg = BackgroundColor(TERRACOTTA_SUBTLE);
                    *border = BorderColor(TERRACOTTA);
                }
            }
            if let Ok(mut ft) = text_queries.p7().get_single_mut() {
                ft.0 = if fb.detail.is_empty() {
                    fb.message.clone()
                } else {
                    format!("{} — {}", fb.message, fb.detail)
                };
            }
        } else {
            node.display = Display::None;
        }
    }

    // Lazy-loaded SVG Blueprint Card
    if let Ok(mut card_node) = blueprint_card_q.get_single_mut() {
        if let Some(diagram_id) = &puzzle.diagram_id {
            card_node.display = Display::Flex;
            if blueprint_cache.diagram_id.as_deref() != Some(diagram_id.as_str()) {
                if let Some(meta) = diagrams.get(diagram_id) {
                    let handle: Handle<Image> = asset_server.load(meta.path.clone());
                    blueprint_cache.diagram_id = Some(diagram_id.clone());
                    blueprint_cache.handle = Some(handle.clone());
                    if let Ok(mut img) = blueprint_img_q.get_single_mut() {
                        img.image = handle;
                    }
                    if let Ok(mut bt) = text_queries.p8().get_single_mut() {
                        bt.0 = format!("{} · {} [B]", meta.badge, meta.title);
                    }
                }
            }
        } else {
            card_node.display = Display::None;
        }
    }

    // Hint / Memo Drawer
    if let Ok(mut drawer_node) = hint_drawer_q.get_single_mut() {
        if state.hint_open && !puzzle.hint_steps.is_empty() {
            drawer_node.display = Display::Flex;
            let count = state.hint_step_index.clamp(1, puzzle.hint_steps.len());
            let body = puzzle
                .hint_steps
                .iter()
                .take(count)
                .enumerate()
                .map(|(i, step)| format!("{}. {step}", i + 1))
                .collect::<Vec<_>>()
                .join("\n");
            if let Ok(mut ht) = text_queries.p9().get_single_mut() {
                ht.0 = body;
            }
        } else {
            drawer_node.display = Display::None;
        }
    }

    // Bottom Quick-Fire Deck
    for (btn, mut bg, mut border) in &mut quick_btn_q {
        let status = state
            .node_statuses
            .get(btn.0)
            .copied()
            .unwrap_or(NodeStatus::Idle);
        match status {
            NodeStatus::Locked => {
                *bg = BackgroundColor(SUCCESS_SUBTLE);
                *border = BorderColor(SUCCESS);
            }
            NodeStatus::Wrong => {
                *bg = BackgroundColor(TERRACOTTA_SUBTLE);
                *border = BorderColor(TERRACOTTA);
            }
            NodeStatus::Idle => {
                *bg = BackgroundColor(NAVY_SURFACE_ALPHA);
                *border = BorderColor(NAVY_BORDER);
            }
        }
    }
    for (lbl, mut text) in &mut quick_lbl_q {
        if let Some(opt) = puzzle.options.get(lbl.0) {
            if text.0 != opt.label {
                text.0 = opt.label.clone();
            }
        }
    }
}

/// Handles clicks on the Quick-Fire Deck and HUD utility buttons.
#[allow(clippy::too_many_arguments)]
pub fn handle_hud_interactions(
    overlay: Option<Res<State<OverlayState>>>,
    quick_q: Query<(&QuickFireButton, &Interaction), Changed<Interaction>>,
    util_q: Query<(&HudUtilityAction, &Interaction), Changed<Interaction>>,
    mut fire_events: EventWriter<FireSlotIntent>,
    mut hint_events: EventWriter<ToggleHintIntent>,
    mut next_hint_events: EventWriter<RevealNextHintStepIntent>,
    mut overlay_events: EventWriter<SetOverlayIntent>,
    mut mute_events: EventWriter<ToggleMuteIntent>,
    mut pause_events: EventWriter<TogglePauseIntent>,
    mut restart_events: EventWriter<RestartRunIntent>,
) {
    let active_overlay = overlay
        .as_deref()
        .map(State::get)
        .copied()
        .unwrap_or(OverlayState::None);

    for (btn, interaction) in &quick_q {
        if *interaction == Interaction::Pressed && active_overlay == OverlayState::None {
            fire_events.send(FireSlotIntent(btn.0));
        }
    }

    for (action, interaction) in &util_q {
        if *interaction != Interaction::Pressed {
            continue;
        }
        match action {
            HudUtilityAction::Memo => {
                hint_events.send(ToggleHintIntent);
            }
            HudUtilityAction::Ledger => {
                let next = if active_overlay == OverlayState::ExamLedger {
                    OverlayState::None
                } else {
                    OverlayState::ExamLedger
                };
                overlay_events.send(SetOverlayIntent(next));
            }
            HudUtilityAction::Mute => {
                mute_events.send(ToggleMuteIntent);
            }
            HudUtilityAction::Pause => {
                pause_events.send(TogglePauseIntent);
            }
            HudUtilityAction::Restart => {
                restart_events.send(RestartRunIntent);
            }
            HudUtilityAction::BlueprintZoom => {
                overlay_events.send(SetOverlayIntent(OverlayState::BlueprintZoom));
            }
            HudUtilityAction::NextHintStep => {
                next_hint_events.send(RevealNextHintStepIntent);
            }
        }
    }
}

/// Reactively adapts HUD padding, touch-target heights (`>= 48px` on phones/tablets),
/// and side-dock visibility whenever [`ViewportProfile`] changes.
pub fn sync_responsive_hud(
    profile: Res<ViewportProfile>,
    session: Option<Res<ActiveSession>>,
    mut root_q: Query<
        &mut Node,
        (
            With<HudRootContainer>,
            Without<QuickFireButton>,
            Without<HudBlueprintCard>,
        ),
    >,
    mut quick_q: Query<
        &mut Node,
        (
            With<QuickFireButton>,
            Without<HudRootContainer>,
            Without<HudBlueprintCard>,
        ),
    >,
    mut blueprint_q: Query<
        &mut Node,
        (
            With<HudBlueprintCard>,
            Without<HudRootContainer>,
            Without<QuickFireButton>,
        ),
    >,
) {
    let pad = profile.outer_padding();
    if let Ok(mut root) = root_q.get_single_mut() {
        root.padding = UiRect::all(Val::Px(pad));
    }

    let min_h = profile.touch_min_height();
    for mut btn in &mut quick_q {
        btn.min_height = Val::Px(min_h);
    }

    // On compact mobile screens (< 640px), keep the 3D arena clear by collapsing the
    // side blueprint preview (students can still tap Blueprint Zoom [B] fullscreen).
    if let Ok(mut card) = blueprint_q.get_single_mut() {
        let has_diagram = session
            .as_deref()
            .and_then(|s| s.state.puzzle.diagram_id.as_ref())
            .is_some();
        card.display = if has_diagram && !profile.is_compact() {
            Display::Flex
        } else {
            Display::None
        };
    }
}
