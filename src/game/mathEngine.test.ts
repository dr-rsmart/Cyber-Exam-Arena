import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPuzzle,
  CAMPAIGN_ORDER,
  getAllSectorTemplates,
  getCampaignConfig,
  getSectorConfig,
  SECTOR_ORDER,
} from './mathEngine';

test('all 4 sectors produce valid 6-option puzzles containing every exact answer across all campaigns', () => {
  for (const campaignId of CAMPAIGN_ORDER) {
    const seenIds = new Set<string>();
    for (const sectorId of SECTOR_ORDER) {
      const config = getSectorConfig(sectorId, campaignId);
      const templates = getAllSectorTemplates(campaignId)[sectorId];
      assert.ok(
        templates.length >= config.puzzleCount,
        `${campaignId} Sector ${sectorId} needs enough templates`,
      );

      for (let i = 0; i < templates.length; i++) {
        const puzzle = buildPuzzle(sectorId, i, 0, campaignId);
        assert.ok(!seenIds.has(puzzle.id), `Duplicate puzzle id ${puzzle.id} in ${campaignId}`);
        seenIds.add(puzzle.id);

        assert.equal(puzzle.options.length, 6, `Puzzle ${puzzle.id} must have exactly 6 options`);

        const uniqueValues = new Set(puzzle.options.map((o) => String(o.value)));
        assert.equal(uniqueValues.size, 6, `Puzzle ${puzzle.id} options must all be distinct`);

        const uniqueLabels = new Set(puzzle.options.map((o) => o.label));
        assert.equal(uniqueLabels.size, 6, `Puzzle ${puzzle.id} option labels must all be distinct`);

        for (const ans of puzzle.answers) {
          const match = puzzle.options.find((o) => String(o.value) === String(ans));
          assert.ok(match, `Puzzle ${puzzle.id} must include answer ${ans}`);
          assert.equal(match?.isAnswer, true);
        }

        const answerOptions = puzzle.options.filter((o) => o.isAnswer);
        assert.equal(
          answerOptions.length,
          puzzle.answers.length,
          `Puzzle ${puzzle.id} answer count must match`,
        );

        assert.ok(puzzle.hintSteps.length >= 3, `Puzzle ${puzzle.id} must have >= 3 hint steps`);
      }
    }
  }
});

test('NSC Nov 2025 Paper 1 and Paper 2 each total exactly 150 marks with official examRefs', () => {
  const p1Templates = getAllSectorTemplates('nsc-2025-p1');
  const p1All = SECTOR_ORDER.flatMap((s) => p1Templates[s]);
  assert.equal(p1All.length, 49, 'Paper 1 should have 49 sub-question tasks');
  const p1Marks = p1All.reduce((sum, t) => sum + (t.marks ?? 0), 0);
  assert.equal(p1Marks, 150, 'Paper 1 marks must sum to 150');
  for (const t of p1All) {
    assert.ok(t.examRef && t.examRef.startsWith('Q'), `Paper 1 task ${t.id} needs examRef`);
  }

  const p2Templates = getAllSectorTemplates('nsc-2025-p2');
  const p2All = SECTOR_ORDER.flatMap((s) => p2Templates[s]);
  assert.equal(p2All.length, 54, 'Paper 2 should have 54 sub-question tasks');
  const p2Marks = p2All.reduce((sum, t) => sum + (t.marks ?? 0), 0);
  assert.equal(p2Marks, 150, 'Paper 2 marks must sum to 150');
  for (const t of p2All) {
    assert.ok(t.examRef && t.examRef.startsWith('Q'), `Paper 2 task ${t.id} needs examRef`);
  }

  assert.equal(getCampaignConfig('nsc-2025-p1').unlockAllSectors, true);
  assert.equal(getCampaignConfig('nsc-2025-p2').unlockAllSectors, true);
});

test('Sector 2 quadratic puzzles require two distinct roots', () => {
  for (let i = 0; i < 4; i++) {
    const puzzle = buildPuzzle(2, i, 0);
    assert.equal(puzzle.answers.length, 2, `Quadratic puzzle ${puzzle.id} must require 2 roots`);
    assert.notEqual(puzzle.answers[0], puzzle.answers[1]);
  }
});

test('Sectors 3 and 4 enforce timed surge limits', () => {
  assert.equal(getSectorConfig(1).timeLimitSec, null);
  assert.equal(getSectorConfig(2).timeLimitSec, null);
  assert.ok((getSectorConfig(3).timeLimitSec ?? 0) > 0);
  assert.ok((getSectorConfig(4).timeLimitSec ?? 0) > 0);
  assert.equal(getSectorConfig(4).isBoss, true);
});

test('NSC 2025 exam packs uphold typography, formatting, and non-fallback option invariants', () => {
  const asciiMathMinus = /(?:^|[\s(=,[])-(?=\d|[a-zA-Z√])|\s-\s/;
  for (const campaignId of ['nsc-2025-p1', 'nsc-2025-p2'] as const) {
    for (const sectorId of SECTOR_ORDER) {
      const templates = getAllSectorTemplates(campaignId)[sectorId];
      for (const t of templates) {
        assert.ok(
          t.answers.length + t.distractors.length >= 6,
          `${t.id} must declare at least 6 total options without relying on fallback candidates`,
        );
        if (t.categoryLabel.includes('·')) {
          assert.ok(
            t.categoryLabel.includes(' · '),
            `${t.id} categoryLabel must space around middot: "${t.categoryLabel}"`,
          );
        }
        assert.ok(
          !asciiMathMinus.test(t.equationDisplay),
          `${t.id} equationDisplay should use Unicode minus (−): "${t.equationDisplay}"`,
        );
        for (const opt of [...t.answers, ...t.distractors]) {
          if (typeof opt === 'string') {
            assert.ok(
              !asciiMathMinus.test(opt),
              `${t.id} option string should use Unicode minus (−): "${opt}"`,
            );
          }
        }
      }
    }
  }
});
