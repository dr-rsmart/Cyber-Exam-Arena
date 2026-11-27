import { registerCampaign } from './campaignRegistry';
import { NSC_2025_P1_CAMPAIGN, NSC_2025_P1_PUZZLES } from './exams/nscNov2025P1';
import { NSC_2025_P2_CAMPAIGN, NSC_2025_P2_PUZZLES } from './exams/nscNov2025P2';
import type {
  AnswerValue,
  CampaignConfig,
  CampaignId,
  MathOption,
  MathPuzzle,
  PuzzleTemplate,
  SectorConfig,
  SectorId,
} from './types';

export const SECTORS: Record<SectorId, SectorConfig> = {
  1: {
    id: 1,
    code: 'SECTOR 01',
    name: 'Linear Foundations',
    subtitle: 'Isolate the variable to synchronize the district relay.',
    focus: 'Linear Equations',
    puzzleCount: 3,
    timeLimitSec: null,
    accentHex: '#3DC5BD',
    accentColor: 0x3dc5bd,
    secondaryColor: 0xb09555,
    isBoss: false,
  },
  2: {
    id: 2,
    code: 'SECTOR 02',
    name: 'The Quadratic Gate',
    subtitle: 'Factor the parabola and lock both harmonic roots to open the gate.',
    focus: 'Dual-Root Quadratics',
    puzzleCount: 3,
    timeLimitSec: null,
    accentHex: '#3DC5BD',
    accentColor: 0x3dc5bd,
    secondaryColor: 0xb09555,
    isBoss: false,
  },
  3: {
    id: 3,
    code: 'SECTOR 03',
    name: 'Exponential & Function Surge',
    subtitle: 'Stabilize logarithmic and exponential pulses before the timer surges.',
    focus: 'Timed Exponentials & Logs',
    puzzleCount: 3,
    timeLimitSec: 28,
    accentHex: '#3DC5BD',
    accentColor: 0x3dc5bd,
    secondaryColor: 0xb09555,
    isBoss: false,
  },
  4: {
    id: 4,
    code: 'SECTOR 04',
    name: 'Boss Core: Systems & Calculus',
    subtitle: 'Shatter the Citadel Core with linear systems and derivative evaluations.',
    focus: 'Systems & Derivatives',
    puzzleCount: 4,
    timeLimitSec: 36,
    accentHex: '#3DC5BD',
    accentColor: 0x3dc5bd,
    secondaryColor: 0xb09555,
    isBoss: true,
  },
};

export const SECTOR_ORDER: SectorId[] = [1, 2, 3, 4];

const CLASSIC_CAMPAIGN: CampaignConfig = {
  id: 'classic',
  code: 'TEST RUN · PRACTICE',
  name: 'Classic Arena · Test Run',
  shortName: 'Classic Arena',
  subject: 'Mathematics',
  arenaWorld: 'The Quadratic City',
  subtitle:
    'Practice test run to get to know Cyber-Exam Arena — learn the controls, beat the clock, and try Help before official ranked NSC exams. Does not count toward the leaderboard.',
  badge: 'TEST RUN · NOT RANKED',
  leaderboardEligible: false,
  unlockAllSectors: false,
  restoreIntegrityBetweenSectors: false,
  sectors: SECTORS,
};

export const CAMPAIGNS: Record<CampaignId, CampaignConfig> = {
  classic: CLASSIC_CAMPAIGN,
  'nsc-2025-p1': NSC_2025_P1_CAMPAIGN,
  'nsc-2025-p2': NSC_2025_P2_CAMPAIGN,
};

export const CAMPAIGN_ORDER: CampaignId[] = ['classic', 'nsc-2025-p1', 'nsc-2025-p2'];

export const LEADERBOARD_CAMPAIGN_ORDER: CampaignId[] = CAMPAIGN_ORDER.filter(
  (cid) => CAMPAIGNS[cid].leaderboardEligible,
);

export function isLeaderboardEligibleCampaign(campaignId: CampaignId): boolean {
  return CAMPAIGNS[campaignId]?.leaderboardEligible ?? false;
}

const PUZZLE_BANK: Record<SectorId, PuzzleTemplate[]> = {
  1: [
    {
      id: 'lin-1',
      sectorId: 1,
      categoryLabel: 'Linear Equation',
      promptLabel: 'Solve for x',
      equationDisplay: '2x + 6 = 14',
      marks: 1,
      answers: [4],
      distractors: [10, 3, -4, 7, 8],
      hintSteps: [
        'Subtract 6 from both sides: 2x = 14 − 6',
        'Simplify the right side: 2x = 8',
        'Divide both sides by 2: x = 8 / 2 = 4',
      ],
    },
    {
      id: 'lin-2',
      sectorId: 1,
      categoryLabel: 'Linear Equation',
      promptLabel: 'Solve for x',
      equationDisplay: '3x − 5 = 10',
      marks: 1,
      answers: [5],
      distractors: [2, -5, 15, 4, 6],
      hintSteps: [
        'Add 5 to both sides: 3x = 10 + 5',
        'Simplify the right side: 3x = 15',
        'Divide both sides by 3: x = 15 / 3 = 5',
      ],
    },
    {
      id: 'lin-3',
      sectorId: 1,
      categoryLabel: 'Linear Equation',
      promptLabel: 'Solve for x',
      equationDisplay: '4(x − 2) = 20',
      marks: 1,
      answers: [7],
      distractors: [5, 3, 9, -3, 6],
      hintSteps: [
        'Divide both sides by 4: x − 2 = 20 / 4',
        'Simplify: x − 2 = 5',
        'Add 2 to both sides: x = 5 + 2 = 7',
      ],
    },
    {
      id: 'lin-4',
      sectorId: 1,
      categoryLabel: 'Linear Equation',
      promptLabel: 'Solve for x',
      equationDisplay: '5x + 8 = 3x + 24',
      marks: 1,
      answers: [8],
      distractors: [4, 16, 6, -8, 12],
      hintSteps: [
        'Subtract 3x from both sides: 2x + 8 = 24',
        'Subtract 8 from both sides: 2x = 16',
        'Divide by 2: x = 8',
      ],
    },
  ],
  2: [
    {
      id: 'quad-1',
      sectorId: 2,
      categoryLabel: 'Quadratic Gate',
      promptLabel: 'Lock both roots (x₁, x₂)',
      equationDisplay: 'x² + 3x − 4 = 0',
      marks: 2,
      answers: [1, -4],
      distractors: [-1, 4, 2, -3],
      hintSteps: [
        'Find two numbers that multiply to −4 and add to +3: (+4 and −1)',
        'Factor the quadratic: (x + 4)(x − 1) = 0',
        'Set each factor to zero: x + 4 = 0 → x = −4, and x − 1 = 0 → x = 1',
      ],
    },
    {
      id: 'quad-2',
      sectorId: 2,
      categoryLabel: 'Quadratic Gate',
      promptLabel: 'Lock both roots (x₁, x₂)',
      equationDisplay: 'x² − 5x + 6 = 0',
      marks: 2,
      answers: [2, 3],
      distractors: [-2, -3, 6, 1],
      hintSteps: [
        'Find two numbers that multiply to +6 and add to −5: (−2 and −3)',
        'Factor the quadratic: (x − 2)(x − 3) = 0',
        'Set each factor to zero: x = 2 and x = 3',
      ],
    },
    {
      id: 'quad-3',
      sectorId: 2,
      categoryLabel: 'Quadratic Gate',
      promptLabel: 'Lock both roots (x₁, x₂)',
      equationDisplay: 'x² − 2x − 8 = 0',
      marks: 2,
      answers: [4, -2],
      distractors: [-4, 2, 8, -1],
      hintSteps: [
        'Find two numbers that multiply to −8 and add to −2: (−4 and +2)',
        'Factor the quadratic: (x − 4)(x + 2) = 0',
        'Set each factor to zero: x = 4 and x = −2',
      ],
    },
    {
      id: 'quad-4',
      sectorId: 2,
      categoryLabel: 'Quadratic Gate',
      promptLabel: 'Lock both roots (x₁, x₂)',
      equationDisplay: 'x² + x − 12 = 0',
      marks: 2,
      answers: [3, -4],
      distractors: [-3, 4, 6, -2],
      hintSteps: [
        'Find two numbers that multiply to −12 and add to +1: (+4 and −3)',
        'Factor the quadratic: (x + 4)(x − 3) = 0',
        'Set each factor to zero: x = −4 and x = 3',
      ],
    },
  ],
  3: [
    {
      id: 'exp-1',
      sectorId: 3,
      categoryLabel: 'Logarithmic Surge',
      promptLabel: 'Solve for x',
      equationDisplay: 'log₂(x) = 5',
      marks: 2,
      answers: [32],
      distractors: [10, 25, 16, 64, 7],
      hintSteps: [
        'Rewrite log_b(x) = y in exponential form: bʸ = x',
        'Here base b = 2 and exponent y = 5, so x = 2⁵',
        'Evaluate 2 × 2 × 2 × 2 × 2 = 32',
      ],
    },
    {
      id: 'exp-2',
      sectorId: 3,
      categoryLabel: 'Exponential Surge',
      promptLabel: 'Solve for x',
      equationDisplay: '3ˣ = 81',
      marks: 2,
      answers: [4],
      distractors: [3, 5, 27, 9, 2],
      hintSteps: [
        'Express 81 as a power of 3: 3¹ = 3, 3² = 9, 3³ = 27, 3⁴ = 81',
        'Rewrite equation as 3ˣ = 3⁴',
        'Match exponents: x = 4',
      ],
    },
    {
      id: 'exp-3',
      sectorId: 3,
      categoryLabel: 'Function Surge',
      promptLabel: 'Solve for x',
      equationDisplay: '2ˣ⁺¹ = 32',
      marks: 2,
      answers: [4],
      distractors: [5, 3, 6, 16, 2],
      hintSteps: [
        'Rewrite 32 as a power of 2: 32 = 2⁵',
        'Set the exponents equal: x + 1 = 5',
        'Subtract 1 from both sides: x = 4',
      ],
    },
    {
      id: 'exp-4',
      sectorId: 3,
      categoryLabel: 'Logarithmic Surge',
      promptLabel: 'Solve for x',
      equationDisplay: 'log₃(x) = 3',
      marks: 2,
      answers: [27],
      distractors: [9, 6, 81, 12, 3],
      hintSteps: [
        'Convert log₃(x) = 3 to exponential form: x = 3³',
        'Multiply 3 × 3 × 3 = 27',
        'Therefore x = 27',
      ],
    },
  ],
  4: [
    {
      id: 'boss-1',
      sectorId: 4,
      categoryLabel: 'Linear System',
      promptLabel: 'Solve the system for x',
      equationDisplay: 'x + y = 9  ,  x − y = 3',
      secondaryLine: 'Target variable: x',
      marks: 3,
      answers: [6],
      distractors: [3, 5, 4, 12, 2],
      hintSteps: [
        'Add both equations together to eliminate y: (x + y) + (x − y) = 9 + 3',
        'Combine like terms: 2x = 12',
        'Divide both sides by 2: x = 6',
      ],
    },
    {
      id: 'boss-2',
      sectorId: 4,
      categoryLabel: 'Calculus Derivative',
      promptLabel: "Evaluate f'(3)",
      equationDisplay: 'f(x) = x² + 4x',
      secondaryLine: "Find f'(3)",
      marks: 3,
      answers: [10],
      distractors: [21, 7, 13, 6, 14],
      hintSteps: [
        "Apply the Power Rule d/dx(xⁿ) = n·xⁿ⁻¹ to get f'(x) = 2x + 4",
        "Substitute x = 3 into the derivative: f'(3) = 2(3) + 4",
        "Compute 6 + 4 = 10",
      ],
    },
    {
      id: 'boss-3',
      sectorId: 4,
      categoryLabel: 'Linear System',
      promptLabel: 'Solve the system for y',
      equationDisplay: '2x + y = 13  ,  x + y = 8',
      secondaryLine: 'Target variable: y',
      marks: 3,
      answers: [3],
      distractors: [5, 4, 2, 6, 8],
      hintSteps: [
        'Subtract the second equation from the first: (2x + y) − (x + y) = 13 − 8',
        'This gives x = 5',
        'Substitute x = 5 into x + y = 8: 5 + y = 8 → y = 3',
      ],
    },
    {
      id: 'boss-4',
      sectorId: 4,
      categoryLabel: 'Calculus Derivative',
      promptLabel: "Evaluate f'(2)",
      equationDisplay: 'f(x) = 2x³ − 5x + 1',
      secondaryLine: "Find f'(2)",
      marks: 3,
      answers: [19],
      distractors: [7, 11, 24, 15, 29],
      hintSteps: [
        "Differentiate term-by-term: f'(x) = 6x² − 5",
        "Substitute x = 2: f'(2) = 6(2²) − 5 = 6(4) − 5",
        "Evaluate 24 − 5 = 19",
      ],
    },
  ],
};

const PUZZLE_BANKS: Record<CampaignId, Record<SectorId, PuzzleTemplate[]>> = {
  classic: PUZZLE_BANK,
  'nsc-2025-p1': NSC_2025_P1_PUZZLES,
  'nsc-2025-p2': NSC_2025_P2_PUZZLES,
};

registerCampaign({
  id: 'classic',
  config: CLASSIC_CAMPAIGN,
  puzzles: PUZZLE_BANK,
  sectorOrder: SECTOR_ORDER,
  aliases: ['classic'],
});

registerCampaign({
  id: 'nsc-2025-p1',
  config: NSC_2025_P1_CAMPAIGN,
  puzzles: NSC_2025_P1_PUZZLES,
  sectorOrder: SECTOR_ORDER,
  aliases: ['p1', 'nsc-2025-p1'],
});

registerCampaign({
  id: 'nsc-2025-p2',
  config: NSC_2025_P2_CAMPAIGN,
  puzzles: NSC_2025_P2_PUZZLES,
  sectorOrder: SECTOR_ORDER,
  aliases: ['p2', 'nsc-2025-p2'],
});

function campaignSeedHash(campaignId: CampaignId): number {
  if (campaignId === 'classic') return 0;
  let hash = 0;
  for (let i = 0; i < campaignId.length; i++) {
    hash = (hash * 31 + campaignId.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function seededOrder<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = (seed * 1664525 + 1013904223) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function formatMathValue(val: AnswerValue): string {
  if (typeof val === 'number') {
    return val < 0 ? `−${Math.abs(val)}` : String(val);
  }
  return val;
}

export function buildPuzzle(
  sectorId: SectorId,
  indexInSector: number,
  seedOffset = 0,
  campaignId: CampaignId = 'classic',
): MathPuzzle {
  const templates = PUZZLE_BANKS[campaignId][sectorId];
  const template = templates[indexInSector % templates.length];

  const answerSet = new Set<AnswerValue>(template.answers);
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

  // Fallback safeguard: guarantee exactly 6 unique values
  let fallbackCandidate = 1;
  while (rawValues.length < 6) {
    const key = String(fallbackCandidate);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      rawValues.push(fallbackCandidate);
    }
    fallbackCandidate++;
  }

  const ordered = seededOrder(
    rawValues,
    sectorId * 97 + indexInSector * 31 + seedOffset * 13 + campaignSeedHash(campaignId) + 7,
  );
  const options: MathOption[] = ordered.map((val, idx) => ({
    id: `${template.id}-opt-${idx}`,
    slotIndex: idx,
    label: formatMathValue(val),
    value: val,
    isAnswer: answerSet.has(val),
  }));

  return {
    id: template.id,
    sectorId: template.sectorId,
    categoryLabel: template.categoryLabel,
    promptLabel: template.promptLabel,
    equationDisplay: template.equationDisplay,
    secondaryLine: template.secondaryLine,
    examRef: template.examRef,
    marks: template.marks,
    contextNote: template.contextNote,
    diagramId: template.diagramId,
    answers: [...template.answers],
    options,
    hintSteps: [...template.hintSteps],
  };
}

export function getCampaignConfig(campaignId: CampaignId = 'classic'): CampaignConfig {
  return CAMPAIGNS[campaignId];
}

export function getSectorConfig(
  sectorId: SectorId,
  campaignId: CampaignId = 'classic',
): SectorConfig {
  return CAMPAIGNS[campaignId].sectors[sectorId];
}

export function getAllSectorTemplates(
  campaignId: CampaignId = 'classic',
): Record<SectorId, PuzzleTemplate[]> {
  return PUZZLE_BANKS[campaignId];
}

export function getCampaignTotalMarks(campaignId: CampaignId = 'classic'): number {
  const campaign = CAMPAIGNS[campaignId];
  const bank = PUZZLE_BANKS[campaignId];
  let total = 0;
  for (const sectorId of SECTOR_ORDER) {
    const count = campaign.sectors[sectorId].puzzleCount;
    const list = bank[sectorId].slice(0, count);
    for (const tpl of list) {
      total += tpl.marks && tpl.marks > 0 ? tpl.marks : 1;
    }
  }
  return total;
}
