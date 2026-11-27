import { parseMathAst, type MathNode } from './mathAst';

export interface MathBoxMetrics {
  width: number;
  ascent: number;
  descent: number;
}

export type MeasureTextFn = (text: string, fontPx: number, isKeyword?: boolean) => number;

interface MeasuredItem {
  node: MathNode;
  box: MathBoxMetrics;
  fontPx: number;
  children?: MeasuredRow;
  numRow?: MeasuredRow;
  denRow?: MeasuredRow;
  lowerRow?: MeasuredRow;
  upperRow?: MeasuredRow;
}

export interface MeasuredRow {
  items: MeasuredItem[];
  width: number;
  ascent: number;
  descent: number;
}

const FONT_FAMILY = '"Plus Jakarta Sans", system-ui, sans-serif';
const MONO_FAMILY = '"JetBrains Mono", monospace';

export function splitTopLevelMathTwoLines(text: string): [string, string] | null {
  const separators = [' , ', ', ', ' · ', ' ∪ ', ' or ', ' and ', ' = '];
  const mid = text.length / 2;
  let bestIdx = -1;
  let bestSep = '';
  let bestDist = Infinity;

  for (const sep of separators) {
    let depth = 0;
    for (let i = 0; i <= text.length - sep.length; i++) {
      const ch = text[i];
      if (ch === '(' || ch === '[') depth++;
      else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
      if (depth === 0 && text.slice(i, i + sep.length) === sep) {
        const dist = Math.abs(i + sep.length / 2 - mid);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
          bestSep = sep;
        }
      }
    }
    if (bestIdx !== -1) break;
  }

  if (bestIdx !== -1) {
    const trimmed = bestSep.trim();
    const left = text.slice(0, bestIdx).trim();
    const right = text.slice(bestIdx + bestSep.length).trim();
    if (trimmed === ',') {
      return [`${left},`, right];
    }
    return [left, `${trimmed} ${right}`];
  }

  // Fallback: split at nearest top-level space to midpoint
  let depth = 0;
  let spaceIdx = -1;
  let spaceDist = Infinity;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === ' ' && depth === 0) {
      const dist = Math.abs(i - mid);
      if (dist < spaceDist) {
        spaceDist = dist;
        spaceIdx = i;
      }
    }
  }
  if (spaceIdx > 0) {
    return [text.slice(0, spaceIdx).trim(), text.slice(spaceIdx + 1).trim()];
  }
  return null;
}

export function measureMathRow(
  nodes: MathNode[],
  fontPx: number,
  measureText: MeasureTextFn,
): MeasuredRow {
  const items: MeasuredItem[] = [];
  let totalW = 0;
  let maxAscent = fontPx * 0.52;
  let maxDescent = fontPx * 0.52;

  for (const node of nodes) {
    switch (node.kind) {
      case 'text': {
        const isKw = node.role === 'kw';
        const fSize = isKw ? Math.max(15, Math.round(fontPx * 0.78)) : fontPx;
        const displayVal = isKw ? ` ${node.value.trim().toUpperCase()} ` : node.value;
        const w = measureText(displayVal, fSize, isKw);
        const box: MathBoxMetrics = {
          width: w,
          ascent: fontPx * 0.52,
          descent: fontPx * 0.52,
        };
        items.push({ node, box, fontPx: fSize });
        totalW += box.width;
        break;
      }

      case 'frac': {
        const childPx = Math.max(18, Math.round(fontPx * (node.compact ? 0.72 : 0.78)));
        const numRow = measureMathRow(node.num, childPx, measureText);
        const denRow = measureMathRow(node.den, childPx, measureText);
        const padX = Math.max(6, Math.round(fontPx * 0.14));
        const marginX = Math.max(4, Math.round(fontPx * 0.08));
        const gapY = Math.max(4, Math.round(fontPx * 0.10));
        const barHalf = Math.max(1.4, fontPx * 0.032);
        const contentW = Math.max(numRow.width, denRow.width) + padX * 2;
        const box: MathBoxMetrics = {
          width: contentW + marginX * 2,
          ascent: barHalf + gapY + numRow.ascent + numRow.descent,
          descent: barHalf + gapY + denRow.ascent + denRow.descent,
        };
        items.push({ node, box, fontPx: childPx, numRow, denRow });
        totalW += box.width;
        maxAscent = Math.max(maxAscent, box.ascent);
        maxDescent = Math.max(maxDescent, box.descent);
        break;
      }

      case 'sqrt': {
        const inner = measureMathRow(node.radicand, fontPx, measureText);
        const hookW = Math.max(12, Math.round(fontPx * 0.54));
        const padLeft = Math.max(3, Math.round(fontPx * 0.08));
        const padRight = Math.max(5, Math.round(fontPx * 0.12));
        const topGap = Math.max(5, Math.round(fontPx * 0.12));
        const box: MathBoxMetrics = {
          width: hookW + padLeft + inner.width + padRight,
          ascent: inner.ascent + topGap,
          descent: inner.descent + Math.round(fontPx * 0.05),
        };
        items.push({ node, box, fontPx, children: inner });
        totalW += box.width;
        maxAscent = Math.max(maxAscent, box.ascent);
        maxDescent = Math.max(maxDescent, box.descent);
        break;
      }

      case 'sup': {
        const supPx = Math.max(15, Math.round(fontPx * 0.65));
        const children = measureMathRow(node.children, supPx, measureText);
        const shiftUp = Math.round(fontPx * 0.34);
        const box: MathBoxMetrics = {
          width: children.width + Math.max(2, Math.round(fontPx * 0.04)),
          ascent: Math.max(fontPx * 0.52, shiftUp + children.ascent),
          descent: fontPx * 0.46,
        };
        items.push({ node, box, fontPx: supPx, children });
        totalW += box.width;
        maxAscent = Math.max(maxAscent, box.ascent);
        break;
      }

      case 'sub': {
        const subPx = Math.max(14, Math.round(fontPx * 0.64));
        const children = measureMathRow(node.children, subPx, measureText);
        const shiftDown = Math.round(fontPx * 0.30);
        const box: MathBoxMetrics = {
          width: children.width + Math.max(2, Math.round(fontPx * 0.04)),
          ascent: fontPx * 0.46,
          descent: Math.max(fontPx * 0.52, shiftDown + children.descent),
        };
        items.push({ node, box, fontPx: subPx, children });
        totalW += box.width;
        maxDescent = Math.max(maxDescent, box.descent);
        break;
      }

      case 'accent': {
        const w = measureText(node.base, fontPx, false);
        const box: MathBoxMetrics = {
          width: w + Math.round(fontPx * 0.04),
          ascent: fontPx * 0.72,
          descent: fontPx * 0.52,
        };
        items.push({ node, box, fontPx });
        totalW += box.width;
        maxAscent = Math.max(maxAscent, box.ascent);
        break;
      }

      case 'sigma': {
        const limPx = Math.max(13, Math.round(fontPx * 0.55));
        const lowerRow = measureMathRow(node.lower, limPx, measureText);
        const upperRow = measureMathRow(node.upper, limPx, measureText);
        const symW = measureText('∑', Math.round(fontPx * 1.25), false);
        const w = Math.max(symW, lowerRow.width, upperRow.width) + Math.round(fontPx * 0.16);
        const gap = Math.max(2, Math.round(fontPx * 0.06));
        const box: MathBoxMetrics = {
          width: w,
          ascent: fontPx * 0.62 + gap + upperRow.ascent + upperRow.descent,
          descent: fontPx * 0.62 + gap + lowerRow.ascent + lowerRow.descent,
        };
        items.push({ node, box, fontPx, lowerRow, upperRow });
        totalW += box.width;
        maxAscent = Math.max(maxAscent, box.ascent);
        maxDescent = Math.max(maxDescent, box.descent);
        break;
      }

      case 'lim': {
        const subPx = Math.max(13, Math.round(fontPx * 0.56));
        const lowerRow = measureMathRow(node.sub, subPx, measureText);
        const limW = measureText('lim', fontPx, false);
        const w = Math.max(limW, lowerRow.width) + Math.round(fontPx * 0.14);
        const gap = Math.max(2, Math.round(fontPx * 0.06));
        const box: MathBoxMetrics = {
          width: w,
          ascent: fontPx * 0.52,
          descent: fontPx * 0.45 + gap + lowerRow.ascent + lowerRow.descent,
        };
        items.push({ node, box, fontPx, lowerRow });
        totalW += box.width;
        maxDescent = Math.max(maxDescent, box.descent);
        break;
      }
    }
  }

  return { items, width: totalW, ascent: maxAscent, descent: maxDescent };
}

export interface CanvasMathColors {
  primary: string;
  operator: string;
  relation: string;
  keyword: string;
}

function drawMeasuredRow(
  ctx: CanvasRenderingContext2D,
  row: MeasuredRow,
  startX: number,
  cy: number,
  baseFontPx: number,
  colors: CanvasMathColors,
): void {
  let x = startX;

  for (const item of row.items) {
    const { node, box, fontPx } = item;

    switch (node.kind) {
      case 'text': {
        const isKw = node.role === 'kw';
        const displayVal = isKw ? ` ${node.value.trim().toUpperCase()} ` : node.value;
        ctx.font = isKw ? `700 ${fontPx}px ${MONO_FAMILY}` : `700 ${fontPx}px ${FONT_FAMILY}`;
        ctx.fillStyle =
          node.role === 'op'
            ? colors.operator
            : node.role === 'rel'
              ? colors.relation
              : node.role === 'kw'
                ? colors.keyword
                : colors.primary;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(displayVal, x, cy);
        x += box.width;
        break;
      }

      case 'frac': {
        const numRow = item.numRow!;
        const denRow = item.denRow!;
        const marginX = Math.max(4, Math.round(baseFontPx * 0.08));
        const gapY = Math.max(4, Math.round(baseFontPx * 0.10));
        const barHalf = Math.max(1.4, baseFontPx * 0.032);
        const barThick = Math.max(2.6, baseFontPx * 0.062);
        const centerX = x + box.width / 2;

        // Crisp horizontal vinculum bar
        ctx.save();
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = barThick;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + marginX, cy);
        ctx.lineTo(x + box.width - marginX, cy);
        ctx.stroke();
        ctx.restore();

        const numCy = cy - barHalf - gapY - numRow.descent;
        const denCy = cy + barHalf + gapY + denRow.ascent;
        drawMeasuredRow(ctx, numRow, centerX - numRow.width / 2, numCy, fontPx, colors);
        drawMeasuredRow(ctx, denRow, centerX - denRow.width / 2, denCy, fontPx, colors);
        x += box.width;
        break;
      }

      case 'sqrt': {
        const inner = item.children!;
        const hookW = Math.max(12, Math.round(fontPx * 0.54));
        const padLeft = Math.max(3, Math.round(fontPx * 0.08));
        const padRight = Math.max(5, Math.round(fontPx * 0.12));
        const topGap = Math.max(5, Math.round(fontPx * 0.12));

        const topY = cy - inner.ascent - topGap * 0.65;
        const botY = cy + inner.descent;
        const midY = topY + (botY - topY) * 0.58;

        ctx.save();
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = Math.max(2.5, fontPx * 0.06);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x + hookW * 0.08, midY + (botY - midY) * 0.18);
        ctx.lineTo(x + hookW * 0.22, midY);
        ctx.lineTo(x + hookW * 0.48, botY);
        ctx.lineTo(x + hookW, topY);
        ctx.lineTo(x + box.width - padRight * 0.3, topY);
        ctx.stroke();
        ctx.restore();

        drawMeasuredRow(ctx, inner, x + hookW + padLeft, cy, fontPx, colors);
        x += box.width;
        break;
      }

      case 'sup': {
        const children = item.children!;
        const shiftUp = Math.round(baseFontPx * 0.34);
        drawMeasuredRow(ctx, children, x + Math.max(1, baseFontPx * 0.02), cy - shiftUp, fontPx, colors);
        x += box.width;
        break;
      }

      case 'sub': {
        const children = item.children!;
        const shiftDown = Math.round(baseFontPx * 0.30);
        drawMeasuredRow(ctx, children, x + Math.max(1, baseFontPx * 0.02), cy + shiftDown, fontPx, colors);
        x += box.width;
        break;
      }

      case 'accent': {
        ctx.font = `700 ${fontPx}px ${FONT_FAMILY}`;
        ctx.fillStyle = colors.primary;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const cxChar = x + box.width / 2;
        ctx.fillText(node.base, cxChar, cy);

        const isUpper = node.base === node.base.toUpperCase() && node.base !== node.base.toLowerCase();
        const hatBaseY = cy - fontPx * (isUpper ? 0.45 : 0.33);
        const halfSpan = fontPx * 0.20;
        ctx.save();
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = Math.max(2.2, fontPx * 0.055);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        if (node.mark === 'hat') {
          ctx.moveTo(cxChar - halfSpan, hatBaseY);
          ctx.lineTo(cxChar, hatBaseY - fontPx * 0.13);
          ctx.lineTo(cxChar + halfSpan, hatBaseY);
        } else {
          ctx.moveTo(cxChar - halfSpan, hatBaseY - fontPx * 0.04);
          ctx.lineTo(cxChar + halfSpan, hatBaseY - fontPx * 0.04);
        }
        ctx.stroke();
        ctx.restore();

        x += box.width;
        break;
      }

      case 'sigma': {
        const lowerRow = item.lowerRow!;
        const upperRow = item.upperRow!;
        const centerX = x + box.width / 2;
        const gap = Math.max(2, Math.round(fontPx * 0.06));
        ctx.font = `700 ${Math.round(fontPx * 1.25)}px ${FONT_FAMILY}`;
        ctx.fillStyle = colors.primary;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('∑', centerX, cy);

        const upCy = cy - fontPx * 0.62 - gap - upperRow.descent;
        const loCy = cy + fontPx * 0.62 + gap + lowerRow.ascent;
        drawMeasuredRow(ctx, upperRow, centerX - upperRow.width / 2, upCy, Math.round(fontPx * 0.55), colors);
        drawMeasuredRow(ctx, lowerRow, centerX - lowerRow.width / 2, loCy, Math.round(fontPx * 0.55), colors);
        x += box.width;
        break;
      }

      case 'lim': {
        const lowerRow = item.lowerRow!;
        const centerX = x + box.width / 2;
        const gap = Math.max(2, Math.round(fontPx * 0.06));
        ctx.font = `700 ${fontPx}px ${FONT_FAMILY}`;
        ctx.fillStyle = colors.primary;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('lim', centerX, cy);

        const loCy = cy + fontPx * 0.45 + gap + lowerRow.ascent;
        drawMeasuredRow(ctx, lowerRow, centerX - lowerRow.width / 2, loCy, Math.round(fontPx * 0.56), colors);
        x += box.width;
        break;
      }
    }
  }
}

export function drawMathExpressionToCanvas(
  ctx: CanvasRenderingContext2D,
  label: string,
  boxLeft: number,
  boxTop: number,
  boxWidth: number,
  boxHeight: number,
  colors: CanvasMathColors,
): void {
  const measureText: MeasureTextFn = (text, fPx, isKw) => {
    ctx.font = isKw ? `700 ${fPx}px ${MONO_FAMILY}` : `700 ${fPx}px ${FONT_FAMILY}`;
    return ctx.measureText(text).width;
  };

  const ast = parseMathAst(label);
  const startPx = label.length <= 3 ? 128 : label.length <= 8 ? 104 : 84;
  let singlePx = startPx;

  while (singlePx > 42) {
    const candidate = measureMathRow(ast, singlePx, measureText);
    if (candidate.width <= boxWidth && candidate.ascent + candidate.descent <= boxHeight) {
      break;
    }
    singlePx -= 4;
  }

  const measured = measureMathRow(ast, singlePx, measureText);
  if (measured.width <= boxWidth && measured.ascent + measured.descent <= boxHeight) {
    const centerY = boxTop + boxHeight / 2 + (measured.ascent - measured.descent) * 0.5;
    drawMeasuredRow(ctx, measured, boxLeft + (boxWidth - measured.width) / 2, centerY, singlePx, colors);
    return;
  }

  // Try two-line layout when expression is wide
  const twoLines = splitTopLevelMathTwoLines(label);
  if (twoLines) {
    const ast1 = parseMathAst(twoLines[0]);
    const ast2 = parseMathAst(twoLines[1]);
    let twoPx = 56;

    while (twoPx > 30) {
      const c1 = measureMathRow(ast1, twoPx, measureText);
      const c2 = measureMathRow(ast2, twoPx, measureText);
      const gap = Math.round(twoPx * 0.26);
      const totalH = c1.ascent + c1.descent + gap + c2.ascent + c2.descent;
      if (Math.max(c1.width, c2.width) <= boxWidth && totalH <= boxHeight) {
        break;
      }
      twoPx -= 3;
    }

    const r1 = measureMathRow(ast1, twoPx, measureText);
    const r2 = measureMathRow(ast2, twoPx, measureText);
    const lineGap = Math.round(twoPx * 0.24);
    const h1 = r1.ascent + r1.descent;
    const h2 = r2.ascent + r2.descent;
    const totalH = h1 + lineGap + h2;
    const blockStartTop = boxTop + (boxHeight - totalH) / 2;

    const drawClampedRow = (row: MeasuredRow, rowTop: number) => {
      const rowCy = rowTop + row.ascent;
      if (row.width <= boxWidth) {
        drawMeasuredRow(ctx, row, boxLeft + (boxWidth - row.width) / 2, rowCy, twoPx, colors);
      } else {
        const sx = boxWidth / row.width;
        ctx.save();
        ctx.translate(boxLeft + boxWidth / 2, rowCy);
        ctx.scale(sx, sx);
        drawMeasuredRow(ctx, row, -row.width / 2, 0, twoPx, colors);
        ctx.restore();
      }
    };

    drawClampedRow(r1, blockStartTop);
    drawClampedRow(r2, blockStartTop + h1 + lineGap);
    return;
  }

  // Single-line clamped fallback (for very tall single fractions)
  const totalH = measured.ascent + measured.descent;
  const scale = Math.min(1, boxWidth / Math.max(1, measured.width), boxHeight / Math.max(1, totalH));
  ctx.save();
  ctx.translate(boxLeft + boxWidth / 2, boxTop + boxHeight / 2);
  ctx.scale(scale, scale);
  drawMeasuredRow(
    ctx,
    measured,
    -measured.width / 2,
    (measured.ascent - measured.descent) * 0.5,
    singlePx,
    colors,
  );
  ctx.restore();
}
