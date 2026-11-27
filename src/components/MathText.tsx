import React from 'react';
import { parseMathAst, type MathNode } from '../game/mathAst';

interface MathTextProps {
  text: string;
  className?: string;
  /** When true, operators/subscripts inherit currentColor (ideal inside hover/locked/missed buttons). */
  inheritColor?: boolean;
}

function renderAstNodes(
  nodes: MathNode[],
  keyPrefix: string,
  inheritColor: boolean,
): React.ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;

    switch (node.kind) {
      case 'text': {
        if (node.role === 'op') {
          return (
            <span
              key={key}
              className={`font-semibold px-1.5 ${inheritColor ? '' : 'text-[#D1B675]'}`}
            >
              {node.value.trim()}
            </span>
          );
        }
        if (node.role === 'rel') {
          return (
            <span
              key={key}
              className={`font-semibold px-1.5 ${inheritColor ? '' : 'text-[#3DC5BD]'}`}
            >
              {node.value.trim()}
            </span>
          );
        }
        if (node.role === 'kw') {
          return (
            <span
              key={key}
              className={`text-[0.78em] uppercase tracking-wider font-mono-tech px-1.5 ${
                inheritColor ? 'opacity-75' : 'text-[#F2EEE6]/65'
              }`}
            >
              {node.value.trim()}
            </span>
          );
        }
        return <React.Fragment key={key}>{node.value}</React.Fragment>;
      }

      case 'frac': {
        return (
          <span
            key={key}
            className={`inline-flex flex-col items-center align-middle mx-[0.14em] leading-none ${
              node.compact ? 'text-[0.68em] -my-1' : 'text-[0.76em] -my-1.5'
            }`}
          >
            <span className="px-[0.22em] pb-[2px] inline-flex items-center justify-center whitespace-nowrap">
              {renderAstNodes(node.num, `${key}-n`, inheritColor)}
            </span>
            <span className="w-full border-t-[1.5px] border-current opacity-85" />
            <span className="px-[0.22em] pt-[2px] inline-flex items-center justify-center whitespace-nowrap">
              {renderAstNodes(node.den, `${key}-d`, inheritColor)}
            </span>
          </span>
        );
      }

      case 'sqrt': {
        return (
          <span
            key={key}
            className="inline-flex items-stretch align-middle mx-[0.08em] my-[1px]"
          >
            <svg
              viewBox="0 0 12 24"
              preserveAspectRatio="none"
              aria-hidden="true"
              className={`w-[0.58em] self-stretch shrink-0 overflow-visible ${
                inheritColor ? '' : 'text-[#F2EEE6]'
              }`}
            >
              <polyline
                points="0.8,14.5 2.6,13.2 5.4,22.8 11.4,0.8 12.2,0.8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                vectorEffect="non-scaling-stroke"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="border-t-[1.5px] border-current px-[0.18em] pt-[1px] leading-tight inline-flex items-center">
              {renderAstNodes(node.radicand, `${key}-r`, inheritColor)}
            </span>
          </span>
        );
      }

      case 'sup': {
        return (
          <sup
            key={key}
            className={`text-[0.68em] leading-none ml-[1px] font-semibold ${
              inheritColor ? '' : 'text-[#E6DEC8]'
            }`}
          >
            {renderAstNodes(node.children, `${key}-sup`, inheritColor)}
          </sup>
        );
      }

      case 'sub': {
        return (
          <sub
            key={key}
            className={`text-[0.68em] leading-none ml-[1px] ${
              inheritColor ? '' : 'text-[#D1B675]'
            }`}
          >
            {renderAstNodes(node.children, `${key}-sub`, inheritColor)}
          </sub>
        );
      }

      case 'accent': {
        const isUpper =
          node.base === node.base.toUpperCase() && node.base !== node.base.toLowerCase();
        return (
          <span
            key={key}
            className="inline-flex flex-col items-center align-baseline leading-none relative"
          >
            {node.mark === 'hat' ? (
              <svg
                viewBox="0 0 10 4"
                aria-hidden="true"
                className={`w-[0.54em] h-[0.22em] overflow-visible ${
                  isUpper ? '-mb-[0.06em]' : '-mb-[0.16em]'
                }`}
              >
                <polyline
                  points="1,3.5 5,0.6 9,3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <span
                aria-hidden="true"
                className={`w-[0.58em] border-t-[1.5px] border-current ${
                  isUpper ? '-mb-[0.04em]' : '-mb-[0.12em]'
                }`}
              />
            )}
            <span>{node.base}</span>
          </span>
        );
      }

      case 'sigma': {
        return (
          <span
            key={key}
            className="inline-flex flex-col items-center align-middle mx-1.5 leading-none"
          >
            <span className="text-[0.56em] pb-[1px] font-semibold">
              {renderAstNodes(node.upper, `${key}-up`, inheritColor)}
            </span>
            <span className="text-[1.28em] leading-none">∑</span>
            <span className="text-[0.56em] pt-[2px] font-semibold">
              {renderAstNodes(node.lower, `${key}-lo`, inheritColor)}
            </span>
          </span>
        );
      }

      case 'lim': {
        return (
          <span
            key={key}
            className="inline-flex flex-col items-center align-middle mr-1 leading-none"
          >
            <span className="tracking-tight">lim</span>
            <span
              className={`text-[0.58em] pt-[2px] whitespace-nowrap ${
                inheritColor ? 'opacity-90' : 'text-[#D1B675]'
              }`}
            >
              {renderAstNodes(node.sub, `${key}-lim`, inheritColor)}
            </span>
          </span>
        );
      }
    }
  });
}

/**
 * Publication-grade inline mathematical typesetter backed by the canonical `parseMathAst` AST
 * shared with the 3D WebGL diamond plates (`drawNodeLabelCanvas`).
 */
export const MathText: React.FC<MathTextProps> = ({
  text,
  className = '',
  inheritColor = false,
}) => {
  const ast = parseMathAst(text);

  return (
    <span
      className={`tabular-nums inline-flex flex-wrap items-center justify-center gap-y-0.5 ${className}`}
    >
      {renderAstNodes(ast, 'm', inheritColor)}
    </span>
  );
};
