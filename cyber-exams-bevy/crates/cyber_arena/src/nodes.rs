//! Interactive 3D [`EnergyNode`] target entities, MeshPicking observers, and
//! reactive material synchronization.

use bevy::prelude::*;
use cyber_core::{
    gameplay_input_active, ActiveSession, EnergyNode, FireSlotIntent, FloatBob, HitFlash,
    HoveredNode, NodeAnswer, NodeVisualStatus, OverlayState, RecoilSpring, RunPhase, SlotIndex,
};
use cyber_domain::NodeStatus;

/// Canonical 3D world positions for the 6 arena answer nodes arranged in a
/// readable semicircular arc facing the orbital scanner camera.
pub const NODE_POSITIONS: [Vec3; 6] = [
    Vec3::new(-6.6, 2.3, -2.0),
    Vec3::new(-4.0, 2.5, -4.6),
    Vec3::new(-1.35, 2.65, -5.6),
    Vec3::new(1.35, 2.65, -5.6),
    Vec3::new(4.0, 2.5, -4.6),
    Vec3::new(6.6, 2.3, -2.0),
];

/// Shared PBR material handles for [`EnergyNode`] visual states.
///
/// Swapping handles avoids per-frame material mutation and keeps GPU state
/// churn at zero during idle frames.
#[derive(Resource, Debug, Clone)]
pub struct NodeMaterialPalette {
    /// Default untouched answer node material.
    pub idle: Handle<StandardMaterial>,
    /// Pointer-hovered untouched answer node material.
    pub hovered: Handle<StandardMaterial>,
    /// Locked correct-answer node material.
    pub locked: Handle<StandardMaterial>,
    /// Struck distractor node material.
    pub wrong: Handle<StandardMaterial>,
    /// Transient emissive hit-flash material.
    pub hit_flash: Handle<StandardMaterial>,
}

/// Spawns the 6 interactive [`EnergyNode`] entities with Bevy 0.15 `MeshPicking`
/// observers on startup.
pub fn spawn_energy_nodes(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let node_mesh = meshes.add(
        Sphere::new(0.88)
            .mesh()
            .ico(1)
            .unwrap_or_else(|_| Mesh::from(Sphere::new(0.88))),
    );

    let palette = NodeMaterialPalette {
        idle: materials.add(StandardMaterial {
            base_color: Color::srgb(0.08, 0.72, 0.74),
            emissive: LinearRgba::rgb(0.0, 0.55, 0.62),
            metallic: 0.45,
            perceptual_roughness: 0.28,
            ..default()
        }),
        hovered: materials.add(StandardMaterial {
            base_color: Color::srgb(0.18, 0.96, 0.92),
            emissive: LinearRgba::rgb(0.15, 1.85, 1.75),
            metallic: 0.35,
            perceptual_roughness: 0.2,
            ..default()
        }),
        locked: materials.add(StandardMaterial {
            base_color: Color::srgb(0.12, 0.95, 0.52),
            emissive: LinearRgba::rgb(0.1, 2.1, 0.9),
            metallic: 0.3,
            perceptual_roughness: 0.22,
            ..default()
        }),
        wrong: materials.add(StandardMaterial {
            base_color: Color::srgb(0.88, 0.16, 0.24),
            emissive: LinearRgba::rgb(1.4, 0.12, 0.18),
            metallic: 0.5,
            perceptual_roughness: 0.42,
            ..default()
        }),
        hit_flash: materials.add(StandardMaterial {
            base_color: Color::WHITE,
            emissive: LinearRgba::rgb(3.2, 3.2, 3.2),
            metallic: 0.1,
            perceptual_roughness: 0.1,
            ..default()
        }),
    };

    for (index, pos) in NODE_POSITIONS.iter().enumerate() {
        let slot = u8::try_from(index).unwrap_or(0);
        commands
            .spawn((
                Name::new(format!("EnergyNode_{slot}")),
                EnergyNode,
                SlotIndex(slot),
                NodeAnswer {
                    label: String::new(),
                    is_answer: false,
                },
                NodeVisualStatus(NodeStatus::Idle),
                FloatBob {
                    base_y: pos.y,
                    phase: index as f32 * 0.95,
                    amplitude: 0.18,
                },
                RecoilSpring(0.0),
                Mesh3d(node_mesh.clone()),
                MeshMaterial3d(palette.idle.clone()),
                Transform::from_translation(*pos),
            ))
            .observe(on_node_click)
            .observe(on_node_over)
            .observe(on_node_out);
    }

    commands.insert_resource(palette);
}

/// Picking observer: emits [`FireSlotIntent`] ONLY when [`gameplay_input_active`]
/// is true.
fn on_node_click(
    trigger: Trigger<Pointer<Click>>,
    run_phase: Option<Res<State<RunPhase>>>,
    overlay: Option<Res<State<OverlayState>>>,
    slots: Query<&SlotIndex, With<EnergyNode>>,
    mut fire_writer: EventWriter<FireSlotIntent>,
) {
    if !gameplay_input_active(run_phase, overlay) {
        return;
    }
    if let Ok(slot) = slots.get(trigger.entity()) {
        fire_writer.send(FireSlotIntent(usize::from(slot.0)));
    }
}

/// Picking observer: marks an [`EnergyNode`] as [`HoveredNode`] on pointer enter.
fn on_node_over(trigger: Trigger<Pointer<Over>>, mut commands: Commands) {
    if let Some(mut entity_cmd) = commands.get_entity(trigger.entity()) {
        entity_cmd.insert(HoveredNode);
    }
}

/// Picking observer: removes [`HoveredNode`] on pointer exit.
fn on_node_out(trigger: Trigger<Pointer<Out>>, mut commands: Commands) {
    if let Some(mut entity_cmd) = commands.get_entity(trigger.entity()) {
        entity_cmd.remove::<HoveredNode>();
    }
}

fn select_node_material(
    palette: &NodeMaterialPalette,
    status: NodeStatus,
    is_hovered: bool,
    is_flashing: bool,
) -> Handle<StandardMaterial> {
    if is_flashing {
        return palette.hit_flash.clone();
    }
    match status {
        NodeStatus::Idle if is_hovered => palette.hovered.clone(),
        NodeStatus::Idle => palette.idle.clone(),
        NodeStatus::Locked => palette.locked.clone(),
        NodeStatus::Wrong => palette.wrong.clone(),
    }
}

/// Reactively synchronizes [`EnergyNode`] answers, statuses, and materials
/// strictly when [`ActiveSession`] changes (zero 60 Hz material churn).
pub fn sync_nodes_from_session(
    session: Option<Res<ActiveSession>>,
    palette: Option<Res<NodeMaterialPalette>>,
    mut nodes: Query<(
        &SlotIndex,
        &mut NodeAnswer,
        &mut NodeVisualStatus,
        &mut MeshMaterial3d<StandardMaterial>,
        Option<&HoveredNode>,
        Option<&HitFlash>,
    )>,
) {
    let (Some(session), Some(palette)) = (session, palette) else {
        return;
    };
    if !session.is_changed() {
        return;
    }

    for (slot, mut answer, mut visual_status, mut mat_handle, hovered, hit_flash) in &mut nodes {
        let idx = usize::from(slot.0);
        if let Some(option) = session.state.puzzle.options.get(idx) {
            if answer.label != option.label || answer.is_answer != option.is_answer {
                answer.label.clone_from(&option.label);
                answer.is_answer = option.is_answer;
            }
        }
        let status = session
            .state
            .node_statuses
            .get(idx)
            .copied()
            .unwrap_or(NodeStatus::Idle);
        visual_status.0 = status;
        mat_handle.0 =
            select_node_material(&palette, status, hovered.is_some(), hit_flash.is_some());
    }
}

/// Reactively refreshes node materials when hover or hit-flash state changes,
/// avoiding any 60 Hz full-query material churn.
pub fn sync_node_hover_and_flash_materials(
    palette: Option<Res<NodeMaterialPalette>>,
    mut removed_hover: RemovedComponents<HoveredNode>,
    mut removed_flash: RemovedComponents<HitFlash>,
    added_query: Query<Entity, (With<EnergyNode>, Or<(Added<HoveredNode>, Added<HitFlash>)>)>,
    mut nodes: Query<(
        &NodeVisualStatus,
        &mut MeshMaterial3d<StandardMaterial>,
        Option<&HoveredNode>,
        Option<&HitFlash>,
    )>,
) {
    let Some(palette) = palette else {
        return;
    };

    for entity in added_query
        .iter()
        .chain(removed_hover.read())
        .chain(removed_flash.read())
    {
        if let Ok((status, mut mat_handle, hovered, hit_flash)) = nodes.get_mut(entity) {
            mat_handle.0 =
                select_node_material(&palette, status.0, hovered.is_some(), hit_flash.is_some());
        }
    }
}
