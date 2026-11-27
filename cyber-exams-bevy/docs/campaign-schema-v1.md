# Cyber Exams Campaign Pack Schema v1 (`campaign-schema-v1`)

- **Schema Version:** `1` (`cyber_domain::CAMPAIGN_SCHEMA_VERSION`)
- **Format:** UTF-8 JSON (`.json`)
- **Validated By:** `cyber_domain` campaign loader & invariant validator

## Purpose

Campaign packs decouple educational exam content (such as `classic`, `nsc-2025-p1`, `nsc-2025-p2`, or future Grade 11/12 mathematics and science exams) from engine code. Every built-in and externally loaded campaign pack conforms to Schema v1.

## Top-Level Structure

```json
{
  "schema_version": 1,
  "id": "nsc-2025-p1",
  "aliases": ["p1", "nsc2025p1", "paper1"],
  "config": {
    "code": "NSC-25-P1",
    "name": "NSC 2025 Mathematics Paper 1",
    "short_name": "NSC 2025 P1",
    "subtitle": "Algebra, Sequences, Functions, Finance, Calculus & Probability",
    "badge": "DBE NOV 2025",
    "unlock_all_sectors": true,
    "restore_integrity_between_sectors": true,
    "sectors": [
      {
        "id": 1,
        "code": "SEC-01",
        "name": "Algebra & Patterns",
        "subtitle": "Equations, inequalities, and number patterns",
        "focus": "Quadratic roots, surds, arithmetic & geometric series",
        "puzzle_count": 8,
        "time_limit_sec": 75,
        "accent_hex": "#22d3ee",
        "accent_color": 2282478,
        "secondary_color": 921849,
        "is_boss": false
      }
    ]
  },
  "sector_order": [1, 2, 3, 4],
  "puzzles": {
    "1": [
      {
        "id": "p1-q1-1-1",
        "sector_id": 1,
        "category_label": "ALGEBRA",
        "prompt_label": "SOLVE FOR x (LOCK BOTH ROOTS)",
        "equation_display": "x² - 5x + 6 = 0",
        "secondary_line": null,
        "exam_ref": "Q1.1.1",
        "marks": 3,
        "context_note": "Factorise the quadratic trinomial.",
        "diagram_id": null,
        "answers": [2, 3],
        "distractors": [-2, -3, 1, 6],
        "hint_steps": [
          "Find two integers whose product is +6 and sum is -5.",
          "Factorise as (x - 2)(x - 3) = 0.",
          "Set each factor equal to zero: x = 2 or x = 3."
        ]
      }
    ]
  }
}
```

## Field Reference

### Root Object (`CampaignPackV1`)

| Field | Type | Required | Constraints / Description |
|---|---|---|---|
| `schema_version` | `u32` | Yes | Must equal `1`. |
| `id` | `string` | Yes | Lowercase kebab-case unique campaign identifier (e.g., `classic`, `nsc-2025-p1`, `nsc-2025-p2`). |
| `aliases` | `string[]` | No | Optional case-insensitive lookup aliases for CLI `--campaign` / URL `?campaign=`. |
| `config` | `CampaignConfig` | Yes | Campaign metadata and sector definitions. |
| `sector_order` | `u8[]` | Yes | Non-empty ordered list of sector IDs (`1..=4`) defining progression; last entry is the final sector. |
| `puzzles` | `Map<SectorId, PuzzleTemplate[]>` | Yes | Puzzle pools keyed by stringified sector ID (`"1"`, `"2"`, `"3"`, `"4"`). |

### `SectorConfig`

| Field | Type | Required | Constraints / Description |
|---|---|---|---|
| `id` | `u8` | Yes | Unique sector ID (`1..=4`). |
| `code` | `string` | Yes | Short HUD code (e.g., `SEC-01`). |
| `name` | `string` | Yes | Display title of the sector. |
| `subtitle` | `string` | Yes | Secondary descriptive tagline. |
| `focus` | `string` | Yes | Curriculum topic focus summary. |
| `puzzle_count` | `u32` | Yes | Number of puzzles required to clear the sector (`>= 1`). |
| `time_limit_sec` | `u32 \| null` | Yes | Per-puzzle countdown limit in seconds, or `null` for untimed mode. |
| `accent_hex` | `string` | Yes | CSS `#RRGGBB` primary sector accent color for `cyber_ui`. |
| `accent_color` | `u32` | Yes | Packed `0xRRGGBB` integer accent color for `cyber_arena` lighting/materials. |
| `secondary_color` | `u32` | Yes | Packed `0xRRGGBB` secondary color for `cyber_arena` highlights. |
| `is_boss` | `bool` | Yes | Enables boss HP bar (`0..=100`) and boss arena presentation. |

### `PuzzleTemplate`

| Field | Type | Required | Constraints / Description |
|---|---|---|---|
| `id` | `string` | Yes | Globally unique puzzle ID within the campaign (used as key in `MasteryRecord`). |
| `sector_id` | `u8` | Yes | Must match its parent key in `puzzles` and exist in `sector_order`. |
| `category_label` | `string` | Yes | Short topic pill (e.g., `CALCULUS`, `TRIGONOMETRY`). |
| `prompt_label` | `string` | Yes | Action instruction displayed above the equation. |
| `equation_display` | `string` | Yes | Primary equation or question prompt text. |
| `secondary_line` | `string \| null` | No | Optional second line (conditions, domain constraints, or sub-expression). |
| `exam_ref` | `string \| null` | No | Optional exam paper reference (e.g., `Q4.2`). |
| `marks` | `u8 \| null` | No | Optional exam mark allocation. |
| `context_note` | `string \| null` | No | Optional problem context or rounding instruction. |
| `diagram_id` | `string \| null` | No | Optional SVG diagram identifier (must match a registered `ExamDiagramId`). |
| `answers` | `(string \| number)[]` | Yes | 1 value for single-answer puzzles, or 2 distinct values for dual-root puzzles. |
| `distractors` | `(string \| number)[]` | Yes | Incorrect choices. `answers.len() + distractors.len()` must be `>= 6`. |
| `hint_steps` | `string[]` | Yes | Non-empty ordered list of progressive worked hint steps. |

## Registered Built-In `ExamDiagramId` Values

- **Paper 1:** `p1-q4-hyperbola`, `p1-q5-parabola-exp`, `p1-q6-functions`, `p1-q9-cubic`, `p1-q10-optimization`, `p1-q11-venn`
- **Paper 2:** `p2-q1-stats`, `p2-q2-regression`, `p2-q3-analytical-triangle`, `p2-q4-analytical-circle`, `p2-q5-cartesian-trig`, `p2-q6-trig-graphs`, `p2-q7-3d-trig`, `p2-q8-circle-thm`, `p2-q8-circle-thm-2`, `p2-q9-proportion`, `p2-q10-circle-proof`, `p2-q11-circle-thm-1`, `p2-q11-circle-thm-2`

## Domain Validation Invariants

When loading a `CampaignPackV1`, `cyber_domain` rejects the pack with `DomainError::InvalidCampaignPack` if any of the following fail:

1. `schema_version != 1`.
2. `sector_order` is empty or contains duplicate sector IDs.
3. Any sector in `sector_order` is missing from `config.sectors` or `puzzles`.
4. Any puzzle ID is duplicated within a campaign.
5. Any puzzle has `answers.len()` outside `1..=2`, duplicate answer values, or `answers.len() + distractors.len() < 6`.
6. Any distractor matches an answer value (case-trimmed string / canonical numeric equality).
7. Any puzzle has an empty `hint_steps` list.
8. Any non-null `diagram_id` is not registered in the `ExamDiagramId` catalog.
