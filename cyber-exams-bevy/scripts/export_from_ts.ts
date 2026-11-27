import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { listCampaignPacks } from '../../src/game/campaignRegistry';
import {
  buildPuzzle,
  CAMPAIGN_ORDER,
  getAllSectorTemplates,
  getCampaignConfig,
  getSectorConfig,
  SECTOR_ORDER,
} from '../../src/game/mathEngine';
import {
  createInitialGameState,
  fireAtSlot,
  jumpToPuzzle,
  proceedToNextSector,
  startGameRun,
  tickTimer,
} from '../../src/game/gameState';
import type {
  AnswerValue,
  CampaignId,
  ExamDiagramId,
  GameEvent,
  GameState,
  RunStatsSnapshot,
  SectorId,
} from '../../src/game/types';
import { ExamDiagram } from '../../src/components/ExamDiagram';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BEVY_ROOT = path.resolve(__dirname, '..');
const TS_ROOT = path.resolve(BEVY_ROOT, '..');

const CAMPAIGNS_DIR = path.join(BEVY_ROOT, 'assets', 'campaigns');
const DIAGRAMS_DIR = path.join(BEVY_ROOT, 'assets', 'diagrams');
const FIXTURES_DIR = path.join(BEVY_ROOT, 'fixtures');

const ALL_DIAGRAM_IDS: ExamDiagramId[] = [
  'p1-q4-hyperbola',
  'p1-q5-parabola-exp',
  'p1-q6-functions',
  'p1-q9-cubic',
  'p1-q10-optimization',
  'p1-q11-venn',
  'p2-q1-stats',
  'p2-q2-regression',
  'p2-q3-analytical-triangle',
  'p2-q4-analytical-circle',
  'p2-q5-cartesian-trig',
  'p2-q6-trig-graphs',
  'p2-q7-3d-trig',
  'p2-q8-circle-thm',
  'p2-q8-circle-thm-2',
  'p2-q9-proportion',
  'p2-q10-circle-proof',
  'p2-q11-circle-thm-1',
  'p2-q11-circle-thm-2',
];

function colorIntToHex(color: number): string {
  return `#${(color >>> 0).toString(16).padStart(6, '0').toUpperCase()}`;
}

function normalizeHex(hex: string): string {
  return hex.startsWith('#') ? hex.toUpperCase() : `#${hex.toUpperCase()}`;
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function writeJson(filePath: string, data: unknown): void {
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function escapeXml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function decodeHtmlEntities(str: string): string {
  return str
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#x27;', "'")
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'");
}

function rgbaToHexAndAlpha(r: string, g: string, b: string, a: string): { hex: string; alpha: string } {
  const toByte = (v: string) => Math.max(0, Math.min(255, Math.round(Number(v)))).toString(16).padStart(2, '0');
  return {
    hex: `#${toByte(r)}${toByte(g)}${toByte(b)}`,
    alpha: String(Number(a)),
  };
}

/**
 * Converts CSS3 rgba(...) in fill/stroke attributes to pure SVG 1.1 hex + *-opacity
 * so strict SVG 1.1 / resvg rasterizers always render exact alpha transparency.
 */
function normalizeSvgColors(svg: string): string {
  return svg
    .replace(
      /\bfill="rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)"/g,
      (_m, r, g, b, a) => {
        const { hex, alpha } = rgbaToHexAndAlpha(r, g, b, a);
        return `fill="${hex}" fill-opacity="${alpha}"`;
      },
    )
    .replace(
      /\bstroke="rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)"/g,
      (_m, r, g, b, a) => {
        const { hex, alpha } = rgbaToHexAndAlpha(r, g, b, a);
        return `stroke="${hex}" stroke-opacity="${alpha}"`;
      },
    );
}

// ---------------------------------------------------------------------------
// 1. Campaign JSON Export
// ---------------------------------------------------------------------------

interface ExportedPuzzle {
  id: string;
  category_label: string;
  prompt_label: string;
  equation_display: string;
  secondary_line: string | null;
  exam_ref: string | null;
  marks: number | null;
  context_note: string | null;
  diagram_id: string | null;
  answers: AnswerValue[];
  distractors: AnswerValue[];
  hint_steps: string[];
}

interface ExportedSector {
  index: number;
  code: string;
  name: string;
  subtitle: string;
  focus: string;
  puzzle_count: number;
  time_limit_sec: number | null;
  accent_hex: string;
  secondary_hex: string;
  is_boss: boolean;
  puzzles: ExportedPuzzle[];
}

interface ExportedCampaign {
  schema_version: 1;
  id: CampaignId;
  code: string;
  name: string;
  short_name: string;
  subtitle: string;
  badge: string;
  aliases: string[];
  unlock_all_sectors: boolean;
  restore_integrity_between_sectors: boolean;
  sectors: ExportedSector[];
}

function exportCampaigns(): ExportedCampaign[] {
  ensureDir(CAMPAIGNS_DIR);
  const packs = listCampaignPacks();
  const packMap = new Map(packs.map((p) => [p.id, p]));

  const exported: ExportedCampaign[] = [];
  const manifestEntries: Array<{ id: CampaignId; aliases: string[]; path: string }> = [];

  for (const campaignId of CAMPAIGN_ORDER) {
    const pack = packMap.get(campaignId);
    if (!pack) {
      throw new Error(`Campaign pack not registered: ${campaignId}`);
    }
    const cfg = pack.config;
    const aliases = pack.aliases && pack.aliases.length > 0 ? [...pack.aliases] : [campaignId];

    const sectors: ExportedSector[] = pack.sectorOrder.map((sectorId) => {
      const s = cfg.sectors[sectorId];
      const templates = pack.puzzles[sectorId];
      return {
        index: s.id,
        code: s.code,
        name: s.name,
        subtitle: s.subtitle,
        focus: s.focus,
        puzzle_count: s.puzzleCount,
        time_limit_sec: s.timeLimitSec,
        accent_hex: normalizeHex(s.accentHex),
        secondary_hex: colorIntToHex(s.secondaryColor),
        is_boss: s.isBoss,
        puzzles: templates.map((t) => ({
          id: t.id,
          category_label: t.categoryLabel,
          prompt_label: t.promptLabel,
          equation_display: t.equationDisplay,
          secondary_line: t.secondaryLine ?? null,
          exam_ref: t.examRef ?? null,
          marks: t.marks ?? null,
          context_note: t.contextNote ?? null,
          diagram_id: t.diagramId ?? null,
          answers: [...t.answers],
          distractors: [...t.distractors],
          hint_steps: [...t.hintSteps],
        })),
      };
    });

    const campaignDoc: ExportedCampaign = {
      schema_version: 1,
      id: cfg.id,
      code: cfg.code,
      name: cfg.name,
      short_name: cfg.shortName,
      subtitle: cfg.subtitle,
      badge: cfg.badge,
      aliases,
      unlock_all_sectors: cfg.unlockAllSectors,
      restore_integrity_between_sectors: cfg.restoreIntegrityBetweenSectors,
      sectors,
    };

    const fileName = `${campaignId}.json`;
    writeJson(path.join(CAMPAIGNS_DIR, fileName), campaignDoc);
    manifestEntries.push({
      id: campaignId,
      aliases,
      path: `campaigns/${fileName}`,
    });
    exported.push(campaignDoc);
  }

  writeJson(path.join(CAMPAIGNS_DIR, 'manifest.json'), {
    schema_version: 1,
    campaigns: manifestEntries,
  });

  return exported;
}

// ---------------------------------------------------------------------------
// 2. SVG Blueprint Export (all 19 ExamDiagramId specs)
// ---------------------------------------------------------------------------

interface DiagramManifestEntry {
  id: ExamDiagramId;
  title: string;
  badge: string;
  caption: string;
  path: string;
}

function extractDiagramMetadataFromMarkup(id: ExamDiagramId, html: string): {
  title: string;
  badge: string;
  caption: string;
} {
  const badgeMatch = html.match(/<span\s[^>]*uppercase[^>]*>([^<]+)<\/span>/);
  const titleMatch = html.match(/<span\s[^>]*truncate[^>]*>([^<]+)<\/span>/);
  const captionMatch = html.match(/<p\s[^>]*>([^<]+)<\/p>/);
  if (!badgeMatch || !titleMatch || !captionMatch) {
    throw new Error(`Failed to extract metadata from ExamDiagram markup for ${id}`);
  }
  return {
    badge: decodeHtmlEntities(badgeMatch[1].trim()),
    title: decodeHtmlEntities(titleMatch[1].trim()),
    caption: decodeHtmlEntities(captionMatch[1].trim()),
  };
}

function wrapStandaloneSvg(viewBoxW: number, viewBoxH: number, innerBody: string): string {
  const width = Math.round(viewBoxW * 2);
  const height = Math.round(viewBoxH * 2);
  const bgRect = `<rect width="100%" height="100%" rx="10" fill="#07182A"/>`;

  let bodyWithBg: string;
  const defsCloseIdx = innerBody.indexOf('</defs>');
  if (defsCloseIdx !== -1) {
    const splitPos = defsCloseIdx + '</defs>'.length;
    bodyWithBg = `${innerBody.slice(0, splitPos)}${bgRect}${innerBody.slice(splitPos)}`;
  } else {
    bodyWithBg = `${bgRect}${innerBody}`;
  }

  const normalizedBody = normalizeSvgColors(bodyWithBg);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxW} ${viewBoxH}" width="${width}" height="${height}" font-family="DejaVu Sans, Liberation Sans, Segoe UI, Arial, sans-serif">`,
    normalizedBody,
    '</svg>',
    '',
  ].join('\n');
}

function buildP1Q11VennSvg(): string {
  // Pure SVG 1.1 vector rendering of the Contingency Table (N = 210)
  const inner = `
  <rect x="14" y="14" width="332" height="147" rx="8" fill="#020617" fill-opacity="0.82" stroke="#22d3ee" stroke-opacity="0.28" stroke-width="1.2"/>
  <!-- Header divider -->
  <line x1="22" y1="46" x2="338" y2="46" stroke="#22d3ee" stroke-opacity="0.32" stroke-width="1.2"/>
  <!-- Row dividers -->
  <line x1="22" y1="82" x2="338" y2="82" stroke="#1e293b" stroke-width="1"/>
  <line x1="22" y1="118" x2="338" y2="118" stroke="#1e293b" stroke-width="1"/>
  <!-- Total row highlight -->
  <rect x="16" y="119" width="328" height="40" rx="6" fill="#0f172a" fill-opacity="0.85"/>
  <!-- Header labels -->
  <text x="28" y="34" fill="#67e8f9" font-size="10" font-weight="700" letter-spacing="0.8">GENDER</text>
  <text x="142" y="34" text-anchor="middle" fill="#67e8f9" font-size="10" font-weight="700" letter-spacing="0.8">JUICE</text>
  <text x="234" y="34" text-anchor="middle" fill="#67e8f9" font-size="10" font-weight="700" letter-spacing="0.8">ENERGY DRINKS</text>
  <text x="312" y="34" text-anchor="middle" fill="#fcd34d" font-size="10" font-weight="700" letter-spacing="0.8">TOTAL</text>
  <!-- Females row -->
  <text x="28" y="68" fill="#cbd5e1" font-size="12" font-weight="600">Females</text>
  <text x="142" y="68" text-anchor="middle" fill="#fcd34d" font-size="13" font-weight="700" font-style="italic">a</text>
  <text x="234" y="68" text-anchor="middle" fill="#fcd34d" font-size="13" font-weight="700" font-style="italic">b</text>
  <text x="312" y="68" text-anchor="middle" fill="#fcd34d" font-size="13" font-weight="700" font-style="italic">c</text>
  <!-- Males row -->
  <text x="28" y="104" fill="#cbd5e1" font-size="12" font-weight="600">Males</text>
  <text x="142" y="104" text-anchor="middle" fill="#a5f3fc" font-size="12.5" font-weight="600">36</text>
  <text x="234" y="104" text-anchor="middle" fill="#a5f3fc" font-size="12.5" font-weight="600">54</text>
  <text x="312" y="104" text-anchor="middle" fill="#6ee7b7" font-size="12.5" font-weight="700">90</text>
  <!-- Total row -->
  <text x="28" y="143" fill="#fcd34d" font-size="12" font-weight="700">Total</text>
  <text x="142" y="143" text-anchor="middle" fill="#fcd34d" font-size="13" font-weight="700" font-style="italic">e</text>
  <text x="234" y="143" text-anchor="middle" fill="#fcd34d" font-size="13" font-weight="700" font-style="italic">d</text>
  <text x="312" y="143" text-anchor="middle" fill="#6ee7b7" font-size="13" font-weight="700">210</text>
`;
  return wrapStandaloneSvg(360, 175, inner.trim());
}

function buildP2Q1StatsSvg(renderedScatterInner: string): string {
  const cars: [number, number][] = [
    [2, 293],
    [3, 265],
    [3, 256],
    [4, 219],
    [4, 241],
    [4, 246],
    [6, 226],
    [6, 176],
    [7, 154],
    [7, 180],
    [8, 148],
  ];

  const colStart = 66;
  const colStep = 25.5;
  const xCells = cars
    .map(
      ([age], i) =>
        `<text x="${(colStart + i * colStep + colStep / 2).toFixed(1)}" y="31" text-anchor="middle" fill="#67e8f9" font-size="9.5" font-weight="700">${age}</text>`,
    )
    .join('\n  ');
  const yCells = cars
    .map(
      ([, priceK], i) =>
        `<text x="${(colStart + i * colStep + colStep / 2).toFixed(1)}" y="55" text-anchor="middle" fill="#fde68a" font-size="9" font-weight="600">${priceK}</text>`,
    )
    .join('\n  ');

  const inner = `
  <!-- Data table -->
  <rect x="10" y="10" width="340" height="58" rx="6" fill="#020617" fill-opacity="0.86" stroke="#22d3ee" stroke-opacity="0.28" stroke-width="1.1"/>
  <line x1="16" y1="39" x2="344" y2="39" stroke="#1e293b" stroke-width="1"/>
  <text x="18" y="31" fill="#67e8f9" font-size="9.5" font-weight="700">Age x</text>
  <text x="18" y="55" fill="#fcd34d" font-size="9.5" font-weight="700">y (R&apos;k)</text>
  ${xCells}
  ${yCells}
  <!-- Scatter plot from ExamDiagram.tsx -->
  <g transform="translate(0, 74)">
    ${renderedScatterInner}
  </g>
`;
  return wrapStandaloneSvg(360, 215, inner.trim());
}

function buildP2Q2RegressionSvg(): string {
  const rows: [string, number][] = [
    ['0 < t ≤ 20', 16],
    ['0 < t ≤ 40', 40],
    ['0 < t ≤ 60', 59],
    ['0 < t ≤ 80', 67],
    ['0 < t ≤ 100', 70],
  ];

  const rowMarkup = rows
    .map(([interval, cf], idx) => {
      const y = 69 + idx * 27;
      const divider =
        idx > 0
          ? `<line x1="22" y1="${y - 18}" x2="338" y2="${y - 18}" stroke="#1e293b" stroke-width="1"/>`
          : '';
      return `${divider}
  <text x="30" y="${y}" fill="#cbd5e1" font-size="11.5" font-weight="600">${escapeXml(interval)}</text>
  <text x="330" y="${y}" text-anchor="end" fill="#fcd34d" font-size="12" font-weight="700">${cf}</text>`;
    })
    .join('\n  ');

  const inner = `
  <rect x="14" y="14" width="332" height="177" rx="8" fill="#020617" fill-opacity="0.82" stroke="#22d3ee" stroke-opacity="0.28" stroke-width="1.2"/>
  <line x1="22" y1="46" x2="338" y2="46" stroke="#22d3ee" stroke-opacity="0.32" stroke-width="1.2"/>
  <text x="30" y="34" fill="#67e8f9" font-size="10" font-weight="700" letter-spacing="0.6">WAITING TIME (MIN)</text>
  <text x="330" y="34" text-anchor="end" fill="#67e8f9" font-size="10" font-weight="700" letter-spacing="0.6">CUMULATIVE FREQUENCY</text>
  ${rowMarkup}
`;
  return wrapStandaloneSvg(360, 205, inner.trim());
}

function exportDiagrams(): Record<ExamDiagramId, DiagramManifestEntry> {
  ensureDir(DIAGRAMS_DIR);
  const manifest = {} as Record<ExamDiagramId, DiagramManifestEntry>;

  for (const diagramId of ALL_DIAGRAM_IDS) {
    const html = renderToStaticMarkup(React.createElement(ExamDiagram, { diagramId }));
    if (!html) {
      throw new Error(`ExamDiagram rendered empty markup for ${diagramId}`);
    }
    const meta = extractDiagramMetadataFromMarkup(diagramId, html);

    let standaloneSvg: string;

    if (diagramId === 'p1-q11-venn') {
      standaloneSvg = buildP1Q11VennSvg();
    } else if (diagramId === 'p2-q2-regression') {
      standaloneSvg = buildP2Q2RegressionSvg();
    } else if (diagramId === 'p2-q1-stats') {
      const svgMatch = html.match(/<svg\s+viewBox="0 0 (\d+) (\d+)"[^>]*>([\s\S]*?)<\/svg>/);
      if (!svgMatch) {
        throw new Error(`Expected scatter plot <svg> inside ${diagramId}`);
      }
      standaloneSvg = buildP2Q1StatsSvg(svgMatch[3]);
    } else {
      const svgMatch = html.match(/<svg\s+viewBox="0 0 (\d+) (\d+)"[^>]*>([\s\S]*?)<\/svg>/);
      if (!svgMatch) {
        throw new Error(`Expected <svg viewBox="..."> in rendered output for ${diagramId}`);
      }
      const vbW = Number(svgMatch[1]);
      const vbH = Number(svgMatch[2]);
      const inner = svgMatch[3];
      standaloneSvg = wrapStandaloneSvg(vbW, vbH, inner);
    }

    const svgFileName = `${diagramId}.svg`;
    fs.writeFileSync(path.join(DIAGRAMS_DIR, svgFileName), standaloneSvg, 'utf8');

    manifest[diagramId] = {
      id: diagramId,
      title: meta.title,
      badge: meta.badge,
      caption: meta.caption,
      path: `diagrams/${svgFileName}`,
    };
  }

  writeJson(path.join(DIAGRAMS_DIR, 'manifest.json'), manifest);
  return manifest;
}

// ---------------------------------------------------------------------------
// 3. Golden Behavioral Replay Fixtures
// ---------------------------------------------------------------------------

function computeCampaignSeedHash(campaignId: CampaignId): number {
  if (campaignId === 'classic') return 0;
  let hash = 0;
  for (let i = 0; i < campaignId.length; i++) {
    hash = (hash * 31 + campaignId.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function buildRawCandidateValues(
  campaignId: CampaignId,
  sectorId: SectorId,
  indexInSector: number,
): { puzzleId: string; rawValues: AnswerValue[] } {
  const templates = getAllSectorTemplates(campaignId)[sectorId];
  const template = templates[indexInSector % templates.length];
  const seenKeys = new Set<string>(template.answers.map((v) => String(v)));
  const rawValues: AnswerValue[] = [...template.answers];
  for (const d of template.distractors) {
    if (rawValues.length >= 6) break;
    const key = String(d);
    if (!seenKeys.has(key) && !rawValues.includes(d)) {
      seenKeys.add(key);
      rawValues.push(d);
    }
  }
  let fallback = 1;
  while (rawValues.length < 6) {
    const key = String(fallback);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      rawValues.push(fallback);
    }
    fallback++;
  }
  return { puzzleId: template.id, rawValues };
}

function serializeEndSnapshot(snap: RunStatsSnapshot | null) {
  if (!snap) return null;
  return {
    campaign_id: snap.campaignId,
    campaign_name: snap.campaignName,
    score: snap.score,
    best_score: snap.bestScore,
    sector_reached: snap.sectorReached,
    sector_name: snap.sectorName,
    equations_solved: snap.equationsSolved,
    total_attempts: snap.totalAttempts,
    correct_hits: snap.correctHits,
    accuracy: snap.accuracy,
    max_combo: snap.maxCombo,
    integrity_remaining: snap.integrityRemaining,
    max_integrity: snap.maxIntegrity,
    elapsed_sec: snap.elapsedSec,
    boss_hp_remaining: snap.bossHpRemaining,
    hints_used: snap.hintsUsed,
  };
}

function serializeEvent(ev: GameEvent): Record<string, unknown> {
  switch (ev.type) {
    case 'shot_fired':
      return { type: 'shot_fired', slot_index: ev.slotIndex };
    case 'root_locked':
      return { type: 'root_locked', slot_index: ev.slotIndex, combo: ev.combo };
    case 'puzzle_solved':
      return {
        type: 'puzzle_solved',
        slot_index: ev.slotIndex,
        combo: ev.combo,
        puzzle_id: ev.puzzleId,
        mastery: ev.mastery,
      };
    case 'sector_cleared':
      return {
        type: 'sector_cleared',
        slot_index: ev.slotIndex,
        puzzle_id: ev.puzzleId,
        mastery: ev.mastery,
      };
    case 'victory':
      return {
        type: 'victory',
        slot_index: ev.slotIndex,
        puzzle_id: ev.puzzleId,
        mastery: ev.mastery,
      };
    case 'wrong_hit':
      return {
        type: 'wrong_hit',
        slot_index: ev.slotIndex,
        puzzle_id: ev.puzzleId,
        is_game_over: ev.isGameOver,
      };
    case 'timeout':
      return { type: 'timeout', is_game_over: ev.isGameOver };
    case 'surge_tick':
      return { type: 'surge_tick', seconds_left: ev.secondsLeft };
  }
}

function snapshotState(state: GameState) {
  return {
    campaign_id: state.campaignId,
    timer_enabled: state.timerEnabled,
    phase: state.phase,
    sector_id: state.sectorId,
    highest_unlocked_sector: state.highestUnlockedSector,
    puzzle_index_in_sector: state.puzzleIndexInSector,
    puzzle_id: state.puzzle.id,
    option_values: state.puzzle.options.map((o) => o.value),
    option_labels: state.puzzle.options.map((o) => o.label),
    option_is_answer: state.puzzle.options.map((o) => o.isAnswer),
    node_statuses: [...state.nodeStatuses],
    locked_values: [...state.lockedValues],
    score: state.score,
    best_score: state.bestScore,
    combo: state.combo,
    max_combo: state.maxCombo,
    integrity: state.integrity,
    max_integrity: state.maxIntegrity,
    equations_solved: state.equationsSolved,
    correct_hits: state.correctHits,
    total_attempts: state.totalAttempts,
    time_remaining_sec: state.timeRemainingSec,
    time_limit_sec: state.timeLimitSec,
    boss_hp: state.bossHp,
    hint_open: state.hintOpen,
    hint_step_index: state.hintStepIndex,
    hints_used: state.hintsUsed,
    elapsed_sec: Number(state.elapsedSec.toFixed(6)),
    end_snapshot: serializeEndSnapshot(state.endSnapshot),
  };
}

function buildGoldenReplays() {
  // A. Deterministic seededOrder / buildPuzzle test vectors
  const vectorSpecs: Array<[CampaignId, SectorId, number, number]> = [
    ['classic', 1, 0, 0],
    ['classic', 1, 1, 1],
    ['classic', 2, 0, 0],
    ['classic', 2, 2, 5],
    ['classic', 3, 0, 3],
    ['classic', 4, 0, 0],
    ['classic', 4, 3, 12],
    ['nsc-2025-p1', 1, 0, 0],
    ['nsc-2025-p1', 1, 1, 1],
    ['nsc-2025-p1', 2, 3, 7],
    ['nsc-2025-p1', 4, 8, 12],
    ['nsc-2025-p2', 1, 0, 0],
    ['nsc-2025-p2', 2, 4, 2],
    ['nsc-2025-p2', 3, 5, 8],
    ['nsc-2025-p2', 4, 0, 4],
  ];

  const seeded_order_vectors = vectorSpecs.map(([campaignId, sectorId, indexInSector, seedOffset]) => {
    const hash = computeCampaignSeedHash(campaignId);
    const computedSeed = (sectorId * 97 + indexInSector * 31 + seedOffset * 13 + hash + 7) >>> 0;
    const { puzzleId, rawValues } = buildRawCandidateValues(campaignId, sectorId, indexInSector);
    const puzzle = buildPuzzle(sectorId, indexInSector, seedOffset, campaignId);
    return {
      campaign_id: campaignId,
      sector_id: sectorId,
      index_in_sector: indexInSector,
      seed_offset: seedOffset,
      campaign_seed_hash: hash,
      computed_seed: computedSeed,
      puzzle_id: puzzleId,
      input_values: rawValues,
      ordered_values: puzzle.options.map((o) => o.value),
      ordered_labels: puzzle.options.map((o) => o.label),
      is_answer_flags: puzzle.options.map((o) => o.isAnswer),
    };
  });

  // B. classic_sector1_clear
  const classic_sector1_clear = (() => {
    let state = createInitialGameState({ autostart: true });
    const initial = snapshotState(state);
    const steps: Array<Record<string, unknown>> = [];
    for (let i = 0; i < 3; i++) {
      const slotIndex = state.puzzle.options.findIndex((o) => o.isAnswer);
      const outcome = fireAtSlot(state, slotIndex);
      state = outcome.state;
      steps.push({
        action: { type: 'fire_at_slot', slot_index: slotIndex },
        result: outcome.result,
        score_delta: outcome.scoreDelta,
        events: outcome.events.map(serializeEvent),
        after: snapshotState(state),
      });
    }
    state = proceedToNextSector(state);
    steps.push({
      action: { type: 'proceed_to_next_sector' },
      after: snapshotState(state),
    });
    return {
      init: { campaign_id: 'classic', autostart: true, start_sector: 1, highest_unlocked_sector: 1, timer_enabled: true },
      initial,
      steps,
    };
  })();

  // C. classic_sector2_dual_root
  const classic_sector2_dual_root = (() => {
    let state = createInitialGameState({ autostart: true, highestUnlockedSector: 2 });
    state = startGameRun(state, 2);
    const initial = snapshotState(state);
    const rootSlots = state.puzzle.options
      .map((o, idx) => (o.isAnswer ? idx : -1))
      .filter((idx) => idx >= 0);

    const steps: Array<Record<string, unknown>> = [];

    // 1. Lock first root
    const first = fireAtSlot(state, rootSlots[0]);
    state = first.state;
    steps.push({
      action: { type: 'fire_at_slot', slot_index: rootSlots[0] },
      result: first.result,
      score_delta: first.scoreDelta,
      events: first.events.map(serializeEvent),
      after: snapshotState(state),
    });

    // 2. Repeat same locked slot -> ignored
    const repeat = fireAtSlot(state, rootSlots[0]);
    state = repeat.state;
    steps.push({
      action: { type: 'fire_at_slot', slot_index: rootSlots[0] },
      result: repeat.result,
      score_delta: repeat.scoreDelta,
      events: repeat.events.map(serializeEvent),
      after: snapshotState(state),
    });

    // 3. Lock second root -> puzzle_solved
    const second = fireAtSlot(state, rootSlots[1]);
    state = second.state;
    steps.push({
      action: { type: 'fire_at_slot', slot_index: rootSlots[1] },
      result: second.result,
      score_delta: second.scoreDelta,
      events: second.events.map(serializeEvent),
      after: snapshotState(state),
    });

    return {
      init: { campaign_id: 'classic', autostart: true, start_sector: 2, highest_unlocked_sector: 2, timer_enabled: true },
      initial,
      steps,
    };
  })();

  // D. classic_wrong_hit_gameover
  const classic_wrong_hit_gameover = (() => {
    let state = createInitialGameState({ autostart: true });
    const initial = snapshotState(state);
    const steps: Array<Record<string, unknown>> = [];

    while (state.phase === 'playing') {
      const wrongSlot = state.puzzle.options.findIndex(
        (o, idx) => !o.isAnswer && state.nodeStatuses[idx] === 'idle',
      );
      const outcome = fireAtSlot(state, wrongSlot);
      state = outcome.state;
      steps.push({
        action: { type: 'fire_at_slot', slot_index: wrongSlot },
        result: outcome.result,
        score_delta: outcome.scoreDelta,
        events: outcome.events.map(serializeEvent),
        after: snapshotState(state),
      });
    }

    return {
      init: { campaign_id: 'classic', autostart: true, start_sector: 1, highest_unlocked_sector: 1, timer_enabled: true },
      initial,
      steps,
    };
  })();

  // E. classic_sector3_surge_timeout
  const classic_sector3_surge_timeout = (() => {
    let state = createInitialGameState({ autostart: true, highestUnlockedSector: 3 });
    state = startGameRun(state, 3);
    const initial = snapshotState(state);
    const tickDts = [21.5, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.6];
    const steps: Array<Record<string, unknown>> = [];

    for (const dt of tickDts) {
      const outcome = tickTimer(state, dt);
      state = outcome.state;
      steps.push({
        action: { type: 'tick_timer', dt_sec: dt },
        timed_out: outcome.timedOut,
        events: outcome.events.map(serializeEvent),
        after: snapshotState(state),
      });
    }

    return {
      init: { campaign_id: 'classic', autostart: true, start_sector: 3, highest_unlocked_sector: 3, timer_enabled: true },
      initial,
      steps,
    };
  })();

  // F. classic_sector4_boss_victory
  const classic_sector4_boss_victory = (() => {
    let state = createInitialGameState({ autostart: true, highestUnlockedSector: 4 });
    state = startGameRun(state, 4);
    const initial = snapshotState(state);
    const steps: Array<Record<string, unknown>> = [];

    for (let i = 0; i < 4; i++) {
      const slotIndex = state.puzzle.options.findIndex((o) => o.isAnswer);
      const outcome = fireAtSlot(state, slotIndex);
      state = outcome.state;
      steps.push({
        action: { type: 'fire_at_slot', slot_index: slotIndex },
        result: outcome.result,
        score_delta: outcome.scoreDelta,
        events: outcome.events.map(serializeEvent),
        after: snapshotState(state),
      });
    }

    return {
      init: { campaign_id: 'classic', autostart: true, start_sector: 4, highest_unlocked_sector: 4, timer_enabled: true },
      initial,
      steps,
    };
  })();

  // G. nsc_p1_and_p2_totals + jumpToPuzzle rules
  const nsc_p1_and_p2_totals = (() => {
    const summarizeCampaign = (campaignId: CampaignId) => {
      const cfg = getCampaignConfig(campaignId);
      const templates = getAllSectorTemplates(campaignId);
      const sectorSummaries = SECTOR_ORDER.map((sid) => {
        const list = templates[sid];
        return {
          sector_id: sid,
          puzzle_count: getSectorConfig(sid, campaignId).puzzleCount,
          template_count: list.length,
          marks: list.reduce((sum, t) => sum + (t.marks ?? 0), 0),
        };
      });
      return {
        campaign_id: campaignId,
        unlock_all_sectors: cfg.unlockAllSectors,
        restore_integrity_between_sectors: cfg.restoreIntegrityBetweenSectors,
        total_tasks: sectorSummaries.reduce((sum, s) => sum + s.template_count, 0),
        total_marks: sectorSummaries.reduce((sum, s) => sum + s.marks, 0),
        sectors: sectorSummaries,
      };
    };

    // Jump cases
    const p1Init = createInitialGameState({ campaignId: 'nsc-2025-p1', autostart: true });
    const p1Jumped = jumpToPuzzle(p1Init, 4, 8);

    const p2Init = createInitialGameState({ campaignId: 'nsc-2025-p2', autostart: true });
    const p2Jumped = jumpToPuzzle(p2Init, 3, 5);

    const classicLockedInit = createInitialGameState({ campaignId: 'classic', autostart: true });
    const classicLockedJumped = jumpToPuzzle(classicLockedInit, 3, 0);

    const classicClampInit = createInitialGameState({
      campaignId: 'classic',
      autostart: true,
      highestUnlockedSector: 2,
    });
    const classicClamped = jumpToPuzzle(classicClampInit, 2, 99);

    return {
      campaigns: {
        'nsc-2025-p1': summarizeCampaign('nsc-2025-p1'),
        'nsc-2025-p2': summarizeCampaign('nsc-2025-p2'),
      },
      jump_to_puzzle_cases: [
        {
          name: 'p1_jump_sector4_index8',
          campaign_id: 'nsc-2025-p1',
          highest_unlocked_sector: 4,
          target_sector: 4,
          target_puzzle_index: 8,
          allowed: true,
          after: snapshotState(p1Jumped),
        },
        {
          name: 'p2_jump_sector3_index5',
          campaign_id: 'nsc-2025-p2',
          highest_unlocked_sector: 4,
          target_sector: 3,
          target_puzzle_index: 5,
          allowed: true,
          after: snapshotState(p2Jumped),
        },
        {
          name: 'classic_jump_locked_sector3_blocked',
          campaign_id: 'classic',
          highest_unlocked_sector: 1,
          target_sector: 3,
          target_puzzle_index: 0,
          allowed: false,
          after: snapshotState(classicLockedJumped),
        },
        {
          name: 'classic_jump_sector2_out_of_bounds_clamped',
          campaign_id: 'classic',
          highest_unlocked_sector: 2,
          target_sector: 2,
          target_puzzle_index: 99,
          allowed: true,
          after: snapshotState(classicClamped),
        },
      ],
    };
  })();

  const golden = {
    schema_version: 1,
    seeded_order_vectors,
    replays: {
      classic_sector1_clear,
      classic_sector2_dual_root,
      classic_wrong_hit_gameover,
      classic_sector3_surge_timeout,
      classic_sector4_boss_victory,
      nsc_p1_and_p2_totals,
    },
  };

  ensureDir(FIXTURES_DIR);
  writeJson(path.join(FIXTURES_DIR, 'golden_replays.json'), golden);
  return golden;
}

// ---------------------------------------------------------------------------
// 4. Verification Suite
// ---------------------------------------------------------------------------

const FORBIDDEN_REACT_SVG_ATTRS = [
  'strokeWidth',
  'strokeDasharray',
  'strokeLinecap',
  'strokeLinejoin',
  'strokeOpacity',
  'fillOpacity',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'fontFamily',
  'textAnchor',
  'dominantBaseline',
  'alignmentBaseline',
  'letterSpacing',
  'className',
  'tabIndex',
  'onClick',
];

function validateWellFormedXml(svgContent: string, fileLabel: string): void {
  // Strip XML declaration and comments
  const stripped = svgContent
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // Check forbidden React camelCase attributes
  for (const badAttr of FORBIDDEN_REACT_SVG_ATTRS) {
    const re = new RegExp(`\\b${badAttr}\\s*=`, 'g');
    if (re.test(stripped)) {
      throw new Error(`${fileLabel}: found React camelCase attribute "${badAttr}"`);
    }
  }

  // Check unescaped ampersands
  if (/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(stripped)) {
    throw new Error(`${fileLabel}: contains unescaped "&" entity`);
  }

  // Check required root SVG attributes and dark navy background rect
  if (!/<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(stripped)) {
    throw new Error(`${fileLabel}: missing xmlns="http://www.w3.org/2000/svg"`);
  }
  if (!/<svg\b[^>]*width="\d+"/.test(stripped) || !/<svg\b[^>]*height="\d+"/.test(stripped)) {
    throw new Error(`${fileLabel}: missing explicit numeric width/height attributes`);
  }
  if (!/<svg\b[^>]*viewBox="0 0 \d+ \d+"/.test(stripped)) {
    throw new Error(`${fileLabel}: missing viewBox attribute`);
  }
  if (!stripped.includes('<rect width="100%" height="100%" rx="10" fill="#07182A"/>')) {
    throw new Error(`${fileLabel}: missing #07182A navy background rect`);
  }

  // Balanced XML tag stack check + attribute syntax check
  const tagRe = /<\/?([a-zA-Z_][\w:.-]*)((?:\s+[a-zA-Z_][\w:.-]*="[^"]*")*)\s*(\/?)>/g;
  const stack: string[] = [];
  let cursor = 0;

  // Verify every `<...>` token is matched cleanly by tagRe
  const rawAngleRe = /<[^>]+>/g;
  let rawMatch: RegExpExecArray | null;
  while ((rawMatch = rawAngleRe.exec(stripped)) !== null) {
    const token = rawMatch[0];
    tagRe.lastIndex = 0;
    const parsed = tagRe.exec(token);
    if (!parsed || parsed[0] !== token) {
      throw new Error(`${fileLabel}: malformed XML tag token: ${token}`);
    }
    const isClosing = token.startsWith('</');
    const isSelfClosing = parsed[3] === '/';
    const tagName = parsed[1];

    if (isClosing) {
      const top = stack.pop();
      if (top !== tagName) {
        throw new Error(`${fileLabel}: mismatched closing tag </${tagName}> (expected </${top ?? 'NONE'}>)`);
      }
    } else if (!isSelfClosing) {
      stack.push(tagName);
    }
    cursor = rawMatch.index + token.length;
  }

  if (cursor === 0 || stack.length !== 0) {
    throw new Error(`${fileLabel}: unbalanced XML tags remaining on stack: [${stack.join(', ')}]`);
  }
}

function verifyAllOutputs(): void {
  // 1. Parse and verify campaign manifest & campaign JSONs
  const campaignManifest = JSON.parse(
    fs.readFileSync(path.join(CAMPAIGNS_DIR, 'manifest.json'), 'utf8'),
  ) as { schema_version: number; campaigns: Array<{ id: string; aliases: string[]; path: string }> };

  if (campaignManifest.schema_version !== 1 || campaignManifest.campaigns.length !== 3) {
    throw new Error('Campaign manifest must have schema_version=1 and 3 campaigns');
  }

  const referencedDiagramIds = new Set<string>();
  const summaryCounts: Record<string, { sectors: number; tasks: number; marks: number }> = {};

  for (const entry of campaignManifest.campaigns) {
    const filePath = path.join(BEVY_ROOT, 'assets', entry.path);
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8')) as ExportedCampaign;
    if (data.schema_version !== 1) {
      throw new Error(`${entry.id}: invalid schema_version`);
    }
    if (!Array.isArray(data.sectors) || data.sectors.length === 0) {
      throw new Error(`${entry.id}: sectors must be a non-empty array`);
    }
    let tasks = 0;
    let marks = 0;
    for (const sector of data.sectors) {
      if (!/^#[0-9A-F]{6}$/.test(sector.accent_hex)) {
        throw new Error(`${entry.id} sector ${sector.index}: invalid accent_hex ${sector.accent_hex}`);
      }
      if (!/^#[0-9A-F]{6}$/.test(sector.secondary_hex)) {
        throw new Error(`${entry.id} sector ${sector.index}: invalid secondary_hex ${sector.secondary_hex}`);
      }
      for (const p of sector.puzzles) {
        tasks += 1;
        marks += p.marks ?? 0;
        for (const v of [...p.answers, ...p.distractors]) {
          if (typeof v !== 'number' && typeof v !== 'string') {
            throw new Error(`${entry.id} puzzle ${p.id}: answer/distractor must be plain number or string`);
          }
        }
        if (p.diagram_id) {
          referencedDiagramIds.add(p.diagram_id);
        }
      }
    }
    summaryCounts[entry.id] = { sectors: data.sectors.length, tasks, marks };
  }

  if (summaryCounts['classic']?.tasks !== 16 || summaryCounts['classic']?.sectors !== 4) {
    throw new Error(`Classic expected 16 templates across 4 sectors, got ${JSON.stringify(summaryCounts['classic'])}`);
  }
  if (summaryCounts['nsc-2025-p1']?.tasks !== 49 || summaryCounts['nsc-2025-p1']?.marks !== 150) {
    throw new Error(`P1 expected 49 tasks / 150 marks, got ${JSON.stringify(summaryCounts['nsc-2025-p1'])}`);
  }
  if (summaryCounts['nsc-2025-p2']?.tasks !== 54 || summaryCounts['nsc-2025-p2']?.marks !== 150) {
    throw new Error(`P2 expected 54 tasks / 150 marks, got ${JSON.stringify(summaryCounts['nsc-2025-p2'])}`);
  }

  // 2. Verify diagram manifest & every SVG file
  const diagramManifest = JSON.parse(
    fs.readFileSync(path.join(DIAGRAMS_DIR, 'manifest.json'), 'utf8'),
  ) as Record<string, DiagramManifestEntry>;

  const manifestKeys = Object.keys(diagramManifest);
  if (manifestKeys.length !== 19) {
    throw new Error(`Expected 19 diagrams in manifest, got ${manifestKeys.length}`);
  }

  for (const id of ALL_DIAGRAM_IDS) {
    const entry = diagramManifest[id];
    if (!entry) {
      throw new Error(`Missing diagram manifest entry for ${id}`);
    }
    for (const [field, val] of [
      ['title', entry.title],
      ['badge', entry.badge],
      ['caption', entry.caption],
    ] as const) {
      if (!val || val.includes('<') || val.includes('>')) {
        throw new Error(`Invalid diagram metadata ${id}.${field}: ${val}`);
      }
    }
    const svgPath = path.join(BEVY_ROOT, 'assets', entry.path);
    if (!fs.existsSync(svgPath)) {
      throw new Error(`Missing SVG file on disk: ${svgPath}`);
    }
    const svgContent = fs.readFileSync(svgPath, 'utf8');
    validateWellFormedXml(svgContent, entry.path);
  }

  for (const refId of referencedDiagramIds) {
    if (!diagramManifest[refId]) {
      throw new Error(`Campaign JSON references unknown diagram_id: ${refId}`);
    }
  }

  // 3. Verify golden_replays.json parses and meets all assertions
  const golden = JSON.parse(
    fs.readFileSync(path.join(FIXTURES_DIR, 'golden_replays.json'), 'utf8'),
  );
  if (golden.schema_version !== 1) {
    throw new Error('golden_replays.json: invalid schema_version');
  }
  if (!Array.isArray(golden.seeded_order_vectors) || golden.seeded_order_vectors.length < 10) {
    throw new Error('golden_replays.json: insufficient seeded_order_vectors');
  }

  const r = golden.replays;
  // classic_sector1_clear
  const s1ClearStep = r.classic_sector1_clear.steps[2];
  if (s1ClearStep.result !== 'sector_cleared' || s1ClearStep.after.phase !== 'sector_clear' || s1ClearStep.after.highest_unlocked_sector !== 2) {
    throw new Error('golden_replays: classic_sector1_clear verification failed');
  }
  // classic_sector2_dual_root
  if (
    r.classic_sector2_dual_root.steps[0].result !== 'root_locked' ||
    r.classic_sector2_dual_root.steps[0].after.puzzle_index_in_sector !== 0 ||
    r.classic_sector2_dual_root.steps[1].result !== 'ignored' ||
    r.classic_sector2_dual_root.steps[2].result !== 'puzzle_solved' ||
    r.classic_sector2_dual_root.steps[2].after.puzzle_index_in_sector !== 1
  ) {
    throw new Error('golden_replays: classic_sector2_dual_root verification failed');
  }
  // classic_wrong_hit_gameover
  const goSteps = r.classic_wrong_hit_gameover.steps;
  const lastGo = goSteps[goSteps.length - 1];
  if (goSteps.length !== 5 || lastGo.result !== 'gameover' || lastGo.after.integrity !== 0 || lastGo.after.end_snapshot.accuracy !== 0) {
    throw new Error('golden_replays: classic_wrong_hit_gameover verification failed');
  }
  // classic_sector3_surge_timeout
  const tSteps = r.classic_sector3_surge_timeout.steps;
  const surgeTicks = tSteps.flatMap((s: { events: Array<{ type: string }> }) =>
    s.events.filter((e) => e.type === 'surge_tick'),
  );
  const lastTick = tSteps[tSteps.length - 1];
  if (surgeTicks.length !== 6 || !lastTick.timed_out || lastTick.after.integrity !== 4) {
    throw new Error('golden_replays: classic_sector3_surge_timeout verification failed');
  }
  // classic_sector4_boss_victory
  const bossSteps = r.classic_sector4_boss_victory.steps;
  const bossHps = bossSteps.map((s: { after: { boss_hp: number } }) => s.after.boss_hp);
  if (JSON.stringify(bossHps) !== '[75,50,25,0]' || bossSteps[3].result !== 'victory') {
    throw new Error(`golden_replays: classic_sector4_boss_victory failed, bossHps=${JSON.stringify(bossHps)}`);
  }
  // nsc totals
  if (
    r.nsc_p1_and_p2_totals.campaigns['nsc-2025-p1'].total_tasks !== 49 ||
    r.nsc_p1_and_p2_totals.campaigns['nsc-2025-p1'].total_marks !== 150 ||
    r.nsc_p1_and_p2_totals.campaigns['nsc-2025-p2'].total_tasks !== 54 ||
    r.nsc_p1_and_p2_totals.campaigns['nsc-2025-p2'].total_marks !== 150
  ) {
    throw new Error('golden_replays: nsc_p1_and_p2_totals verification failed');
  }

  console.log('=== Export & Verification Summary ===');
  console.log(`Source TS root: ${TS_ROOT}`);
  console.log(`Target Bevy root: ${BEVY_ROOT}`);
  console.log('Campaigns:', JSON.stringify(summaryCounts));
  console.log(`Diagrams exported & XML-validated: ${manifestKeys.length} (${referencedDiagramIds.size} referenced in campaigns)`);
  console.log(`Golden replay scenarios: ${Object.keys(r).length}, seededOrder vectors: ${golden.seeded_order_vectors.length}`);
  console.log('ALL CHECKS PASSED!');
}

function main(): void {
  exportCampaigns();
  exportDiagrams();
  buildGoldenReplays();
  verifyAllOutputs();
}

main();
