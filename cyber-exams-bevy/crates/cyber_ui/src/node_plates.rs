//! World-space projected `bevy_ui` answer node plates (`NodePlate(pub u8)`).
//!
//! Projects each 3D [`EnergyNode`]'s [`GlobalTransform`] into viewport space
//! via [`Camera::world_to_viewport`] for razor-sharp retina typography and
//! instant hover feedback with zero 2D canvas redraws.

use bevy::prelude::*;
use cyber_core::{
    AppState, EnergyNode, FireSlotIntent, HoveredNode, NodeAnswer, NodeVisualStatus, OrbitalCamera,
    SlotIndex,
};
use cyber_domain::NodeStatus;

use crate::theme::{
    font_badge, font_heading, GOLD_BRIGHT, IVORY, NAVY_BORDER, NAVY_SURFACE_ALPHA, SUCCESS,
    SUCCESS_SUBTLE, TERRACOTTA, TERRACOTTA_SUBTLE, TURQUOISE, TURQUOISE_SUBTLE,
};

/// Marker component for a projected UI plate bound to arena slot `0..6`.
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct NodePlate(pub u8);

/// Marker component for the text child displaying the answer label on a plate.
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq)]
pub struct NodePlateLabel(pub u8);

/// Spawns the 6 world-projected node plates when entering [`AppState::InRun`].
pub fn spawn_node_plates(mut commands: Commands) {
    commands
        .spawn((
            Name::new("NodePlatesLayer"),
            StateScoped(AppState::InRun),
            Node {
                position_type: PositionType::Absolute,
                left: Val::Px(0.0),
                top: Val::Px(0.0),
                width: Val::Percent(100.0),
                height: Val::Percent(100.0),
                ..default()
            },
            ZIndex(5),
        ))
        .with_children(|parent| {
            for slot in 0_u8..6 {
                parent
                    .spawn((
                        Name::new(format!("NodePlate_{slot}")),
                        NodePlate(slot),
                        Button,
                        Node {
                            position_type: PositionType::Absolute,
                            display: Display::None,
                            min_width: Val::Px(124.0),
                            padding: UiRect::axes(Val::Px(14.0), Val::Px(8.0)),
                            flex_direction: FlexDirection::Row,
                            align_items: AlignItems::Center,
                            justify_content: JustifyContent::Center,
                            column_gap: Val::Px(8.0),
                            border: UiRect::all(Val::Px(1.5)),
                            ..default()
                        },
                        BackgroundColor(NAVY_SURFACE_ALPHA),
                        BorderColor(NAVY_BORDER),
                        BorderRadius::all(Val::Px(10.0)),
                    ))
                    .with_children(|plate| {
                        plate.spawn((
                            Text::new(format!("[{}]", slot + 1)),
                            font_badge(),
                            TextColor(GOLD_BRIGHT),
                        ));
                        plate.spawn((
                            NodePlateLabel(slot),
                            Text::new("—"),
                            font_heading(16.0),
                            TextColor(IVORY),
                        ));
                    });
            }
        });
}

/// Projects 3D [`EnergyNode`] world positions onto the 6 volumetric holographic
/// [`NodePlate`] widgets with translucent neon glass and subtle heat-haze shimmer.
#[allow(clippy::type_complexity)]
pub fn sync_node_plates(
    time: Res<Time>,
    camera_query: Query<(&Camera, &GlobalTransform), With<OrbitalCamera>>,
    nodes_query: Query<
        (
            &SlotIndex,
            &GlobalTransform,
            &NodeAnswer,
            &NodeVisualStatus,
            Has<HoveredNode>,
        ),
        With<EnergyNode>,
    >,
    mut plate_query: Query<(
        &NodePlate,
        &mut Node,
        &mut BackgroundColor,
        &mut BorderColor,
        &Interaction,
    )>,
    mut label_query: Query<(&NodePlateLabel, &mut Text, &mut TextColor)>,
) {
    let Ok((camera, camera_transform)) = camera_query.get_single() else {
        for (_, mut node, _, _, _) in &mut plate_query {
            node.display = Display::None;
        }
        return;
    };

    let t = time.elapsed_secs();

    for (slot_idx, node_tf, answer, visual_status, is_hovered) in &nodes_query {
        let world_pos = node_tf.translation() + Vec3::Y * 1.15;
        let viewport_pos = camera.world_to_viewport(camera_transform, world_pos).ok();
        // Subtle holographic heat-haze vertical shimmer
        let haze_y = (t * 3.8 + f32::from(slot_idx.0) * 1.15).sin() * 2.5;

        for (plate, mut node, mut bg, mut border, interaction) in &mut plate_query {
            if plate.0 != slot_idx.0 {
                continue;
            }
            if let Some(pos) = viewport_pos {
                node.display = Display::Flex;
                node.left = Val::Px(pos.x - 66.0);
                node.top = Val::Px(pos.y - 22.0 + haze_y);
            } else {
                node.display = Display::None;
            }

            let ui_hovered = matches!(*interaction, Interaction::Hovered | Interaction::Pressed);
            match visual_status.0 {
                NodeStatus::Locked => {
                    *bg = BackgroundColor(Color::srgba(0.05, 0.28, 0.20, 0.62));
                    *border = BorderColor(SUCCESS);
                }
                NodeStatus::Wrong => {
                    *bg = BackgroundColor(Color::srgba(0.32, 0.08, 0.06, 0.62));
                    *border = BorderColor(TERRACOTTA);
                }
                NodeStatus::Idle => {
                    if is_hovered || ui_hovered {
                        *bg = BackgroundColor(Color::srgba(0.05, 0.30, 0.36, 0.74));
                        *border = BorderColor(GOLD_BRIGHT);
                    } else {
                        *bg = BackgroundColor(Color::srgba(0.02, 0.12, 0.20, 0.50));
                        *border = BorderColor(TURQUOISE);
                    }
                }
            }
        }

        for (label_slot, mut text, mut color) in &mut label_query {
            if label_slot.0 != slot_idx.0 {
                continue;
            }
            if text.0 != answer.label {
                text.0 = answer.label.clone();
            }
            *color = match visual_status.0 {
                NodeStatus::Locked => TextColor(SUCCESS),
                NodeStatus::Wrong => TextColor(TERRACOTTA),
                NodeStatus::Idle => TextColor(IVORY),
            };
        }
    }
}

/// Emits [`FireSlotIntent`] when a projected [`NodePlate`] button is clicked.
pub fn handle_node_plate_clicks(
    query: Query<(&NodePlate, &Interaction), Changed<Interaction>>,
    mut fire_events: EventWriter<FireSlotIntent>,
) {
    for (plate, interaction) in &query {
        if *interaction == Interaction::Pressed {
            fire_events.send(FireSlotIntent(usize::from(plate.0)));
        }
    }
}
