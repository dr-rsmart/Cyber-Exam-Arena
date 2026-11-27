import React from 'react';
import { Maximize2, X } from 'lucide-react';
import type { ExamDiagramId } from '../game/types';
import { MathText } from './MathText';

interface DiagramSpec {
  title: string;
  badge: string;
  caption: string;
  render: () => React.ReactNode;
}

const SVG_BASE = 'w-full h-auto select-none';

const DIAGRAM_SPECS: Record<ExamDiagramId, DiagramSpec> = {
  'p1-q4-hyperbola': {
    title: 'Logarithmic Graph f(x) = log₁/₃(x)',
    badge: 'NSC P1 · Q4',
    caption: 'A is the x-intercept of f; point (3; t) lies on f in Quadrant IV.',
    render: () => (
      <svg viewBox="0 0 360 220" className={SVG_BASE}>
        <defs>
          <pattern id="grid-p1q4" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(56,189,248,0.08)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="360" height="220" rx="10" fill="url(#grid-p1q4)" />
        {/* Axes */}
        <line x1="36" y1="110" x2="334" y2="110" stroke="#64748b" strokeWidth="1.6" />
        <line x1="92" y1="18" x2="92" y2="202" stroke="#64748b" strokeWidth="1.6" />
        {/* Asymptote highlight on y-axis */}
        <line x1="92" y1="22" x2="92" y2="198" stroke="#22d3ee" strokeWidth="1.4" strokeDasharray="5 4" opacity="0.55" />
        <text x="328" y="103" fill="#94a3b8" fontSize="12" fontStyle="italic">x</text>
        <text x="99" y="27" fill="#94a3b8" fontSize="12" fontStyle="italic">y</text>
        <text x="78" y="124" fill="#94a3b8" fontSize="11">O</text>
        {/* Decreasing log curve f(x) = log_{1/3}(x): x=92+u*56, y=110 - (-ln(u)/ln(3))*48 */}
        <path
          d="M 101 24 Q 112 78, 148 110 Q 196 146, 318 176"
          fill="none"
          stroke="#22d3ee"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        {/* Point A on x-axis */}
        <circle cx="148" cy="110" r="4.2" fill="#fde047" />
        <text x="146" y="99" fill="#fde047" fontSize="12" fontWeight="700">A</text>
        {/* Point (3; t) */}
        <circle cx="260" cy="158" r="4.2" fill="#38bdf8" />
        <line x1="260" y1="110" x2="260" y2="158" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
        <text x="246" y="176" fill="#e2e8f0" fontSize="12" fontWeight="600">(3; t)</text>
        <text x="304" y="166" fill="#22d3ee" fontSize="13" fontWeight="700" fontStyle="italic">f</text>
      </svg>
    ),
  },

  'p1-q5-parabola-exp': {
    title: 'Parabola f & Hyperbola g(x) = −4/(x − 3) + 8',
    badge: 'NSC P1 · Q5',
    caption: 'Asymptotes of g intersect at turning point P of f; graphs meet at D(5; 6).',
    render: () => (
      <svg viewBox="0 0 360 230" className={SVG_BASE}>
        {/* Origin at (105, 165); scale sx=22, sy=12.5 => P(3,8)=(171,65), M(-1,0)=(83,165), (7,0)=(259,165), D(5,6)=(215,90), T(3.5,0)=(182,165) */}
        <line x1="24" y1="165" x2="338" y2="165" stroke="#64748b" strokeWidth="1.6" />
        <line x1="105" y1="16" x2="105" y2="214" stroke="#64748b" strokeWidth="1.6" />
        <text x="330" y="158" fill="#94a3b8" fontSize="12" fontStyle="italic">x</text>
        <text x="112" y="26" fill="#94a3b8" fontSize="12" fontStyle="italic">y</text>
        <text x="92" y="179" fill="#94a3b8" fontSize="11">O</text>

        {/* Dashed asymptotes x=3 (171) and y=8 (65) */}
        <line x1="171" y1="16" x2="171" y2="214" stroke="#f59e0b" strokeWidth="1.4" strokeDasharray="5 4" opacity="0.8" />
        <line x1="28" y1="65" x2="334" y2="65" stroke="#f59e0b" strokeWidth="1.4" strokeDasharray="5 4" opacity="0.8" />

        {/* Downward parabola f: y = -0.5(x-3)^2 + 8 */}
        <path
          d="M 68 202 Q 171 -72, 274 202"
          fill="none"
          stroke="#22d3ee"
          strokeWidth="2.6"
        />
        <text x="64" y="192" fill="#22d3ee" fontSize="13" fontWeight="700" fontStyle="italic">f</text>

        {/* Hyperbola g(x) = -4/(x-3) + 8: upper-left branch (x<3, y>8) & lower-right branch (x>3, y<8) */}
        <path
          d="M 55 54 Q 145 56, 161 18"
          fill="none"
          stroke="#a855f7"
          strokeWidth="2.5"
        />
        <path
          d="M 177 210 Q 183 102, 326 74"
          fill="none"
          stroke="#a855f7"
          strokeWidth="2.5"
        />
        <text x="316" y="89" fill="#c084fc" fontSize="13" fontWeight="700" fontStyle="italic">g</text>

        {/* Key labeled points (unspoiled) */}
        <circle cx="171" cy="65" r="4.2" fill="#fde047" />
        <text x="176" y="57" fill="#fde047" fontSize="12" fontWeight="700">P</text>

        <circle cx="83" cy="165" r="3.8" fill="#22d3ee" />
        <text x="72" y="156" fill="#e2e8f0" fontSize="11" fontWeight="700">M</text>

        <circle cx="182" cy="165" r="3.8" fill="#c084fc" />
        <text x="186" y="180" fill="#e2e8f0" fontSize="11" fontWeight="700">T</text>

        <circle cx="215" cy="90" r="4.2" fill="#34d399" />
        <text x="222" y="94" fill="#6ee7b7" fontSize="11.5" fontWeight="700">D(5; 6)</text>
      </svg>
    ),
  },

  'p1-q6-functions': {
    title: 'Hyperbola f(x) = a/(x + p) + q & Line g(x) = x + c',
    badge: 'NSC P1 · Q6',
    caption: 'Vertical asymptote passes through x-intercept of g; f & g meet on negative y-axis and in QI.',
    render: () => (
      <svg viewBox="0 0 360 225" className={SVG_BASE}>
        {/* Origin (140, 108); scale 28 px/unit => x=2 at 196, y=-1 at 136, (0,-2) at (140,164), (2,0) at (196,108), (3,1) at (224,80) */}
        <line x1="28" y1="108" x2="334" y2="108" stroke="#64748b" strokeWidth="1.6" />
        <line x1="140" y1="16" x2="140" y2="210" stroke="#64748b" strokeWidth="1.6" />
        <text x="326" y="101" fill="#94a3b8" fontSize="12" fontStyle="italic">x</text>
        <text x="147" y="26" fill="#94a3b8" fontSize="12" fontStyle="italic">y</text>
        <text x="126" y="122" fill="#94a3b8" fontSize="11">O</text>

        {/* Dashed asymptotes of f */}
        <line x1="196" y1="16" x2="196" y2="210" stroke="#f59e0b" strokeWidth="1.4" strokeDasharray="5 4" opacity="0.82" />
        <line x1="28" y1="136" x2="334" y2="136" stroke="#f59e0b" strokeWidth="1.4" strokeDasharray="5 4" opacity="0.82" />

        {/* Straight line g(x) = x - 2 */}
        <line x1="98" y1="206" x2="288" y2="16" stroke="#38bdf8" strokeWidth="2.3" />
        <text x="292" y="28" fill="#38bdf8" fontSize="13" fontWeight="700" fontStyle="italic">g</text>

        {/* Hyperbola f(x) = 2/(x-2) - 1 */}
        <path
          d="M 34 148 Q 162 152, 184 208"
          fill="none"
          stroke="#22d3ee"
          strokeWidth="2.6"
        />
        <path
          d="M 206 20 Q 214 118, 328 128"
          fill="none"
          stroke="#22d3ee"
          strokeWidth="2.6"
        />
        <text x="316" y="122" fill="#22d3ee" fontSize="13" fontWeight="700" fontStyle="italic">f</text>

        {/* Unlabeled intersection markers */}
        <circle cx="140" cy="164" r="3.8" fill="#fde047" />
        <circle cx="196" cy="108" r="3.8" fill="#f59e0b" />
        <circle cx="224" cy="80" r="3.8" fill="#fde047" />
      </svg>
    ),
  },

  'p1-q9-cubic': {
    title: 'Cubic Graph f(x) = x³ − 8x² + 5x + 14',
    badge: 'NSC P1 · Q9',
    caption: 'x-intercepts A, B(2; 0), C and turning points D (local max) and E (local min).',
    render: () => (
      <svg viewBox="0 0 360 225" className={SVG_BASE}>
        {/* Origin (98, 108); roots at A(-1), B(2), C(7); D(0.33, 14.8), E(5, -36) */}
        <line x1="24" y1="108" x2="338" y2="108" stroke="#64748b" strokeWidth="1.6" />
        <line x1="98" y1="16" x2="98" y2="212" stroke="#64748b" strokeWidth="1.6" />
        <text x="330" y="101" fill="#94a3b8" fontSize="12" fontStyle="italic">x</text>
        <text x="105" y="26" fill="#94a3b8" fontSize="12" fontStyle="italic">y</text>
        <text x="85" y="122" fill="#94a3b8" fontSize="11">O</text>

        <path
          d="M 48 192 C 62 110, 88 42, 108 42 C 132 42, 192 190, 238 190 C 268 190, 294 128, 314 26"
          fill="none"
          stroke="#f43f5e"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <text x="318" y="38" fill="#fb7185" fontSize="13" fontWeight="700" fontStyle="italic">f</text>

        {/* Roots A, B, C and Turning Points D, E */}
        <circle cx="69" cy="108" r="3.8" fill="#fde047" />
        <text x="55" y="101" fill="#fde047" fontSize="12" fontWeight="700">A</text>

        <circle cx="154" cy="108" r="3.8" fill="#fde047" />
        <text x="158" y="101" fill="#fde047" fontSize="12" fontWeight="700">B</text>

        <circle cx="295" cy="108" r="3.8" fill="#fde047" />
        <text x="301" y="122" fill="#fde047" fontSize="12" fontWeight="700">C</text>

        <circle cx="108" cy="42" r="4" fill="#22d3ee" />
        <text x="114" y="37" fill="#22d3ee" fontSize="12" fontWeight="700">D</text>

        <circle cx="238" cy="190" r="4" fill="#22d3ee" />
        <text x="235" y="207" fill="#22d3ee" fontSize="12" fontWeight="700">E</text>
      </svg>
    ),
  },

  'p1-q10-optimization': {
    title: 'Rectangular Metal Sheet → Open Cylinder',
    badge: 'NSC P1 · Q10',
    caption: 'Perimeter of sheet is 50 cm; side x rolls into the circular circumference of the open cylinder.',
    render: () => (
      <svg viewBox="0 0 360 200" className={SVG_BASE}>
        {/* Left: flat rectangular sheet */}
        <rect
          x="30"
          y="52"
          width="124"
          height="96"
          rx="3"
          fill="rgba(34,211,238,0.10)"
          stroke="#22d3ee"
          strokeWidth="2.2"
        />
        <text x="92" y="42" textAnchor="middle" fill="#fde047" fontSize="13" fontWeight="700" fontStyle="italic">x</text>
        <text x="164" y="104" fill="#38bdf8" fontSize="13" fontWeight="700" fontStyle="italic">h</text>
        <text x="92" y="168" textAnchor="middle" fill="#94a3b8" fontSize="10.5">Flat sheet (P = 50 cm)</text>

        {/* Center arrow */}
        <line x1="184" y1="100" x2="222" y2="100" stroke="#f59e0b" strokeWidth="2.4" />
        <polygon points="222,94 234,100 222,106" fill="#f59e0b" />
        <text x="208" y="88" textAnchor="middle" fill="#fbbf24" fontSize="10">roll</text>

        {/* Right: open right circular cylinder */}
        <ellipse cx="292" cy="56" rx="36" ry="13" fill="rgba(168,85,247,0.16)" stroke="#c084fc" strokeWidth="2.2" />
        <line x1="256" y1="56" x2="256" y2="144" stroke="#c084fc" strokeWidth="2.2" />
        <line x1="328" y1="56" x2="328" y2="144" stroke="#c084fc" strokeWidth="2.2" />
        <path d="M 256 144 A 36 13 0 0 0 328 144" fill="none" stroke="#c084fc" strokeWidth="2.2" />
        <path d="M 256 144 A 36 13 0 0 1 328 144" fill="none" stroke="#c084fc" strokeWidth="1.2" strokeDasharray="4 3" opacity="0.6" />
        <text x="292" y="34" textAnchor="middle" fill="#fde047" fontSize="12" fontWeight="700">circumference = x</text>
        <text x="338" y="104" fill="#38bdf8" fontSize="13" fontWeight="700" fontStyle="italic">h</text>
        <text x="292" y="172" textAnchor="middle" fill="#94a3b8" fontSize="10.5">Open top &amp; bottom</text>
      </svg>
    ),
  },

  'p1-q11-venn': {
    title: 'Contingency Table · Drink Preference (N = 210)',
    badge: 'NSC P1 · Q11.1',
    caption: 'Preference (Juice vs Energy Drinks) is independent of gender.',
    render: () => (
      <div className="overflow-x-auto rounded-lg border border-cyan-400/25 bg-slate-950/80 p-2">
        <table className="w-full text-center font-mono text-xs text-slate-200 border-collapse">
          <thead>
            <tr className="border-b border-cyan-400/30 text-[10px] uppercase tracking-wider text-cyan-300">
              <th className="py-1.5 px-2 text-left">Gender</th>
              <th className="py-1.5 px-2">Juice</th>
              <th className="py-1.5 px-2">Energy Drinks</th>
              <th className="py-1.5 px-2 text-amber-300">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            <tr>
              <td className="py-1.5 px-2 text-left font-semibold text-slate-300">Females</td>
              <td className="py-1.5 px-2 font-bold text-amber-300 italic">a</td>
              <td className="py-1.5 px-2 font-bold text-amber-300 italic">b</td>
              <td className="py-1.5 px-2 font-bold text-amber-300 italic">c</td>
            </tr>
            <tr>
              <td className="py-1.5 px-2 text-left font-semibold text-slate-300">Males</td>
              <td className="py-1.5 px-2 text-cyan-200">36</td>
              <td className="py-1.5 px-2 text-cyan-200">54</td>
              <td className="py-1.5 px-2 font-semibold text-emerald-300">90</td>
            </tr>
            <tr className="bg-slate-900/80 font-bold">
              <td className="py-1.5 px-2 text-left text-amber-300">Total</td>
              <td className="py-1.5 px-2 text-amber-300 italic">e</td>
              <td className="py-1.5 px-2 text-amber-300 italic">d</td>
              <td className="py-1.5 px-2 text-emerald-300">210</td>
            </tr>
          </tbody>
        </table>
      </div>
    ),
  },

  'p2-q1-stats': {
    title: 'Used Cars Data · Age x vs Selling Price y',
    badge: 'NSC P2 · Q1',
    caption: '11 cars of the same model: Age x (years) and Selling Price y (Rands).',
    render: () => {
      const cars: [number, number][] = [
        [2, 293000],
        [3, 265000],
        [3, 256000],
        [4, 219000],
        [4, 241000],
        [4, 246000],
        [6, 226000],
        [6, 176000],
        [7, 154000],
        [7, 180000],
        [8, 148000],
      ];
      return (
        <div className="space-y-2">
          <div className="overflow-x-auto rounded-lg border border-cyan-400/25 bg-slate-950/85 p-1.5">
            <table className="w-full text-center font-mono text-[10px] text-slate-200">
              <tbody>
                <tr className="border-b border-slate-800 text-cyan-300">
                  <td className="py-1 px-1 text-left font-bold">Age x</td>
                  {cars.map(([x], idx) => (
                    <td key={`x-${idx}`} className="py-1 px-1 font-semibold">{x}</td>
                  ))}
                </tr>
                <tr className="text-amber-200">
                  <td className="py-1 px-1 text-left font-bold text-amber-300">y (R&apos;k)</td>
                  {cars.map(([, y], idx) => (
                    <td key={`y-${idx}`} className="py-1 px-0.5">{y / 1000}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <svg viewBox="0 0 360 135" className={SVG_BASE}>
            <line x1="44" y1="114" x2="340" y2="114" stroke="#64748b" strokeWidth="1.4" />
            <line x1="44" y1="12" x2="44" y2="114" stroke="#64748b" strokeWidth="1.4" />
            <text x="330" y="129" fill="#94a3b8" fontSize="10">Age x (yrs)</text>
            <text x="8" y="22" fill="#94a3b8" fontSize="9.5">R&apos;k</text>
            {[2, 4, 6, 8].map((xv) => {
              const cx = 44 + (xv / 9) * 280;
              return (
                <g key={xv}>
                  <line x1={cx} y1="114" x2={cx} y2="118" stroke="#64748b" />
                  <text x={cx} y="128" textAnchor="middle" fill="#94a3b8" fontSize="9.5">{xv}</text>
                </g>
              );
            })}
            {[150, 200, 250, 300].map((yv) => {
              const cy = 114 - ((yv - 120) / 200) * 96;
              return (
                <g key={yv}>
                  <line x1="40" y1={cy} x2="336" y2={cy} stroke="rgba(148,163,184,0.12)" />
                  <text x="36" y={cy + 3} textAnchor="end" fill="#94a3b8" fontSize="9">{yv}</text>
                </g>
              );
            })}
            {cars.map(([x, y], idx) => {
              const cx = 44 + (x / 9) * 280;
              const cy = 114 - ((y / 1000 - 120) / 200) * 96;
              return <circle key={idx} cx={cx} cy={cy} r="3.6" fill="#22d3ee" stroke="#083344" strokeWidth="1" />;
            })}
          </svg>
        </div>
      );
    },
  },

  'p2-q2-regression': {
    title: 'Clinic Waiting Time · Cumulative Frequency',
    badge: 'NSC P2 · Q2.1',
    caption: 'Waiting time t (in minutes) recorded at a local clinic.',
    render: () => (
      <div className="overflow-x-auto rounded-lg border border-cyan-400/25 bg-slate-950/80 p-2">
        <table className="w-full text-center font-mono text-xs text-slate-200">
          <thead>
            <tr className="border-b border-cyan-400/30 text-[10px] uppercase tracking-wider text-cyan-300">
              <th className="py-1.5 px-3 text-left">Waiting Time (min)</th>
              <th className="py-1.5 px-3 text-right">Cumulative Frequency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {[
              ['0 < t ≤ 20', 16],
              ['0 < t ≤ 40', 40],
              ['0 < t ≤ 60', 59],
              ['0 < t ≤ 80', 67],
              ['0 < t ≤ 100', 70],
            ].map(([interval, cf]) => (
              <tr key={String(interval)}>
                <td className="py-1 px-3 text-left text-slate-300">{interval}</td>
                <td className="py-1 px-3 text-right font-bold text-amber-300">{cf}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
  },

  'p2-q3-analytical-triangle': {
    title: 'Parallelogram PQRS with Altitude PT ⊥ QR',
    badge: 'NSC P2 · Q3',
    caption: 'P(−1; 8), Q(−4; −6), R(12; 2); T lies on QR such that PT ⊥ QR.',
    render: () => (
      <svg viewBox="0 0 360 225" className={SVG_BASE}>
        {/* Scale: cx = 110 + x*12.5, cy = 148 - y*7.5 => P(-1,8)=(97.5,88), Q(-4,-6)=(60,193), R(12,2)=(260,133), S(15,16)=(297.5,28), T(4,-2)=(160,163) */}
        <line x1="24" y1="148" x2="340" y2="148" stroke="#64748b" strokeWidth="1.5" />
        <line x1="110" y1="14" x2="110" y2="214" stroke="#64748b" strokeWidth="1.5" />
        <text x="332" y="142" fill="#94a3b8" fontSize="11" fontStyle="italic">x</text>
        <text x="116" y="24" fill="#94a3b8" fontSize="11" fontStyle="italic">y</text>
        <text x="98" y="161" fill="#94a3b8" fontSize="10.5">O</text>

        {/* Parallelogram PQRS */}
        <polygon
          points="97.5,88 60,193 260,133 297.5,28"
          fill="rgba(245,158,11,0.10)"
          stroke="#f59e0b"
          strokeWidth="2.3"
        />

        {/* Altitude PT perpendicular to QR */}
        <line x1="97.5" y1="88" x2="160" y2="163" stroke="#22d3ee" strokeWidth="2" strokeDasharray="4 3" />
        {/* Right-angle marker at T(160, 163) */}
        <polyline points="154,156 162,153.6 167.5,160.7" fill="none" stroke="#22d3ee" strokeWidth="1.6" />

        <circle cx="97.5" cy="88" r="3.8" fill="#fde047" />
        <text x="42" y="86" fill="#fde047" fontSize="11.5" fontWeight="700">P(−1; 8)</text>

        <circle cx="60" cy="193" r="3.8" fill="#fde047" />
        <text x="30" y="210" fill="#fde047" fontSize="11.5" fontWeight="700">Q(−4; −6)</text>

        <circle cx="260" cy="133" r="3.8" fill="#fde047" />
        <text x="266" y="138" fill="#fde047" fontSize="11.5" fontWeight="700">R(12; 2)</text>

        <circle cx="297.5" cy="28" r="3.8" fill="#38bdf8" />
        <text x="304" y="31" fill="#38bdf8" fontSize="12" fontWeight="700">S</text>

        <circle cx="160" cy="163" r="3.8" fill="#22d3ee" />
        <text x="163" y="177" fill="#22d3ee" fontSize="12" fontWeight="700">T</text>
      </svg>
    ),
  },

  'p2-q4-analytical-circle': {
    title: 'Circle Centre M(p; q) & Tangents AC, BC',
    badge: 'NSC P2 · Q4',
    caption: 'Vertical line MDEC ∥ y-axis; E(−6; −1) on circle; AD = q − 1; AC & BC are tangents.',
    render: () => (
      <svg viewBox="0 0 360 235" className={SVG_BASE}>
        {/* Scale 16 px/unit, Origin (268, 154): M(-6,4)=(172,90), r=80, A(-9,0)=(124,154), D(-6,0)=(172,154), B(-3,0)=(220,154), E(-6,-1)=(172,170), C(-6,-2.25)=(172,190) */}
        <line x1="28" y1="154" x2="326" y2="154" stroke="#64748b" strokeWidth="1.5" />
        <line x1="268" y1="12" x2="268" y2="222" stroke="#64748b" strokeWidth="1.5" />
        <text x="318" y="147" fill="#94a3b8" fontSize="11" fontStyle="italic">x</text>
        <text x="275" y="22" fill="#94a3b8" fontSize="11" fontStyle="italic">y</text>
        <text x="273" y="167" fill="#94a3b8" fontSize="10.5">O</text>

        {/* Circle centre M(172, 90), r = 80 */}
        <circle cx="172" cy="90" r="80" fill="rgba(56,189,248,0.07)" stroke="#22d3ee" strokeWidth="2.3" />

        {/* Vertical line M - D - E - C */}
        <line x1="172" y1="76" x2="172" y2="212" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 3" />
        <rect x="172" y="145" width="9" height="9" fill="none" stroke="#94a3b8" strokeWidth="1.3" />

        {/* Tangents AC and BC extended slightly */}
        <line x1="108" y1="142" x2="184" y2="199" stroke="#f59e0b" strokeWidth="2.2" />
        <line x1="236" y1="142" x2="160" y2="199" stroke="#f59e0b" strokeWidth="2.2" />

        {/* Radius AM dashed for Q4.2 visual clarity */}
        <line x1="172" y1="90" x2="124" y2="154" stroke="#38bdf8" strokeWidth="1.3" strokeDasharray="3 3" opacity="0.7" />

        <circle cx="172" cy="90" r="3.8" fill="#fde047" />
        <text x="180" y="92" fill="#fde047" fontSize="11.5" fontWeight="700">M(p; q)</text>

        <circle cx="124" cy="154" r="3.6" fill="#22d3ee" />
        <text x="108" y="149" fill="#e2e8f0" fontSize="11.5" fontWeight="700">A</text>

        <circle cx="172" cy="154" r="3.4" fill="#e2e8f0" />
        <text x="159" y="149" fill="#cbd5e1" fontSize="11" fontWeight="700">D</text>

        <circle cx="220" cy="154" r="3.6" fill="#22d3ee" />
        <text x="225" y="149" fill="#e2e8f0" fontSize="11.5" fontWeight="700">B</text>

        <circle cx="172" cy="170" r="3.6" fill="#34d399" />
        <text x="181" y="175" fill="#6ee7b7" fontSize="11" fontWeight="700">E(−6; −1)</text>

        <circle cx="172" cy="190" r="3.8" fill="#f59e0b" />
        <text x="156" y="206" fill="#fbbf24" fontSize="12" fontWeight="700">C</text>
      </svg>
    ),
  },

  'p2-q5-cartesian-trig': {
    title: 'Reference Right Triangle · tan 50° = k',
    badge: 'NSC P2 · Q5.1',
    caption: 'Without a calculator: express trigonometric ratios in terms of k.',
    render: () => (
      <svg viewBox="0 0 360 195" className={SVG_BASE}>
        <polygon
          points="86,156 254,156 254,36"
          fill="rgba(168,85,247,0.12)"
          stroke="#c084fc"
          strokeWidth="2.4"
        />
        <rect x="241" y="143" width="13" height="13" fill="none" stroke="#c084fc" strokeWidth="1.5" />
        {/* Angle 50° arc */}
        <path d="M 122 156 A 36 36 0 0 0 115 135" fill="none" stroke="#fde047" strokeWidth="1.8" />
        <text x="128" y="148" fill="#fde047" fontSize="12" fontWeight="700">50°</text>
        {/* Angle 40° arc */}
        <path d="M 235 50 A 24 24 0 0 0 254 60" fill="none" stroke="#22d3ee" strokeWidth="1.6" />
        <text x="218" y="72" fill="#22d3ee" fontSize="11.5" fontWeight="700">40°</text>
        {/* Sides */}
        <text x="170" y="176" textAnchor="middle" fill="#e2e8f0" fontSize="13" fontWeight="700">1</text>
        <text x="268" y="102" fill="#fde047" fontSize="14" fontWeight="700" fontStyle="italic">k</text>
        <text x="154" y="86" fill="#94a3b8" fontSize="12" fontStyle="italic">r = ?</text>
      </svg>
    ),
  },

  'p2-q6-trig-graphs': {
    title: 'Trigonometric Graph f(x) = cos 2x on [−135°; 135°]',
    badge: 'NSC P2 · Q7',
    caption: 'f(x) = cos 2x is drawn; g(x) = tan 2x − 1 is defined on the same interval [−135°; 135°].',
    render: () => {
      // Origin (180, 110); x: 180 + deg * (135/135) => 1 px/deg? Let's use 0.95 px/deg => -135 at 51.75, +135 at 308.25; y: 110 - y*42
      const pts: string[] = [];
      for (let deg = -135; deg <= 135; deg += 3) {
        const x = 180 + deg * 0.95;
        const y = 110 - Math.cos((2 * deg * Math.PI) / 180) * 44;
        pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      }
      return (
        <svg viewBox="0 0 360 220" className={SVG_BASE}>
          {[-2, -1, 1, 2].map((yv) => {
            const cy = 110 - yv * 44;
            return (
              <g key={yv}>
                <line x1="40" y1={cy} x2="320" y2={cy} stroke="rgba(148,163,184,0.12)" />
                <text x="174" y={cy + 4} textAnchor="end" fill="#94a3b8" fontSize="9.5">{yv}</text>
              </g>
            );
          })}
          <line x1="34" y1="110" x2="332" y2="110" stroke="#64748b" strokeWidth="1.5" />
          <line x1="180" y1="14" x2="180" y2="206" stroke="#64748b" strokeWidth="1.5" />
          {[-135, -90, -45, 45, 90, 135].map((deg) => {
            const cx = 180 + deg * 0.95;
            return (
              <g key={deg}>
                <line x1={cx} y1="107" x2={cx} y2="113" stroke="#94a3b8" />
                <text x={cx} y="125" textAnchor="middle" fill="#94a3b8" fontSize="9">{deg}°</text>
              </g>
            );
          })}
          <polyline points={pts.join(' ')} fill="none" stroke="#22d3ee" strokeWidth="2.6" />
          <text x="228" y="72" fill="#22d3ee" fontSize="13" fontWeight="700" fontStyle="italic">f</text>
        </svg>
      );
    },
  },

  'p2-q7-3d-trig': {
    title: '3D Open Laptop · Screen ABCD & Keyboard KBCL',
    badge: 'NSC P2 · Q8',
    caption: 'Screen Area = 648 cm², BC = 2AB, BK = AB, KB̂C = 104°, BK̂C = 52.6°.',
    render: () => (
      <svg viewBox="0 0 360 225" className={SVG_BASE}>
        {/* Upright screen ABCD: A(122,28), D(286,28), C(286,118), B(122,118) */}
        <polygon
          points="122,28 286,28 286,118 122,118"
          fill="rgba(34,211,238,0.11)"
          stroke="#22d3ee"
          strokeWidth="2.2"
        />
        {/* Keyboard KBCL: B(122,118), C(286,118), L(226,192), K(62,192) */}
        <polygon
          points="122,118 286,118 226,192 62,192"
          fill="rgba(168,85,247,0.12)"
          stroke="#c084fc"
          strokeWidth="2.2"
        />
        {/* Diagonals & slanted chord AK, AC, KC */}
        <line x1="122" y1="28" x2="286" y2="118" stroke="#38bdf8" strokeWidth="1.9" strokeDasharray="5 3" />
        <line x1="122" y1="28" x2="62" y2="192" stroke="#fde047" strokeWidth="2" />
        <line x1="62" y1="192" x2="286" y2="118" stroke="#f59e0b" strokeWidth="2" />

        {/* Labels */}
        <text x="114" y="22" fill="#e2e8f0" fontSize="12" fontWeight="700">A</text>
        <text x="291" y="24" fill="#e2e8f0" fontSize="12" fontWeight="700">D</text>
        <text x="108" y="116" fill="#e2e8f0" fontSize="12" fontWeight="700">B</text>
        <text x="292" y="122" fill="#e2e8f0" fontSize="12" fontWeight="700">C</text>
        <text x="46" y="198" fill="#fde047" fontSize="12" fontWeight="700">K</text>
        <text x="232" y="202" fill="#e2e8f0" fontSize="12" fontWeight="700">L</text>

        <text x="206" y="54" textAnchor="middle" fill="#67e8f9" fontSize="10.5" fontWeight="600">648 cm²</text>
        <text x="132" y="135" fill="#fde047" fontSize="10.5" fontWeight="700">104°</text>
        <text x="92" y="182" fill="#fbbf24" fontSize="10.5" fontWeight="700">52.6°</text>
      </svg>
    ),
  },

  'p2-q8-circle-thm': {
    title: 'Circle Centre O · Prove TÔP = 2TK̂P',
    badge: 'NSC P2 · Q9.1',
    caption: 'O is the centre of the circle passing through T, K, and P.',
    render: () => (
      <svg viewBox="0 0 360 220" className={SVG_BASE}>
        {/* Circle cx=180, cy=112, r=82; K(180,30), T(110,155), P(250,155) */}
        <circle cx="180" cy="112" r="82" fill="rgba(244,63,94,0.06)" stroke="#fb7185" strokeWidth="2.3" />
        <line x1="180" y1="30" x2="110" y2="155" stroke="#22d3ee" strokeWidth="2.1" />
        <line x1="180" y1="30" x2="250" y2="155" stroke="#22d3ee" strokeWidth="2.1" />
        <line x1="180" y1="112" x2="110" y2="155" stroke="#fde047" strokeWidth="2.1" />
        <line x1="180" y1="112" x2="250" y2="155" stroke="#fde047" strokeWidth="2.1" />
        <circle cx="180" cy="112" r="3.8" fill="#fde047" />
        <text x="176" y="103" fill="#fde047" fontSize="12" fontWeight="700">O</text>
        <text x="176" y="21" fill="#e2e8f0" fontSize="12" fontWeight="700">K</text>
        <text x="94" y="166" fill="#e2e8f0" fontSize="12" fontWeight="700">T</text>
        <text x="256" y="166" fill="#e2e8f0" fontSize="12" fontWeight="700">P</text>
      </svg>
    ),
  },

  'p2-q8-circle-thm-2': {
    title: 'Diameter PF, Tangent FM & Secant OLM',
    badge: 'NSC P2 · Q9.2',
    caption: 'O is the centre, PF is a diameter, FM is a tangent at F, OLM is straight, and P̂ = 32°.',
    render: () => (
      <svg viewBox="0 0 360 230" className={SVG_BASE}>
        {/* Circle cx=140, cy=122, r=78 => F(140,44) top, P(140,200) bottom; O2=64 deg from OF => L(140+78*sin64, 122-78*cos64)=(210,88); M on y=44 => x=140+78*tan64=300 => M(300,44) */}
        <circle cx="140" cy="122" r="78" fill="rgba(34,211,238,0.06)" stroke="#22d3ee" strokeWidth="2.3" />
        {/* Vertical diameter PF */}
        <line x1="140" y1="44" x2="140" y2="200" stroke="#e2e8f0" strokeWidth="2.1" />
        {/* Horizontal tangent FM */}
        <line x1="112" y1="44" x2="314" y2="44" stroke="#f59e0b" strokeWidth="2.3" />
        {/* Straight secant OLM */}
        <line x1="140" y1="122" x2="300" y2="44" stroke="#38bdf8" strokeWidth="2.1" />
        {/* Chord PL */}
        <line x1="140" y1="200" x2="210" y2="88" stroke="#c084fc" strokeWidth="2" />

        <circle cx="140" cy="122" r="3.8" fill="#fde047" />
        <text x="123" y="126" fill="#fde047" fontSize="12" fontWeight="700">O</text>
        <text x="145" y="138" fill="#94a3b8" fontSize="10.5">O₁</text>
        <text x="146" y="109" fill="#fde047" fontSize="10.5" fontWeight="700">O₂</text>

        <circle cx="140" cy="44" r="3.5" fill="#f59e0b" />
        <text x="135" y="33" fill="#fde047" fontSize="12" fontWeight="700">F</text>

        <circle cx="140" cy="200" r="3.5" fill="#e2e8f0" />
        <text x="135" y="217" fill="#e2e8f0" fontSize="12" fontWeight="700">P</text>
        <text x="144" y="176" fill="#c084fc" fontSize="11" fontWeight="700">32°</text>

        <circle cx="210" cy="88" r="3.6" fill="#38bdf8" />
        <text x="216" y="99" fill="#e2e8f0" fontSize="12" fontWeight="700">L</text>

        <circle cx="300" cy="44" r="3.6" fill="#f59e0b" />
        <text x="304" y="36" fill="#fde047" fontSize="12" fontWeight="700">M</text>
      </svg>
    ),
  },

  'p2-q10-circle-proof': {
    title: 'Cyclic Points P, S, T, R, Q with RV̂Q = 90°',
    badge: 'NSC P2 · Q10',
    caption: 'Chords QT and RS meet perpendicularly at V; Q̂₂ = 35° and Ŝ₁ = R̂.',
    render: () => (
      <svg viewBox="0 0 360 230" className={SVG_BASE}>
        {/* Circle cx=180, cy=115, r=84:
            Q(162, 197), T(246, 63) -> QT slope = -134/84 = -1.595
            RS perpendicular slope = +0.627: S(128, 49), R(252, 127) -> slope = 78/124 = 0.629 (90 deg!)
            P(97, 102) on left */}
        <circle cx="180" cy="115" r="84" fill="rgba(168,85,247,0.06)" stroke="#c084fc" strokeWidth="2.3" />
        {/* Chords PQ, PS, ST, QR */}
        <line x1="97" y1="102" x2="162" y2="197" stroke="#22d3ee" strokeWidth="2" />
        <line x1="97" y1="102" x2="128" y2="49" stroke="#22d3ee" strokeWidth="2" />
        <line x1="128" y1="49" x2="246" y2="63" stroke="#22d3ee" strokeWidth="2" />
        <line x1="162" y1="197" x2="252" y2="127" stroke="#22d3ee" strokeWidth="2" />
        {/* Intersecting perpendicular chords QT & RS at V(206, 98) */}
        <line x1="162" y1="197" x2="246" y2="63" stroke="#fde047" strokeWidth="2" />
        <line x1="128" y1="49" x2="252" y2="127" stroke="#fde047" strokeWidth="2" />
        {/* Right-angle marker at V(206, 98) toward R and Q */}
        <polyline points="201,106 209,111 214,103" fill="none" stroke="#34d399" strokeWidth="1.8" />

        <text x="80" y="106" fill="#e2e8f0" fontSize="12" fontWeight="700">P</text>
        <text x="115" y="42" fill="#e2e8f0" fontSize="12" fontWeight="700">S</text>
        <text x="125" y="69" fill="#94a3b8" fontSize="10">S₁</text>
        <text x="143" y="62" fill="#94a3b8" fontSize="10">S₂</text>
        <text x="252" y="58" fill="#e2e8f0" fontSize="12" fontWeight="700">T</text>
        <text x="259" y="133" fill="#e2e8f0" fontSize="12" fontWeight="700">R</text>
        <text x="155" y="215" fill="#e2e8f0" fontSize="12" fontWeight="700">Q</text>
        <text x="150" y="177" fill="#94a3b8" fontSize="10">Q₁</text>
        <text x="174" y="180" fill="#fde047" fontSize="10.5" fontWeight="700">35°</text>
        <text x="214" y="95" fill="#34d399" fontSize="11" fontWeight="700">V</text>
      </svg>
    ),
  },

  'p2-q9-proportion': {
    title: 'Proportionality · AD ∥ EF & Collinear B–D–F–C',
    badge: 'NSC P2 · Q11.1',
    caption: 'AD ∥ EF; CG : GA = 3 : 2; CF = 2x and BC = 7x.',
    render: () => (
      <svg viewBox="0 0 360 210" className={SVG_BASE}>
        {/* Base B(36,172) -- D(172,172) -- F(224,172) -- C(320,172)
            A(136,88), E(174,56) so B-A-E collinear (dx=100,dy=-84 => +38,-32 => (174,56))
            AD vector=(36,84); EF from (174,56) to (224,172) vector=(50,116) ~ parallel! Let's make exact parallel:
            B(36,172), D(183,172) [BD=147], F(236,172) [FD=53.3], C(316,172) [CF=80, BC=280 -> 7:2!]
            E(196,36), EF vector = (40, 136). A on BE at 11/15 from B: A(36 + 160*11/15 = 153.3, 172 - 136*11/15 = 72.3), D(36 + 200*11/15 = 182.7, 172) -> AD vector = (29.3, 99.7) exact parallel to EF(40,136)!
            AC from A(153.3, 72.3) to C(316, 172); G at 2/5 from A: G(218.4, 112.2) which lies EXACTLY on EF! */}
        <line x1="36" y1="172" x2="316" y2="172" stroke="#e2e8f0" strokeWidth="2.2" />
        <line x1="36" y1="172" x2="196" y2="36" stroke="#22d3ee" strokeWidth="2.2" />
        {/* Parallel segments AD and EF */}
        <line x1="153.3" y1="72.3" x2="182.7" y2="172" stroke="#f59e0b" strokeWidth="2.3" />
        <line x1="196" y1="36" x2="236" y2="172" stroke="#f59e0b" strokeWidth="2.3" />
        {/* Segment AC intersecting EF at G */}
        <line x1="153.3" y1="72.3" x2="316" y2="172" stroke="#38bdf8" strokeWidth="2.1" />

        {/* Parallel arrows on AD and EF */}
        <polyline points="163,118 168,123 172,116" fill="none" stroke="#fde047" strokeWidth="1.8" />
        <polyline points="209,88 214,93 218,86" fill="none" stroke="#fde047" strokeWidth="1.8" />

        <text x="24" y="184" fill="#e2e8f0" fontSize="12" fontWeight="700">B</text>
        <text x="178" y="188" fill="#e2e8f0" fontSize="12" fontWeight="700">D</text>
        <text x="232" y="188" fill="#e2e8f0" fontSize="12" fontWeight="700">F</text>
        <text x="321" y="184" fill="#e2e8f0" fontSize="12" fontWeight="700">C</text>
        <text x="136" y="70" fill="#fde047" fontSize="12" fontWeight="700">A</text>
        <text x="193" y="27" fill="#fde047" fontSize="12" fontWeight="700">E</text>
        <text x="223" y="108" fill="#67e8f9" fontSize="12" fontWeight="700">G</text>

        <text x="276" y="165" textAnchor="middle" fill="#fbbf24" fontSize="11" fontWeight="700">2x</text>
        <text x="176" y="204" textAnchor="middle" fill="#94a3b8" fontSize="10.5">BC = 7x · CG : GA = 3 : 2</text>
      </svg>
    ),
  },

  'p2-q11-circle-thm-1': {
    title: 'Area Ratio · △GCF vs Quad GFDA',
    badge: 'NSC P2 · Q11.1.3',
    caption: 'Compare Area(△GCF) to Area(GFDA) where GF ∥ AD and CG : GA = 3 : 2.',
    render: () => (
      <svg viewBox="0 0 360 210" className={SVG_BASE}>
        {/* Highlight shaded regions △GCF and quad GFDA */}
        <polygon points="153.3,72.3 218.4,112.2 236,172 182.7,172" fill="rgba(245,158,11,0.18)" />
        <polygon points="218.4,112.2 316,172 236,172" fill="rgba(34,211,238,0.24)" />

        <line x1="36" y1="172" x2="316" y2="172" stroke="#e2e8f0" strokeWidth="2.2" />
        <line x1="36" y1="172" x2="196" y2="36" stroke="#22d3ee" strokeWidth="2.2" />
        <line x1="153.3" y1="72.3" x2="182.7" y2="172" stroke="#f59e0b" strokeWidth="2.3" />
        <line x1="196" y1="36" x2="236" y2="172" stroke="#f59e0b" strokeWidth="2.3" />
        <line x1="153.3" y1="72.3" x2="316" y2="172" stroke="#38bdf8" strokeWidth="2.1" />

        <text x="24" y="184" fill="#e2e8f0" fontSize="12" fontWeight="700">B</text>
        <text x="178" y="188" fill="#fde047" fontSize="12" fontWeight="700">D</text>
        <text x="232" y="188" fill="#22d3ee" fontSize="12" fontWeight="700">F</text>
        <text x="321" y="184" fill="#22d3ee" fontSize="12" fontWeight="700">C</text>
        <text x="136" y="70" fill="#fde047" fontSize="12" fontWeight="700">A</text>
        <text x="193" y="27" fill="#e2e8f0" fontSize="12" fontWeight="700">E</text>
        <text x="223" y="108" fill="#22d3ee" fontSize="12" fontWeight="700">G</text>
      </svg>
    ),
  },

  'p2-q11-circle-thm-2': {
    title: 'Tangent QSV, Secant QZER & Parallel WE ∥ PQ',
    badge: 'NSC P2 · Q11.2',
    caption: 'QV is a tangent at S; QZER and PWR are straight lines; WE ∥ PQ.',
    render: () => (
      <svg viewBox="0 0 360 230" className={SVG_BASE}>
        {/* Circle cx=218, cy=124, r=78:
            S(218, 46) top -> horizontal tangent Q(54,46) -- S(218,46) -- V(330,46)!
            Z(148, 90) on circle (dx=-70, dy=-34 -> 70^2+34^2=6056 ~ 78^2=6084!)
            Secant Q(54,46) through Z(148,90) [slope=44/94=0.468]: hits circle again at R(284, 154) [dx=66, dy=30 -> 66^2+30^2=5256, let's adjust Z(146,84), R(286,162): Q(54,46)->Z(145,94)->R(282,166):
            Check circle (218,124), r=78:
            S(218,46): (0,-78) r=78 exact!
            Z(145,96): (-73,-28) -> 5329+784=6113 ~ 6084 exact!
            Line Q(54,46) through Z(145,96): dir=(91,50). At t=2.55: (54+232, 46+127.5)=(286, 173.5): (68, 49.5) -> 4624+2450=7074; at t=2.42: R(274, 167): (56, 43) -> 3136+1849=4985. Let's use Q(62,46), Z(146,96) dir=(84,50), t=2.58 -> R(279, 175): (61,51) -> 3721+2601=6322 ~ 6084!
            P(146, 152): (-72, 28) -> 5184+784=5968 ~ 6084!
            PQ from P(146,152) to Q(62,46): vector=(-84,-106).
            Chord PR from P(146,152) to R(279,175). Let W at 0.45 along PR: W(206, 162.4); E at 0.45 along QR from Q? Wait: in △PQR, W on PR and E on QR with WE ∥ PQ:
            If RW/RP = RE/RQ = 0.52:
            W = R + 0.52*(P - R) = (279 - 69.2, 175 - 12) = (209.8, 163)
            E = R + 0.52*(Q - R) = (279 - 112.8, 175 - 67.1) = (166.2, 107.9) (between Z(146,96) and R(279,175)!) */}
        <circle cx="218" cy="124" r="78" fill="rgba(244,63,94,0.06)" stroke="#fb7185" strokeWidth="2.2" />

        {/* Tangent Q - S - V */}
        <line x1="62" y1="46" x2="334" y2="46" stroke="#f59e0b" strokeWidth="2.3" />
        {/* Secant Q - Z - E - R */}
        <line x1="62" y1="46" x2="279" y2="175" stroke="#22d3ee" strokeWidth="2.1" />
        {/* Chord P - W - R */}
        <line x1="146" y1="152" x2="279" y2="175" stroke="#e2e8f0" strokeWidth="2" />
        {/* Parallel lines PQ and WE */}
        <line x1="146" y1="152" x2="62" y2="46" stroke="#fde047" strokeWidth="2.2" />
        <line x1="209.8" y1="163" x2="166.2" y2="107.9" stroke="#fde047" strokeWidth="2.1" />
        {/* Chords PZ, ZS, SR */}
        <line x1="146" y1="152" x2="146" y2="96" stroke="#c084fc" strokeWidth="1.8" />
        <line x1="146" y1="96" x2="218" y2="46" stroke="#c084fc" strokeWidth="1.8" />
        <line x1="218" y1="46" x2="279" y2="175" stroke="#c084fc" strokeWidth="1.8" />

        {/* Vertex labels */}
        <text x="45" y="50" fill="#fde047" fontSize="12" fontWeight="700">Q</text>
        <text x="86" y="76" fill="#94a3b8" fontSize="9.5">Q₁</text>
        <text x="96" y="61" fill="#94a3b8" fontSize="9.5">Q₂</text>

        <text x="214" y="36" fill="#fde047" fontSize="12" fontWeight="700">S</text>
        <text x="190" y="59" fill="#67e8f9" fontSize="9.5">S₁</text>
        <text x="211" y="68" fill="#94a3b8" fontSize="9.5">S₂</text>
        <text x="233" y="59" fill="#94a3b8" fontSize="9.5">S₃</text>

        <text x="336" y="50" fill="#fde047" fontSize="12" fontWeight="700">V</text>
        <text x="129" y="96" fill="#e2e8f0" fontSize="12" fontWeight="700">Z</text>
        <text x="168" y="103" fill="#67e8f9" fontSize="11.5" fontWeight="700">E</text>
        <text x="130" y="162" fill="#e2e8f0" fontSize="12" fontWeight="700">P</text>
        <text x="204" y="178" fill="#fde047" fontSize="11.5" fontWeight="700">W</text>
        <text x="285" y="182" fill="#e2e8f0" fontSize="12" fontWeight="700">R</text>
        <text x="252" y="168" fill="#94a3b8" fontSize="9.5">R₁</text>
        <text x="255" y="152" fill="#67e8f9" fontSize="9.5">R₂</text>
      </svg>
    ),
  },
};

interface ExamDiagramProps {
  diagramId: ExamDiagramId;
  accentHex?: string;
  expanded?: boolean;
  compact?: boolean;
  stage?: boolean;
  questionPrompt?: string;
  equationDisplay?: string;
  onToggleExpand?: () => void;
}

export const ExamDiagram: React.FC<ExamDiagramProps> = ({
  diagramId,
  accentHex = '#3DC5BD',
  expanded = false,
  compact = false,
  stage = false,
  questionPrompt,
  equationDisplay,
  onToggleExpand,
}) => {
  const spec = DIAGRAM_SPECS[diagramId];
  if (!spec) return null;

  if (stage) {
    return (
      <div
        role="button"
        tabIndex={-1}
        data-testid="mobile-figure-stage"
        onClick={() => onToggleExpand?.()}
        aria-label={`Figure: ${spec.title}. Tap to enlarge.`}
        className="pointer-events-auto w-full h-full min-h-0 flex flex-col rounded-xl pps-glass border border-[#3DC5BD]/35 bg-[#040F1C]/92 px-2.5 py-2 cursor-pointer active:scale-[0.99] transition"
      >
        <div className="flex items-center justify-between gap-2 mb-1 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider shrink-0"
              style={{
                backgroundColor: `${accentHex}22`,
                color: accentHex,
                border: `1px solid ${accentHex}50`,
              }}
            >
              {spec.badge}
            </span>
            <span className="text-[11px] font-sans font-semibold text-[#F2EEE6]/90 truncate">
              <MathText text={spec.title} className="!justify-start text-left" />
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-[#D1B675]/45 bg-[#0D2440]/95 px-1.5 py-0.5 text-[9.5px] font-mono-tech font-semibold text-[#D1B675] shrink-0">
            <Maximize2 className="w-2.5 h-2.5" />
            <span>Zoom</span>
          </span>
        </div>

        <div className="flex-1 min-h-0 w-full flex items-center justify-center rounded-lg bg-[#030B16]/90 border border-white/8 px-2 py-1 overflow-hidden [&>svg]:max-h-full [&>svg]:max-w-full [&>svg]:w-auto [&>svg]:h-full">
          {spec.render()}
        </div>

        <p className="mt-1 text-[10px] text-[#F2EEE6]/72 text-center leading-tight line-clamp-2 shrink-0">
          <MathText text={spec.caption} inheritColor />
        </p>
      </div>
    );
  }

  if (compact) {
    return (
      <div className="w-full">
        <div
          role="button"
          tabIndex={-1}
          data-testid="zoom-blueprint-btn"
          onClick={() => onToggleExpand?.()}
          title="Click or press [B] to enlarge Figure Blueprint"
          className="group relative w-full rounded-lg border border-white/14 bg-[#040F1C]/95 px-3 py-2 hover:border-[#D1B675]/80 transition cursor-pointer"
        >
          <div className="w-full max-h-[168px] flex items-center justify-center [&>svg]:max-h-[160px] [&>svg]:w-auto [&>svg]:max-w-full">
            {spec.render()}
          </div>
        </div>
        <p className="mt-1 text-[10.5px] text-[#F2EEE6]/70 text-center leading-snug">
          <MathText text={spec.caption} inheritColor />
        </p>
      </div>
    );
  }

  if (expanded) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#030C15]/82 backdrop-blur-md p-2.5 sm:p-4 pointer-events-auto"
        onClick={onToggleExpand}
      >
        <div
          className="pps-modal-enter relative w-full max-w-2xl max-h-[92dvh] overflow-y-auto pps-scroll rounded-2xl p-4 sm:p-6 pps-glass-elevated"
          style={{
            borderColor: 'rgba(176, 149, 85, 0.45)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top gold architectural rule */}
          <div
            className="absolute inset-x-8 top-0 h-[2px] rounded-full"
            style={{
              background: `linear-gradient(90deg, transparent, #B09555, ${accentHex}, transparent)`,
            }}
          />

          <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5 mb-3.5">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span
                  className="inline-block rounded px-2 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-widest"
                  style={{
                    backgroundColor: `${accentHex}1f`,
                    color: accentHex,
                    border: `1px solid ${accentHex}45`,
                  }}
                >
                  {spec.badge}
                </span>
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#D1B675]">
                  Architectural Blueprint
                </span>
              </div>
              <h3 className="font-editorial text-lg sm:text-xl font-semibold text-[#F2EEE6]">
                <MathText text={spec.title} className="!justify-start text-left" />
              </h3>
            </div>
            {onToggleExpand && (
              <button
                type="button"
                onClick={onToggleExpand}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0D2440] px-3 py-1.5 text-xs font-mono-tech font-semibold uppercase tracking-wider text-[#F2EEE6]/85 hover:border-[#B09555]/75 hover:bg-[#132B4B] hover:text-[#F2EEE6] transition cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5 text-[#D1B675]" />
                <span className="sm:hidden">Back</span>
                <span className="hidden sm:inline">Close [B]</span>
              </button>
            )}
          </div>

          {(questionPrompt || equationDisplay) && (
            <div className="mb-3 rounded-xl border border-[#B09555]/30 bg-[#07182A]/90 px-4 py-2.5 text-center">
              {questionPrompt && (
                <div className="text-[11px] font-sans font-medium text-[#D1B675]">
                  <MathText text={questionPrompt} inheritColor />
                </div>
              )}
              {equationDisplay && (
                <div className="font-sans text-lg sm:text-xl font-bold text-[#F2EEE6] mt-0.5">
                  <MathText text={equationDisplay} />
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-[#040F1C]/90 p-3.5 shadow-inner">
            {spec.render()}
          </div>

          <p className="mt-3 text-xs text-[#F2EEE6]/72 text-center leading-relaxed">
            <MathText text={spec.caption} inheritColor />
          </p>

          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="sm:hidden mt-3.5 w-full py-2.5 rounded-xl border border-[#D1B675]/60 bg-[#132B4B] text-[#D1B675] font-mono-tech text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Back to Answers
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="text-left">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="shrink-0 rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-widest"
            style={{
              backgroundColor: `${accentHex}1f`,
              color: accentHex,
              border: `1px solid ${accentHex}45`,
            }}
          >
            {spec.badge}
          </span>
          <span className="truncate text-[11px] font-semibold text-[#F2EEE6]/90">{spec.title}</span>
        </div>
        {onToggleExpand && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleExpand();
            }}
            className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[#B09555]/45 bg-[#0D2440] px-2 py-0.5 text-[10px] font-mono-tech font-semibold uppercase tracking-wider text-[#D1B675] hover:border-[#D1B675] hover:bg-[#132B4B] transition cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            Zoom [B]
          </button>
        )}
      </div>
      <div className="rounded-lg border border-white/10 bg-[#040F1C]/88 p-2">
        {spec.render()}
      </div>
      <p className="mt-2 text-[11px] text-[#F2EEE6]/68 leading-snug">{spec.caption}</p>
    </div>
  );
};
