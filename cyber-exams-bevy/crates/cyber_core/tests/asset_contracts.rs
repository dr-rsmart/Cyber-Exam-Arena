#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

use cyber_domain::{
    format_math_value, validate_campaign, AnswerValue, CampaignFile, CampaignManifest,
};
use serde::Deserialize;

#[derive(Debug, Deserialize)]
struct DiagramManifestEntry {
    id: String,
    path: String,
}

fn assets_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../assets")
}

#[test]
fn bundled_campaigns_and_diagrams_satisfy_all_contracts() {
    let assets_dir = assets_root();

    // 1. Load campaign manifest.
    let manifest_raw = fs::read_to_string(assets_dir.join("campaigns/manifest.json"))
        .expect("assets/campaigns/manifest.json should exist");
    let manifest: CampaignManifest =
        serde_json::from_str(&manifest_raw).expect("campaigns/manifest.json should be valid JSON");
    assert_eq!(manifest.campaigns.len(), 3, "expected 3 bundled campaigns");

    // 2. Load diagram manifest.
    let diagram_manifest_raw = fs::read_to_string(assets_dir.join("diagrams/manifest.json"))
        .expect("assets/diagrams/manifest.json should exist");
    let diagram_manifest: BTreeMap<String, DiagramManifestEntry> =
        serde_json::from_str(&diagram_manifest_raw)
            .expect("diagrams/manifest.json should be valid JSON");

    let forbidden_react_attrs = ["strokeWidth", "fontSize", "textAnchor", "strokeDasharray"];

    let mut campaign_task_counts: BTreeMap<String, usize> = BTreeMap::new();
    let mut campaign_mark_totals: BTreeMap<String, u32> = BTreeMap::new();

    for entry in &manifest.campaigns {
        let campaign_path = assets_dir.join(&entry.path);
        let raw = fs::read_to_string(&campaign_path)
            .unwrap_or_else(|e| panic!("failed to read {}: {e}", campaign_path.display()));
        let campaign: CampaignFile = serde_json::from_str(&raw)
            .unwrap_or_else(|e| panic!("failed to parse {}: {e}", entry.id));

        // Contract A: validate_campaign succeeds for every campaign.
        validate_campaign(&campaign)
            .unwrap_or_else(|e| panic!("campaign '{}' failed validation: {e}", campaign.id));

        let mut total_tasks = 0usize;
        let mut total_marks = 0u32;

        for sector in &campaign.sectors {
            for puzzle in &sector.puzzles {
                total_tasks += 1;
                total_marks += puzzle.marks.unwrap_or(0);

                // Contract C: Every referenced diagram_id exists in manifest & on disk as valid SVG.
                if let Some(diagram_id) = &puzzle.diagram_id {
                    let diag = diagram_manifest.get(diagram_id).unwrap_or_else(|| {
                        panic!(
                            "campaign '{}' puzzle '{}' references missing diagram_id '{diagram_id}'",
                            campaign.id, puzzle.id
                        )
                    });
                    assert_eq!(&diag.id, diagram_id);

                    let svg_path = assets_dir.join(&diag.path);
                    assert!(
                        svg_path.exists(),
                        "SVG file for diagram '{diagram_id}' missing at {}",
                        svg_path.display()
                    );
                    let svg_content = fs::read_to_string(&svg_path).unwrap_or_else(|e| {
                        panic!("failed to read SVG {}: {e}", svg_path.display())
                    });
                    assert!(
                        svg_content.contains(r#"xmlns="http://www.w3.org/2000/svg""#),
                        "SVG '{}' missing xmlns=\"http://www.w3.org/2000/svg\"",
                        svg_path.display()
                    );
                    for attr in forbidden_react_attrs {
                        assert!(
                            !svg_content.contains(attr),
                            "SVG '{}' contains React camelCase attribute '{attr}'",
                            svg_path.display()
                        );
                    }
                }

                // Contract D: No ASCII minus (` - ` or `(-`) in NSC P1/P2 equation displays or option strings.
                if campaign.id == "nsc-2025-p1" || campaign.id == "nsc-2025-p2" {
                    assert!(
                        !puzzle.equation_display.contains(" - ")
                            && !puzzle.equation_display.contains("(-"),
                        "campaign '{}' puzzle '{}' equation_display contains ASCII minus: {}",
                        campaign.id,
                        puzzle.id,
                        puzzle.equation_display
                    );

                    for val in puzzle.answers.iter().chain(puzzle.distractors.iter()) {
                        let displayed = match val {
                            AnswerValue::Text(s) => s.clone(),
                            other => format_math_value(other),
                        };
                        assert!(
                            !displayed.contains(" - ") && !displayed.contains("(-"),
                            "campaign '{}' puzzle '{}' option contains ASCII minus: {displayed}",
                            campaign.id,
                            puzzle.id
                        );
                    }
                }
            }
        }

        campaign_task_counts.insert(campaign.id.clone(), total_tasks);
        campaign_mark_totals.insert(campaign.id.clone(), total_marks);
    }

    // Contract B: Exact task counts and mark totals.
    assert_eq!(
        campaign_task_counts.get("nsc-2025-p1").copied(),
        Some(49),
        "NSC Nov 2025 P1 must have 49 tasks"
    );
    assert_eq!(
        campaign_mark_totals.get("nsc-2025-p1").copied(),
        Some(150),
        "NSC Nov 2025 P1 must sum to exactly 150 marks"
    );
    assert_eq!(
        campaign_task_counts.get("nsc-2025-p2").copied(),
        Some(54),
        "NSC Nov 2025 P2 must have 54 tasks"
    );
    assert_eq!(
        campaign_mark_totals.get("nsc-2025-p2").copied(),
        Some(150),
        "NSC Nov 2025 P2 must sum to exactly 150 marks"
    );
    assert_eq!(
        campaign_task_counts.get("classic").copied(),
        Some(16),
        "Classic campaign must have 16 templates"
    );
}
