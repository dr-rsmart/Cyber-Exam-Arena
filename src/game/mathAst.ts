export type MathTextRole = 'plain' | 'op' | 'rel' | 'kw';

export type MathNode =
  | { kind: 'text'; value: string; role: MathTextRole }
  | { kind: 'frac'; num: MathNode[]; den: MathNode[]; compact: boolean }
  | { kind: 'sqrt'; radicand: MathNode[] }
  | { kind: 'sup'; children: MathNode[] }
  | { kind: 'sub'; children: MathNode[] }
  | { kind: 'sigma'; lower: MathNode[]; upper: MathNode[] }
  | { kind: 'lim'; sub: MathNode[] }
  | { kind: 'accent'; base: string; mark: 'hat' | 'bar' };

const SUP_MAP: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '−',
  'ⁿ': 'n',
  'ˣ': 'x',
  'ʸ': 'y',
  'ᵃ': 'a',
  'ᵇ': 'b',
  'ᵏ': 'k',
  'ᵐ': 'm',
  'ᵗ': 't',
};

const SUB_MAP: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
  'ₙ': 'n',
  'ₓ': 'x',
  'ₐ': 'a',
  'ᵢ': 'i',
};

const VULGAR_FRACS: Record<string, [string, string]> = {
  '½': ['1', '2'],
  '⅓': ['1', '3'],
  '⅔': ['2', '3'],
  '¼': ['1', '4'],
  '¾': ['3', '4'],
};

const PRECOMPOSED_HATS: Record<string, string> = {
  'Â': 'A',
  'Ĉ': 'C',
  'Ô': 'O',
  'ŷ': 'y',
};

const PROSE_DENOM_RE = /^(quarter|pm|yr|year|years|mo|month|months|hr|day|reliable|Segments|Double)\b/i;

function decodeChars(str: string, table: Record<string, string>): string {
  let out = '';
  for (const ch of str) {
    out += table[ch] ?? ch;
  }
  return out;
}

function findMatchingClose(str: string, openIdx: number): number {
  const openCh = str[openIdx];
  const closeCh = openCh === '(' ? ')' : openCh === '[' ? ']' : '';
  if (!closeCh) return -1;
  let depth = 0;
  for (let i = openIdx; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') {
      depth--;
      if (depth === 0) {
        return ch === closeCh ? i : -1;
      }
    }
  }
  return -1;
}

function findMatchingOpen(str: string, closeIdx: number): number {
  const closeCh = str[closeIdx];
  const openCh = closeCh === ')' ? '(' : closeCh === ']' ? '[' : '';
  if (!openCh) return -1;
  let depth = 0;
  for (let i = closeIdx; i >= 0; i--) {
    const ch = str[i];
    if (ch === ')' || ch === ']') depth++;
    else if (ch === '(' || ch === '[') {
      depth--;
      if (depth === 0) {
        return ch === openCh ? i : -1;
      }
    }
  }
  return -1;
}

function stripOuterGrouping(raw: string): string {
  const s = raw.trim();
  if (s.length >= 2 && ((s[0] === '(' && s[s.length - 1] === ')') || (s[0] === '[' && s[s.length - 1] === ']'))) {
    if (findMatchingClose(s, 0) === s.length - 1) {
      return s.slice(1, -1).trim();
    }
  }
  return s;
}

function isProtectedSlash(str: string, slashIdx: number): boolean {
  // 1. Inside log subscript fraction e.g. log₁/₃
  const before = str.slice(0, slashIdx);
  const after = str.slice(slashIdx + 1);
  if (/log[₀-₉]+$/.test(before) && /^[₀-₉]+/.test(after)) {
    return true;
  }
  // 2. Inside Unicode superscript fraction e.g. x¹/³
  if (/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+$/.test(before) && /^[⁰¹²³⁴⁵⁶⁷⁸⁹]+/.test(after)) {
    return true;
  }
  // 3. Currency/prose rate slash e.g. R2 300/quarter, R10 000/pm, R22 988.32/yr, valid/reliable
  const rightTrim = after.trimStart();
  if (PROSE_DENOM_RE.test(rightTrim)) {
    return true;
  }
  if (/R\d[\d\s.]*$/.test(before.trimEnd())) {
    return true;
  }
  return false;
}

function isAtomChar(ch: string): boolean {
  return (
    ch === '\u0302' ||
    ch === '\u0304' ||
    /[a-zA-Z0-9.,°π△!₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸᵃᵇᵏᵐᵗᵢ∞√_ˆÂĈÔŷ']/.test(ch)
  );
}

/**
 * Given a top-level `/` at `slashIdx`, finds `[numStart, denEnd]` if this slash forms
 * a mathematical fraction, or returns `null` if it is a prose slash.
 */
function findFractionBounds(str: string, slashIdx: number): {
  numStart: number;
  numEnd: number;
  denStart: number;
  denEnd: number;
} | null {
  if (isProtectedSlash(str, slashIdx)) return null;

  let numEnd = slashIdx;
  while (numEnd > 0 && str[numEnd - 1] === ' ') numEnd--;
  if (numEnd === 0) return null;

  let denStart = slashIdx + 1;
  while (denStart < str.length && str[denStart] === ' ') denStart++;
  if (denStart >= str.length) return null;

  // Determine numerator start (walk left from numEnd)
  let numStart: number;
  // Trailing superscripts after a closing bracket e.g. [x/(2π)]²
  let cursor = numEnd;
  while (cursor > 0 && /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸᵃᵇᵏᵐᵗ!]/.test(str[cursor - 1])) {
    cursor--;
  }

  if (cursor > 0 && (str[cursor - 1] === ')' || str[cursor - 1] === ']')) {
    const openIdx = findMatchingOpen(str, cursor - 1);
    if (openIdx < 0) return null;
    numStart = openIdx;

    // Absorb adjacent factor groups or attached function/radical/coefficient prefixes:
    // e.g. (sin x − cos x)(1 + sin x cos x), √(k² + 1), sin(540° + x), 10 000[1 − ...]
    let keepAbsorbing = true;
    while (keepAbsorbing && numStart > 0) {
      keepAbsorbing = false;
      if (str[numStart - 1] === ')' || str[numStart - 1] === ']') {
        const prevOpen = findMatchingOpen(str, numStart - 1);
        if (prevOpen >= 0) {
          numStart = prevOpen;
          keepAbsorbing = true;
          continue;
        }
      }
      if (str[numStart - 1] === '√') {
        numStart--;
        keepAbsorbing = true;
        continue;
      }
      // Attached identifier or numeric prefix (including thin thousand spaces like 10 000[...])
      if (/[a-zA-Z0-9₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹']/.test(str[numStart - 1])) {
        let p = numStart;
        while (
          p > 0 &&
          (isAtomChar(str[p - 1]) ||
            (str[p - 1] === ' ' && p >= 2 && /\d/.test(str[p - 2]) && /\d/.test(str[p])))
        ) {
          p--;
        }
        const prefixWord = str.slice(p, numStart);
        if (!/^(and|or|to|of|in|at|by|for|with|given|where|since|so|if)$/i.test(prefixWord)) {
          numStart = p;
        }
      }
    }
  } else {
    // Check special multi-word math numerators: "Area △GCF", "sin 50°", "cos x"
    const leftSlice = str.slice(0, numEnd);
    const areaMatch = /(Area\s+△?[A-Z]{2,5})$/.exec(leftSlice);
    const trigMatch = /((?:sin|cos|tan)[²³]?\s+(?:\d+(?:\.\d+)?°?|[a-zA-Zθ]+))$/.exec(leftSlice);
    if (areaMatch) {
      numStart = numEnd - areaMatch[1].length;
    } else if (trigMatch) {
      numStart = numEnd - trigMatch[1].length;
    } else {
      let p = numEnd;
      while (
        p > 0 &&
        (isAtomChar(str[p - 1]) ||
          (str[p - 1] === ' ' && p >= 2 && /\d/.test(str[p - 2]) && /\d/.test(str[p])))
      ) {
        p--;
      }
      if (p === numEnd) return null;
      numStart = p;
    }
  }

  // Determine denominator end (walk right from denStart)
  const numRaw = str.slice(numStart, numEnd).trim();
  const rightSlice = str.slice(denStart);
  let denEnd: number;

  // Special case: pure integer over integer immediately followed by variable e.g. 4/3x -> (4/3)x
  const coeffFracMatch = /^(\d+)(?=[a-zA-Z])/.exec(rightSlice);
  if (/^\d+$/.test(numRaw) && coeffFracMatch) {
    denEnd = denStart + coeffFracMatch[1].length;
    return { numStart, numEnd, denStart, denEnd };
  }

  if (rightSlice[0] === '(' || rightSlice[0] === '[') {
    const closeIdx = findMatchingClose(str, denStart);
    if (closeIdx < 0) return null;
    denEnd = closeIdx + 1;
    while (denEnd < str.length && /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸᵃᵇᵏᵐᵗ!]/.test(str[denEnd])) {
      denEnd++;
    }
  } else if (rightSlice.startsWith('√(') || rightSlice.startsWith('√[')) {
    const closeIdx = findMatchingClose(str, denStart + 1);
    if (closeIdx < 0) return null;
    denEnd = closeIdx + 1;
    while (denEnd < str.length && /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸᵃᵇᵏᵐᵗ]/.test(str[denEnd])) {
      denEnd++;
    }
  } else {
    const areaDenMatch = /^(Area\s+△?[A-Z]{2,5})/.exec(rightSlice);
    const trigDenMatch = /^((?:sin|cos|tan)[²³]?\s*(?:\([^)]+\)|\d+(?:\.\d+)?°?|[a-zA-Zθ]+))/.exec(
      rightSlice,
    );
    if (areaDenMatch) {
      denEnd = denStart + areaDenMatch[1].length;
    } else if (trigDenMatch) {
      denEnd = denStart + trigDenMatch[1].length;
    } else {
      let p = denStart;
      if (str[p] === '−' || str[p] === '-') p++;
      if (str[p] === '√') p++;
      const atomStart = p;
      while (
        p < str.length &&
        (isAtomChar(str[p]) ||
          (str[p] === ' ' && p + 1 < str.length && /\d/.test(str[p - 1]) && /\d/.test(str[p + 1])))
      ) {
        p++;
      }
      if (p === atomStart) return null;
      denEnd = p;
    }
  }

  // Reject prose word/word like "valid/reliable"
  const denRaw = str.slice(denStart, denEnd).trim();
  if (
    /^[a-z]{4,}$/i.test(numRaw) &&
    /^[a-z]{4,}$/i.test(denRaw) &&
    !/^(Area|sin|cos|tan|log)$/i.test(numRaw)
  ) {
    return null;
  }

  return { numStart, numEnd, denStart, denEnd };
}

function pushTextWithOperators(out: MathNode[], raw: string): void {
  if (!raw) return;
  const parts = raw.split(/( → | · | ∪ | = | ≤ | ≥ | ≠ | ≈ | ± | × | and | or )/g);
  for (const part of parts) {
    if (!part) continue;
    if (part === ' → ' || part === ' · ' || part === ' ∪ ') {
      out.push({ kind: 'text', value: part, role: 'op' });
    } else if (
      part === ' = ' ||
      part === ' ≤ ' ||
      part === ' ≥ ' ||
      part === ' ≠ ' ||
      part === ' ≈ ' ||
      part === ' ± ' ||
      part === ' × '
    ) {
      out.push({ kind: 'text', value: part, role: 'rel' });
    } else if (part === ' and ' || part === ' or ') {
      out.push({ kind: 'text', value: part, role: 'kw' });
    } else {
      out.push({ kind: 'text', value: part, role: 'plain' });
    }
  }
}

function parseWithoutTopLevelFractions(input: string, insideCompact: boolean): MathNode[] {
  const nodes: MathNode[] = [];
  let i = 0;
  let buf = '';

  const flush = () => {
    if (buf) {
      pushTextWithOperators(nodes, buf);
      buf = '';
    }
  };

  while (i < input.length) {
    const rest = input.slice(i);

    // 1. Summation e.g. ∑ (p = k to 117)
    const sigmaMatch = /^∑\s*\(([^)]+?)\s+to\s+([^)]+?)\)\s*/.exec(rest);
    if (sigmaMatch) {
      flush();
      nodes.push({
        kind: 'sigma',
        lower: parseMathAst(sigmaMatch[1].trim(), true),
        upper: parseMathAst(sigmaMatch[2].trim(), true),
      });
      i += sigmaMatch[0].length;
      continue;
    }

    // 2. Limit e.g. lim (h→0)
    const limMatch = /^lim\s*\(([^)]+)\)\s*/.exec(rest);
    if (limMatch) {
      flush();
      const normalizedLim = limMatch[1].replace(/\s*→\s*/g, ' → ').trim();
      nodes.push({
        kind: 'lim',
        sub: parseMathAst(normalizedLim, true),
      });
      i += limMatch[0].length;
      continue;
    }

    // 3. Logarithm with fractional subscript base e.g. log₁/₃
    const logFracMatch = /^log([₀-₉]+)\/([₀-₉]+)/.exec(rest);
    if (logFracMatch) {
      flush();
      const numStr = decodeChars(logFracMatch[1], SUB_MAP);
      const denStr = decodeChars(logFracMatch[2], SUB_MAP);
      nodes.push({ kind: 'text', value: 'log', role: 'plain' });
      nodes.push({
        kind: 'sub',
        children: [
          {
            kind: 'frac',
            num: [{ kind: 'text', value: numStr, role: 'plain' }],
            den: [{ kind: 'text', value: denStr, role: 'plain' }],
            compact: true,
          },
        ],
      });
      i += logFracMatch[0].length;
      continue;
    }

    // 4. Logarithm with subscript base e.g. log₂, log₃, log₁₀, log_b
    const logSubMatch = /^log(?:_([a-zA-Z0-9]+)|([₀-₉]+))/.exec(rest);
    if (logSubMatch) {
      flush();
      const baseText = logSubMatch[1] ?? decodeChars(logSubMatch[2], SUB_MAP);
      nodes.push({ kind: 'text', value: 'log', role: 'plain' });
      nodes.push({
        kind: 'sub',
        children: [{ kind: 'text', value: baseText, role: 'plain' }],
      });
      i += logSubMatch[0].length;
      continue;
    }

    // 5. Sum to infinity S∞
    if (rest.startsWith('S∞')) {
      flush();
      nodes.push({ kind: 'text', value: 'S', role: 'plain' });
      nodes.push({ kind: 'sub', children: [{ kind: 'text', value: '∞', role: 'plain' }] });
      i += 2;
      continue;
    }

    // 6. Radical with parenthesized or bracketed radicand e.g. √(k² + 1), √[(x₂ − x₁)² + ...]
    if (rest.startsWith('√(') || rest.startsWith('√[')) {
      const endIdx = findMatchingClose(rest, 1);
      if (endIdx > 2) {
        flush();
        const inner = rest.slice(2, endIdx);
        nodes.push({
          kind: 'sqrt',
          radicand: parseMathAst(inner, insideCompact),
        });
        i += endIdx + 1;
        continue;
      }
    }

    // 7. Single-atom radical e.g. √2, √5, √1 620, √x
    const atomSqrtMatch = /^√(\d+(?:\s\d{3})*|[a-zA-Z]+)/.exec(rest);
    if (atomSqrtMatch) {
      flush();
      nodes.push({
        kind: 'sqrt',
        radicand: parseMathAst(atomSqrtMatch[1], insideCompact),
      });
      i += atomSqrtMatch[0].length;
      continue;
    }

    // 8. Parenthesized or bracketed sub-expression (recursively parse inner fractions/radicals!)
    if (rest[0] === '(' || rest[0] === '[') {
      const closeIdx = findMatchingClose(rest, 0);
      if (closeIdx > 0) {
        const inner = rest.slice(1, closeIdx);
        // Only recurse when inner contains math constructs that need AST structure
        if (/[/√∑⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸᵃᵇᵏᵐᵗ₀₁₂₃₄₅₆₇₈₉ₙₓₐᵢ½⅓⅔¼¾_^ÂĈÔŷ]|\u0302|\u0304|lim/.test(inner)) {
          flush();
          nodes.push({ kind: 'text', value: rest[0], role: 'plain' });
          nodes.push(...parseMathAst(inner, true));
          nodes.push({ kind: 'text', value: rest[closeIdx], role: 'plain' });
          i += closeIdx + 1;
          continue;
        }
      }
    }

    // 9. Unicode vulgar fractions (½, ⅓, ⅔, ¼, ¾) -> canonical stacked fraction!
    const vulgar = VULGAR_FRACS[rest[0]];
    if (vulgar) {
      flush();
      nodes.push({
        kind: 'frac',
        num: [{ kind: 'text', value: vulgar[0], role: 'plain' }],
        den: [{ kind: 'text', value: vulgar[1], role: 'plain' }],
        compact: true,
      });
      i += 1;
      continue;
    }

    // 10. Combining circumflex / macron accents (K̂, Ŝ₁, x̄) & precomposed angle/stat hats (Â, Ĉ, Ô, ŷ)
    if (i + 1 < input.length && (input[i + 1] === '\u0302' || input[i + 1] === '\u0304')) {
      flush();
      nodes.push({
        kind: 'accent',
        base: input[i],
        mark: input[i + 1] === '\u0302' ? 'hat' : 'bar',
      });
      i += 2;
      continue;
    }
    if (PRECOMPOSED_HATS[rest[0]]) {
      flush();
      nodes.push({
        kind: 'accent',
        base: PRECOMPOSED_HATS[rest[0]],
        mark: 'hat',
      });
      i += 1;
      continue;
    }

    // 11. Unicode fractional superscript e.g. x¹/³
    const supFracMatch = /^([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+)\/([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(rest);
    if (supFracMatch) {
      flush();
      const sNum = decodeChars(supFracMatch[1], SUP_MAP);
      const sDen = decodeChars(supFracMatch[2], SUP_MAP);
      nodes.push({
        kind: 'sup',
        children: [{ kind: 'text', value: `${sNum}/${sDen}`, role: 'plain' }],
      });
      i += supFracMatch[0].length;
      continue;
    }

    // 12. Unicode superscript runs (², ³, ²ˣ, ˣ⁺¹, ⁻²¹, ¹²⁹)
    const supMatch = /^[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸᵃᵇᵏᵐᵗ]+/.exec(rest);
    if (supMatch) {
      flush();
      nodes.push({
        kind: 'sup',
        children: [{ kind: 'text', value: decodeChars(supMatch[0], SUP_MAP), role: 'plain' }],
      });
      i += supMatch[0].length;
      continue;
    }

    // 13. Caret superscript e.g. b^y
    const caretMatch = /^\^([a-zA-Z0-9]+|\([^)]+\))/.exec(rest);
    if (caretMatch && i > 0 && /[a-zA-Z0-9)]/.test(input[i - 1])) {
      flush();
      const expRaw = stripOuterGrouping(caretMatch[1]);
      nodes.push({
        kind: 'sup',
        children: parseMathAst(expRaw, true),
      });
      i += caretMatch[0].length;
      continue;
    }

    // 14. Unicode subscript runs (₁, ₂, ₙ, ᵢ)
    const subMatch = /^[₀₁₂₃₄₅₆₇₈₉ₙₓₐᵢ]+/.exec(rest);
    if (subMatch) {
      flush();
      nodes.push({
        kind: 'sub',
        children: [{ kind: 'text', value: decodeChars(subMatch[0], SUB_MAP), role: 'plain' }],
      });
      i += subMatch[0].length;
      continue;
    }

    // 15. Underscore subscript e.g. m_QR, y_R, x_Q
    const underSubMatch = /^_([a-zA-Z0-9]+)/.exec(rest);
    if (underSubMatch && i > 0 && /[a-zA-Z0-9]/.test(input[i - 1])) {
      flush();
      nodes.push({
        kind: 'sub',
        children: [{ kind: 'text', value: underSubMatch[1], role: 'plain' }],
      });
      i += underSubMatch[0].length;
      continue;
    }

    buf += input[i];
    i++;
  }

  flush();
  return nodes;
}

/**
 * Canonical recursive mathematical parser shared by BOTH React `<MathText />`
 * and 3D WebGL Canvas `drawNodeLabelCanvas`, guaranteeing 100% identical
 * mathematical presentation across every surface in the application.
 */
export function parseMathAst(input: string, compact = false): MathNode[] {
  if (!input) return [];

  // Scan for the first top-level `/` (depth 0 outside `(...)` and `[...]`)
  let depth = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === '/' && depth === 0) {
      const bounds = findFractionBounds(input, i);
      if (bounds) {
        const before = input.slice(0, bounds.numStart);
        const numRaw = stripOuterGrouping(input.slice(bounds.numStart, bounds.numEnd));
        const denRaw = stripOuterGrouping(input.slice(bounds.denStart, bounds.denEnd));
        const after = input.slice(bounds.denEnd);

        const out: MathNode[] = [];
        if (before) {
          out.push(...parseWithoutTopLevelFractions(before, compact));
        }
        out.push({
          kind: 'frac',
          num: parseMathAst(numRaw, true),
          den: parseMathAst(denRaw, true),
          compact,
        });
        if (after) {
          out.push(...parseMathAst(after, compact));
        }
        return out;
      }
    }
  }

  return parseWithoutTopLevelFractions(input, compact);
}

/**
 * Returns true if the parsed AST contains stacked 2D math structures (fractions,
 * summation, or limit) that benefit from extra vertical breathing room on 3D node plates.
 */
export function hasStackedMathAst(nodes: MathNode[]): boolean {
  for (const n of nodes) {
    if (n.kind === 'frac' || n.kind === 'sigma' || n.kind === 'lim') return true;
    if (n.kind === 'sqrt' && hasStackedMathAst(n.radicand)) return true;
  }
  return false;
}
