import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_ORDER, formatMathValue, getAllSectorTemplates, SECTOR_ORDER } from './mathEngine';
import { hasStackedMathAst, parseMathAst, type MathNode } from './mathAst';
import { measureMathRow, splitTopLevelMathTwoLines } from './canvasMathRenderer';

function serializeAst(nodes: MathNode[]): string {
  return nodes
    .map((n) => {
      switch (n.kind) {
        case 'text':
          return n.value;
        case 'frac':
          return `FRAC{${serializeAst(n.num)}}{${serializeAst(n.den)}}`;
        case 'sqrt':
          return `SQRT{${serializeAst(n.radicand)}}`;
        case 'sup':
          return `^{${serializeAst(n.children)}}`;
        case 'sub':
          return `_{${serializeAst(n.children)}}`;
        case 'sigma':
          return `SIGMA_{${serializeAst(n.lower)}}^{${serializeAst(n.upper)}}`;
        case 'lim':
          return `LIM_{${serializeAst(n.sub)}}`;
        case 'accent':
          return `${n.mark.toUpperCase()}(${n.base})`;
      }
    })
    .join('');
}

function collectPlainSlashes(nodes: MathNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.kind === 'text' && n.value.includes('/')) {
      out.push(n.value);
    } else if (n.kind === 'frac') {
      collectPlainSlashes(n.num, out);
      collectPlainSlashes(n.den, out);
    } else if (n.kind === 'sqrt') {
      collectPlainSlashes(n.radicand, out);
    } else if (n.kind === 'sigma') {
      collectPlainSlashes(n.lower, out);
      collectPlainSlashes(n.upper, out);
    } else if (n.kind === 'lim') {
      collectPlainSlashes(n.sub, out);
    }
  }
  return out;
}

function collectPlainChars(nodes: MathNode[], pattern: RegExp, out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.kind === 'text' && pattern.test(n.value)) {
      out.push(n.value);
    } else if (n.kind === 'frac') {
      collectPlainChars(n.num, pattern, out);
      collectPlainChars(n.den, pattern, out);
    } else if (n.kind === 'sqrt') {
      collectPlainChars(n.radicand, pattern, out);
    } else if (n.kind === 'sup' || n.kind === 'sub') {
      collectPlainChars(n.children, pattern, out);
    } else if (n.kind === 'sigma') {
      collectPlainChars(n.lower, pattern, out);
      collectPlainChars(n.upper, pattern, out);
    } else if (n.kind === 'lim') {
      collectPlainChars(n.sub, pattern, out);
    }
  }
  return out;
}

test('parseMathAst parses trig, surd, calculus, log, sigma, and coefficient fractions canonically', () => {
  // P2 Q5.1.1 all 6 options (radicals + algebraic fractions)
  assert.equal(serializeAst(parseMathAst('k / √(k² + 1)')), 'FRAC{k}{SQRT{k^{2} + 1}}');
  assert.equal(serializeAst(parseMathAst('1 / √(k² + 1)')), 'FRAC{1}{SQRT{k^{2} + 1}}');
  assert.equal(serializeAst(parseMathAst('k / √(1 − k²)')), 'FRAC{k}{SQRT{1 − k^{2}}}');
  assert.equal(serializeAst(parseMathAst('√(k² + 1) / k')), 'FRAC{SQRT{k^{2} + 1}}{k}');
  assert.equal(serializeAst(parseMathAst('1 / k')), 'FRAC{1}{k}');
  assert.equal(serializeAst(parseMathAst('k / (k² + 1)')), 'FRAC{k}{k^{2} + 1}');

  // Equivalent spaced vs unspaced fraction strings produce identical AST structure
  assert.equal(serializeAst(parseMathAst('1/3')), 'FRAC{1}{3}');
  assert.equal(serializeAst(parseMathAst('1 / 3')), 'FRAC{1}{3}');
  assert.equal(
    serializeAst(parseMathAst('(t − 2)/(t + 10) = (t + 4)/(t − 2)')),
    serializeAst(parseMathAst('(t − 2) / (t + 10) = (t + 4) / (t − 2)')),
  );

  // Fractional coefficients with variables and parentheses
  assert.equal(
    serializeAst(parseMathAst('y = 3/4x + 9/4')),
    'y = FRAC{3}{4}x + FRAC{9}{4}',
  );
  assert.equal(
    serializeAst(parseMathAst('y = 4/3x + 4')),
    'y = FRAC{4}{3}x + 4',
  );
  assert.equal(
    serializeAst(parseMathAst('y = −1/2(x² − 6x + 9) + 8 = −1/2x² + 3x + 7/2')),
    'y = −FRAC{1}{2}(x^{2} − 6x + 9) + 8 = −FRAC{1}{2}x^{2} + 3x + FRAC{7}{2}',
  );

  // Nested surd equation, fractional exponent, log base, sigma, and limit
  assert.equal(
    serializeAst(parseMathAst('√(1/x − 1/√x) = √2')),
    'SQRT{FRAC{1}{x} − FRAC{1}{SQRT{x}}} = SQRT{2}',
  );
  assert.equal(serializeAst(parseMathAst('y = x¹/³')), 'y = x^{1/3}');
  assert.equal(serializeAst(parseMathAst('f(x) = log₁/₃(x)')), 'f(x) = log_{FRAC{1}{3}}(x)');
  assert.equal(
    serializeAst(parseMathAst('∑ (p = k to 117) (4p − 1) = 26 675')),
    'SIGMA_{p = k}^{117}(4p − 1) = 26 675',
  );
  assert.equal(
    serializeAst(parseMathAst("f'(x) = lim (h→0) [f(x + h) − f(x)] / h")),
    "f'(x) = LIM_{h → 0}FRAC{f(x + h) − f(x)}{h}",
  );
  assert.equal(
    serializeAst(parseMathAst('V(x) = 25x²/(4π) − x³/(4π)')),
    'V(x) = FRAC{25x^{2}}{4π} − FRAC{x^{3}}{4π}',
  );
  assert.equal(serializeAst(parseMathAst('50/π cm')), 'FRAC{50}{π} cm');

  // Prose & currency rate slashes remain plain text
  assert.equal(serializeAst(parseMathAst('Decreases by R22 988.32/yr')), 'Decreases by R22 988.32/yr');
  assert.equal(serializeAst(parseMathAst('R2 300/quarter')), 'R2 300/quarter');
});

test('QA across all 119 puzzles: every formula, option, prompt, and hint parses cleanly with zero raw math artifacts', () => {
  const asciiMathMinus = /(?:^|[\s(=,[])-(?=\d|[a-zA-Z√])|\s-\s/;
  const misplacedFirstVertexAngleHat = /\b[A-Z]\u0302[A-Z]{2}\b/;
  const mockMeasure = (txt: string, fPx: number) => txt.length * fPx * 0.56;

  let puzzleCount = 0;
  for (const campaignId of CAMPAIGN_ORDER) {
    const bank = getAllSectorTemplates(campaignId);
    for (const sectorId of SECTOR_ORDER) {
      for (const p of bank[sectorId]) {
        puzzleCount++;

        // 1. Strict Unicode minus & zero vulgar fraction characters across ALL 3 campaigns (including Classic)
        const checkStrings: Array<[string, string]> = [
          ['promptLabel', p.promptLabel],
          ['equationDisplay', p.equationDisplay],
        ];
        if (p.secondaryLine) checkStrings.push(['secondaryLine', p.secondaryLine]);
        if (p.contextNote) checkStrings.push(['contextNote', p.contextNote]);
        p.answers.forEach((a, i) => checkStrings.push([`answer[${i}]`, formatMathValue(a)]));
        p.distractors.forEach((d, i) => checkStrings.push([`distractor[${i}]`, formatMathValue(d)]));
        p.hintSteps.forEach((h, i) => checkStrings.push([`hint[${i}]`, h]));

        for (const [field, str] of checkStrings) {
          assert.ok(
            !asciiMathMinus.test(str),
            `${campaignId}/${p.id} ${field} has ASCII hyphen instead of mathematical minus (−): "${str}"`,
          );
          assert.ok(
            !/[½⅓⅔¼¾]/.test(str),
            `${campaignId}/${p.id} ${field} mixes Unicode vulgar fraction instead of canonical stacked fraction: "${str}"`,
          );
          assert.ok(
            !misplacedFirstVertexAngleHat.test(str),
            `${campaignId}/${p.id} ${field} places circumflex hat on 1st letter instead of middle vertex of 3-letter angle: "${str}"`,
          );

          const ast = parseMathAst(str);
          assert.ok(ast.length > 0, `${campaignId}/${p.id} ${field} produced empty AST`);

          // No unparsed √, ∑, combining marks, or underscore subscripts may leak into plain text nodes
          const leakedSymbols = collectPlainChars(ast, /[√∑]|\u0302|\u0304|_[a-zA-Z0-9]/);
          assert.deepEqual(
            leakedSymbols,
            [],
            `${campaignId}/${p.id} ${field} leaked raw math symbols into plain text: ${JSON.stringify(leakedSymbols)} in "${str}"`,
          );

          // Only genuine currency rate units (/quarter, /pm, /yr) or prose (valid/reliable) may retain plain `/`
          const plainSlashes = collectPlainSlashes(ast);
          for (const sl of plainSlashes) {
            assert.match(
              sl,
              /\/(quarter|pm|yr|reliable)/,
              `${campaignId}/${p.id} ${field} left unparsed math fraction slash in "${str}" -> "${sl}"`,
            );
          }
        }

        // 2. Verify 3D Canvas layout engine measures every option cleanly with positive finite bounds
        const allOptions = [...p.answers, ...p.distractors].map(formatMathValue);
        for (const label of allOptions) {
          const ast = parseMathAst(label);
          const row = measureMathRow(ast, 64, mockMeasure);
          assert.ok(Number.isFinite(row.width) && row.width > 0, `Invalid width on "${label}"`);
          assert.ok(
            Number.isFinite(row.ascent) && row.ascent > 0 && Number.isFinite(row.descent) && row.descent > 0,
            `Invalid vertical metrics on "${label}"`,
          );
          if (label.includes('/') && !label.includes('/yr')) {
            assert.equal(
              hasStackedMathAst(ast),
              !label.includes('¹/³'),
              `Expected stacked fraction AST on option "${label}" in ${p.id}`,
            );
          }
          if (label.length > 22) {
            const split = splitTopLevelMathTwoLines(label);
            assert.ok(split !== null, `Long option "${label}" should split cleanly at top level`);
          }
        }
      }
    }
  }

  assert.equal(puzzleCount, 119, 'Expected all 119 puzzles across Classic (16), P1 (49), and P2 (54) to be audited');
});
