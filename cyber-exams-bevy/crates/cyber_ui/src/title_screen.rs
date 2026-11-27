//! Title screen (`AppState::Title`): Sovereign Masthead, Mission Curriculum
//! campaign tabs, primary brushed-gold `Enter Arena` CTA, Surge Timer toggle,
//! and dynamic sector selector grid (`campaign.sectors.len()`, zero hardcoded 4).

use bevy::prelude::*;
use cyber_core::{
    ActiveSession, AppState, CampaignChangedEvent, CatalogResource, SelectCampaignIntent,
    StartRunIntent, ToggleTimerIntent,
};

use crate::theme::{
    color_gold, color_ivory, color_muted, font_badge, font_body, font_heading, parse_hex_color,
    GOLD_BRIGHT, GOLD_BRUSHED, IVORY, NAVY_ABYSS, NAVY_BORDER, NAVY_ELEVATED, NAVY_SURFACE,
    NAVY_SURFACE_ALPHA, TURQUOISE, TURQUOISE_SUBTLE,
};

/// Root marker for the title screen container.
#[derive(Component)]
pub struct TitleScreenRoot;

/// Marker for a campaign selection tab button.
#[derive(Component)]
pub struct CampaignTabButton(pub String);

/// Marker for the primary `Enter Arena` CTA button.
#[derive(Component)]
pub struct EnterArenaButton;

/// Marker for the Surge Timer / Untimed toggle button.
#[derive(Component)]
pub struct TimerToggleButton;

/// Marker for the text inside [`TimerToggleButton`].
#[derive(Component)]
pub struct TimerToggleLabel;

/// Marker for the dynamic sector grid container (rebuilt on campaign change).
#[derive(Component)]
pub struct SectorGridContainer;

/// Marker for a sector selector card button (1-based sector index).
#[derive(Component)]
pub struct SectorCardButton {
    /// 1-based sector index.
    pub sector_index: usize,
    /// Whether the sector is currently unlocked.
    pub unlocked: bool,
}

/// Marker for the campaign subtitle text on the masthead.
#[derive(Component)]
pub struct CampaignSubtitleText;

/// Spawns the `StateScoped(AppState::Title)` Sovereign Title Screen.
pub fn spawn_title_screen(
    mut commands: Commands,
    catalog: Option<Res<CatalogResource>>,
    session: Option<Res<ActiveSession>>,
) {
    let active_campaign_id = session
        .as_deref()
        .map(|s| s.state.campaign_id.clone())
        .unwrap_or_else(|| "classic".to_string());
    let timer_enabled = session
        .as_deref()
        .map(|s| s.state.timer_enabled)
        .unwrap_or(true);

    let campaigns: Vec<(String, String, String)> = catalog
        .as_deref()
        .map(|c| {
            c.0.campaigns()
                .iter()
                .map(|camp| (camp.id.clone(), camp.short_name.clone(), camp.badge.clone()))
                .collect()
        })
        .unwrap_or_default();

    let subtitle = catalog
        .as_deref()
        .and_then(|c| c.0.get(&active_campaign_id).ok())
        .map(|camp| camp.subtitle.clone())
        .unwrap_or_else(|| "Sovereign Mathematical Mastery Arena".to_string());

    commands
        .spawn((
            Name::new("TitleScreenRoot"),
            TitleScreenRoot,
            StateScoped(AppState::Title),
            Node {
                width: Val::Percent(100.0),
                height: Val::Percent(100.0),
                flex_direction: FlexDirection::Column,
                align_items: AlignItems::Center,
                justify_content: JustifyContent::SpaceBetween,
                padding: UiRect::all(Val::Px(28.0)),
                row_gap: Val::Px(20.0),
                ..default()
            },
            BackgroundColor(NAVY_ABYSS),
        ))
        .with_children(|root| {
            // 1. Sovereign Masthead
            root.spawn((
                Name::new("SovereignMasthead"),
                Node {
                    width: Val::Percent(100.0),
                    max_width: Val::Px(1120.0),
                    flex_direction: FlexDirection::Column,
                    align_items: AlignItems::Center,
                    row_gap: Val::Px(8.0),
                    padding: UiRect::axes(Val::Px(24.0), Val::Px(18.0)),
                    border: UiRect::all(Val::Px(1.5)),
                    ..default()
                },
                BackgroundColor(NAVY_SURFACE),
                BorderColor(GOLD_BRUSHED),
                BorderRadius::all(Val::Px(14.0)),
            ))
            .with_children(|masthead| {
                masthead.spawn((
                    Text::new("CYBER EXAMS · SOVEREIGN ARENA"),
                    font_badge(),
                    color_gold(),
                ));
                masthead.spawn((
                    Text::new("MISSION CURRICULUM"),
                    font_heading(34.0),
                    color_ivory(),
                ));
                masthead.spawn((
                    CampaignSubtitleText,
                    Text::new(subtitle),
                    font_body(15.0),
                    color_muted(),
                ));
            });

            // 2. Mission Curriculum Campaign Tabs
            root.spawn((
                Name::new("CampaignTabsBar"),
                Node {
                    width: Val::Percent(100.0),
                    max_width: Val::Px(1120.0),
                    flex_direction: FlexDirection::Row,
                    flex_wrap: FlexWrap::Wrap,
                    justify_content: JustifyContent::Center,
                    column_gap: Val::Px(12.0),
                    row_gap: Val::Px(10.0),
                    ..default()
                },
            ))
            .with_children(|tabs| {
                for (camp_id, short_name, badge) in &campaigns {
                    let is_active = *camp_id == active_campaign_id;
                    tabs.spawn((
                        CampaignTabButton(camp_id.clone()),
                        Button,
                        Node {
                            padding: UiRect::axes(Val::Px(18.0), Val::Px(10.0)),
                            flex_direction: FlexDirection::Column,
                            align_items: AlignItems::Start,
                            row_gap: Val::Px(2.0),
                            border: UiRect::all(Val::Px(1.5)),
                            ..default()
                        },
                        BackgroundColor(if is_active {
                            TURQUOISE_SUBTLE
                        } else {
                            NAVY_SURFACE
                        }),
                        BorderColor(if is_active { TURQUOISE } else { NAVY_BORDER }),
                        BorderRadius::all(Val::Px(10.0)),
                    ))
                    .with_children(|tab| {
                        tab.spawn((Text::new(badge.clone()), font_badge(), color_gold()));
                        tab.spawn((
                            Text::new(short_name.clone()),
                            font_heading(15.0),
                            color_ivory(),
                        ));
                    });
                }
            });

            // 3. Dynamic Sector Selector Grid (populated by rebuild_sector_grid)
            root.spawn((
                Name::new("SectorGridContainer"),
                SectorGridContainer,
                Node {
                    width: Val::Percent(100.0),
                    max_width: Val::Px(1120.0),
                    flex_grow: 1.0,
                    flex_direction: FlexDirection::Row,
                    flex_wrap: FlexWrap::Wrap,
                    justify_content: JustifyContent::Center,
                    align_content: AlignContent::Center,
                    column_gap: Val::Px(14.0),
                    row_gap: Val::Px(14.0),
                    ..default()
                },
            ));

            // 4. Primary Action Bar: Enter Arena CTA + Surge Timer Toggle
            root.spawn((
                Name::new("TitleActionBar"),
                Node {
                    width: Val::Percent(100.0),
                    max_width: Val::Px(1120.0),
                    flex_direction: FlexDirection::Row,
                    justify_content: JustifyContent::Center,
                    align_items: AlignItems::Center,
                    column_gap: Val::Px(16.0),
                    ..default()
                },
            ))
            .with_children(|actions| {
                actions
                    .spawn((
                        Name::new("EnterArenaButton"),
                        EnterArenaButton,
                        Button,
                        Node {
                            padding: UiRect::axes(Val::Px(34.0), Val::Px(14.0)),
                            border: UiRect::all(Val::Px(2.0)),
                            ..default()
                        },
                        BackgroundColor(GOLD_BRUSHED),
                        BorderColor(GOLD_BRIGHT),
                        BorderRadius::all(Val::Px(10.0)),
                    ))
                    .with_children(|btn| {
                        btn.spawn((
                            Text::new("ENTER ARENA  [ENTER]"),
                            font_heading(18.0),
                            TextColor(NAVY_ABYSS),
                        ));
                    });

                let timer_label = if timer_enabled {
                    "SURGE TIMER: ON"
                } else {
                    "SURGE TIMER: UNTIMED"
                };
                actions
                    .spawn((
                        Name::new("TimerToggleButton"),
                        TimerToggleButton,
                        Button,
                        Node {
                            padding: UiRect::axes(Val::Px(20.0), Val::Px(14.0)),
                            border: UiRect::all(Val::Px(1.5)),
                            ..default()
                        },
                        BackgroundColor(NAVY_ELEVATED),
                        BorderColor(if timer_enabled {
                            TURQUOISE
                        } else {
                            NAVY_BORDER
                        }),
                        BorderRadius::all(Val::Px(10.0)),
                    ))
                    .with_children(|btn| {
                        btn.spawn((
                            TimerToggleLabel,
                            Text::new(timer_label),
                            font_body(14.0),
                            TextColor(IVORY),
                        ));
                    });
            });
        });
}

/// Dynamically populates [`SectorGridContainer`] with `campaign.sectors.len()`
/// sector cards whenever entering Title or changing campaigns.
pub fn rebuild_sector_grid(
    mut commands: Commands,
    catalog: Option<Res<CatalogResource>>,
    session: Option<Res<ActiveSession>>,
    grid_query: Query<(Entity, Option<&Children>), With<SectorGridContainer>>,
    mut campaign_events: EventReader<CampaignChangedEvent>,
    mut subtitle_query: Query<&mut Text, With<CampaignSubtitleText>>,
    mut force_once: Local<bool>,
) {
    let has_campaign_event = campaign_events.read().count() > 0;
    let Ok((grid_entity, children)) = grid_query.get_single() else {
        *force_once = false;
        return;
    };

    let needs_initial_populate = !*force_once || children.map_or(true, |c| c.is_empty());
    if !needs_initial_populate && !has_campaign_event {
        return;
    }
    *force_once = true;

    let (Some(catalog), Some(session)) = (catalog.as_deref(), session.as_deref()) else {
        return;
    };

    let Ok(campaign) = catalog.0.get(&session.state.campaign_id) else {
        return;
    };

    if let Ok(mut subtitle) = subtitle_query.get_single_mut() {
        subtitle.0 = campaign.subtitle.clone();
    }

    if let Some(existing) = children {
        for &child in existing.iter() {
            commands.entity(child).despawn_recursive();
        }
    }

    let highest_unlocked = session.state.highest_unlocked_sector;
    let selected_sector = session.selected_sector;

    commands.entity(grid_entity).with_children(|grid| {
        for sector in &campaign.sectors {
            let unlocked = campaign.unlock_all_sectors || sector.index <= highest_unlocked;
            let is_selected = sector.index == selected_sector;
            let accent = parse_hex_color(&sector.accent_hex);

            grid.spawn((
                SectorCardButton {
                    sector_index: sector.index,
                    unlocked,
                },
                Button,
                Node {
                    width: Val::Px(248.0),
                    min_height: Val::Px(118.0),
                    padding: UiRect::all(Val::Px(14.0)),
                    flex_direction: FlexDirection::Column,
                    justify_content: JustifyContent::SpaceBetween,
                    row_gap: Val::Px(6.0),
                    border: UiRect::all(Val::Px(if is_selected { 2.0 } else { 1.5 })),
                    ..default()
                },
                BackgroundColor(if is_selected {
                    TURQUOISE_SUBTLE
                } else {
                    NAVY_SURFACE_ALPHA
                }),
                BorderColor(if is_selected {
                    GOLD_BRIGHT
                } else if unlocked {
                    accent
                } else {
                    NAVY_BORDER
                }),
                BorderRadius::all(Val::Px(12.0)),
            ))
            .with_children(|card| {
                card.spawn((
                    Text::new(if sector.is_boss {
                        format!("{} · BOSS", sector.code)
                    } else {
                        sector.code.clone()
                    }),
                    font_badge(),
                    TextColor(if unlocked { GOLD_BRIGHT } else { NAVY_BORDER }),
                ));
                card.spawn((
                    Text::new(sector.name.clone()),
                    font_heading(16.0),
                    TextColor(if unlocked { IVORY } else { NAVY_BORDER }),
                ));
                card.spawn((
                    Text::new(format!("{} · {} Qs", sector.focus, sector.puzzle_count)),
                    font_body(12.0),
                    color_muted(),
                ));
            });
        }
    });
}

/// Handles button interactions on the title screen.
#[allow(clippy::too_many_arguments, clippy::type_complexity)]
pub fn handle_title_interactions(
    mut session: Option<ResMut<ActiveSession>>,
    mut enter_q: Query<&Interaction, (Changed<Interaction>, With<EnterArenaButton>)>,
    mut timer_q: Query<
        (&Interaction, &mut BorderColor),
        (Changed<Interaction>, With<TimerToggleButton>),
    >,
    mut timer_label_q: Query<&mut Text, With<TimerToggleLabel>>,
    mut camp_q: Query<
        (
            &CampaignTabButton,
            &Interaction,
            &mut BackgroundColor,
            &mut BorderColor,
        ),
        Without<TimerToggleButton>,
    >,
    mut sector_q: Query<(&SectorCardButton, &Interaction), Changed<Interaction>>,
    mut start_events: EventWriter<StartRunIntent>,
    mut select_campaign_events: EventWriter<SelectCampaignIntent>,
    mut toggle_timer_events: EventWriter<ToggleTimerIntent>,
) {
    for interaction in &mut enter_q {
        if *interaction == Interaction::Pressed {
            let sector_index = session.as_deref().map(|s| s.selected_sector);
            start_events.send(StartRunIntent { sector_index });
        }
    }

    for (interaction, mut border) in &mut timer_q {
        if *interaction == Interaction::Pressed {
            toggle_timer_events.send(ToggleTimerIntent);
            if let Some(sess) = session.as_deref() {
                let next_enabled = !sess.state.timer_enabled;
                *border = BorderColor(if next_enabled { TURQUOISE } else { NAVY_BORDER });
                if let Ok(mut text) = timer_label_q.get_single_mut() {
                    text.0 = if next_enabled {
                        "SURGE TIMER: ON".to_string()
                    } else {
                        "SURGE TIMER: UNTIMED".to_string()
                    };
                }
            }
        }
    }

    let active_campaign_id = session
        .as_deref()
        .map(|s| s.state.campaign_id.clone())
        .unwrap_or_default();

    for (tab, interaction, mut bg, mut border) in &mut camp_q {
        let is_active = tab.0 == active_campaign_id;
        if *interaction == Interaction::Pressed && !is_active {
            select_campaign_events.send(SelectCampaignIntent(tab.0.clone()));
        }
        *bg = BackgroundColor(if is_active {
            TURQUOISE_SUBTLE
        } else {
            NAVY_SURFACE
        });
        *border = BorderColor(if is_active { TURQUOISE } else { NAVY_BORDER });
    }

    for (card, interaction) in &mut sector_q {
        if *interaction == Interaction::Pressed && card.unlocked {
            if let Some(sess) = session.as_deref_mut() {
                sess.selected_sector = card.sector_index;
            }
            start_events.send(StartRunIntent {
                sector_index: Some(card.sector_index),
            });
        }
    }
}
