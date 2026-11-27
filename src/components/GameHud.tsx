import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Crosshair,
  Lightbulb,
  Maximize2,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { ShotOrigin } from '../game/arena/arenaTypes';
import {
  calculateQuestionSpeedPoints,
  getHelpTimePenaltySec,
  getQuestionMarks,
} from '../game/gameState';
import { getCampaignConfig, getSectorConfig } from '../game/mathEngine';
import type { GameState, MasteryRecord, SectorId } from '../game/types';
import { ExamLedgerDrawer } from './ExamLedgerDrawer';
import { MathText } from './MathText';

const ExamDiagram = lazy(() =>
  import('./ExamDiagram').then((m) => ({ default: m.ExamDiagram })),
);

function formatCountdown(sec: number): string {
  const clamped = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

interface GameHudProps {
  state: GameState;
  vaultSolved?: boolean;
  hoveredSlot: number | null;
  muted: boolean;
  diagramZoomed: boolean;
  ledgerOpen: boolean;
  mastery: MasteryRecord;
  onFireSlot: (slotIndex: number, origin?: ShotOrigin) => void;
  onDeckHoverSlot: (slotIndex: number | null) => void;
  onToggleHint: () => void;
  onNextHintStep: () => void;
  onToggleDiagramZoom: () => void;
  onToggleLedger: () => void;
  onJumpToPuzzle: (sectorId: SectorId, puzzleIndex: number) => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
}

const ShieldSocketIcon: React.FC<{ state: 'full' | 'cracked' | 'empty' }> = ({ state }) => {
  const fill =
    state === 'full' ? '#3DC5BD' : state === 'cracked' ? '#D1B675' : 'rgba(7, 24, 42, 0.75)';
  const stroke =
    state === 'full' ? '#7CE0DA' : state === 'cracked' ? '#B09555' : 'rgba(242, 238, 230, 0.22)';

  return (
    <svg viewBox="0 0 24 24" className="w-[14px] h-[14px] sm:w-[18px] sm:h-[18px]" aria-hidden="true">
      <path
        d="M12 2.5L4.5 5.6V11.8C4.5 16.5 7.7 20.6 12 22C16.3 20.6 19.5 16.5 19.5 11.8V5.6L12 2.5Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      {state === 'full' && (
        <path
          d="M12 5.4L7.2 7.4V11.5C7.2 14.6 9.2 17.5 12 18.6"
          stroke="#F2EEE6"
          strokeWidth="1.15"
          fill="none"
          opacity="0.6"
        />
      )}
      {state === 'cracked' && (
        <path
          d="M12 6L10 11L14 13L11 18"
          stroke="#3E2508"
          strokeWidth="1.8"
          fill="none"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

export const GameHud: React.FC<GameHudProps> = ({
  state,
  vaultSolved = false,
  hoveredSlot,
  muted,
  diagramZoomed,
  ledgerOpen,
  mastery,
  onFireSlot,
  onDeckHoverSlot,
  onToggleHint,
  onNextHintStep,
  onToggleDiagramZoom,
  onToggleLedger,
  onJumpToPuzzle,
  onToggleMute,
  onTogglePause,
  onRestart,
}) => {
  const [deckCollapsed, setDeckCollapsed] = useState(false);
  const [sideBlueprintOpen, setSideBlueprintOpen] = useState(true);
  const [displayScore, setDisplayScore] = useState(state.score);

  // Smooth rolling score animation
  useEffect(() => {
    if (displayScore === state.score) return;
    let rafId = 0;
    const startVal = displayScore;
    const diff = state.score - startVal;
    const duration = 260;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - (1 - t) * (1 - t);
      setDisplayScore(Math.round(startVal + diff * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [state.score]);

  // Keep the Answer Pad always visible on mobile/tablet (< 1024px) where 3D nodes are hidden
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 1024) {
        setDeckCollapsed(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const campaign = getCampaignConfig(state.campaignId);
  const sector = getSectorConfig(state.sectorId, state.campaignId);
  const isMultiLock = state.puzzle.answers.length > 1;
  const rootsLocked = state.lockedValues.length;
  const totalRoots = state.puzzle.answers.length;
  const questionMarks = getQuestionMarks(state.puzzle);
  const liveSpeedPoints = calculateQuestionSpeedPoints(
    questionMarks,
    state.timeRemainingSec,
    state.timeLimitSec,
  );
  const helpPenaltySec = Math.round(getHelpTimePenaltySec(state.timeLimitSec));
  const timerRatio =
    state.timeRemainingSec !== null && state.timeLimitSec
      ? Math.max(0, Math.min(1, state.timeRemainingSec / state.timeLimitSec))
      : null;
  const isLowTime =
    state.timeRemainingSec !== null &&
    (state.timeRemainingSec <= 10 || (timerRatio !== null && timerRatio <= 0.15));
  const isLongEquation = state.puzzle.equationDisplay.length > 26;
  const maxOptionLen = Math.max(...state.puzzle.options.map((o) => o.label.length));
  const useSpaciousGrid = maxOptionLen > 14;
  const hasFigure = Boolean(state.puzzle.diagramId);
  const mobileContextNote = state.puzzle.contextNote
    ? state.puzzle.contextNote
        .replace(/Press \[B\] to inspect the data table & scatter plot\.?/i, 'Tap the figure below to zoom in.')
        .replace(/Press \[B\] for Holo-Blueprint\.?/i, 'Tap the figure below to zoom in.')
    : undefined;
  const shakeWrong =
    state.feedback?.kind === 'wrong' || state.feedback?.kind === 'timeout';

  const blurClick = (fn: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    fn();
  };

  const renderUtilityButtons = (compactMobile: boolean) => (
    <>
      <button
        type="button"
        tabIndex={-1}
        data-testid={compactMobile ? undefined : 'hud-help-btn'}
        onClick={blurClick(onToggleHint)}
        aria-label="Toggle Help Protocol (H) — costs 10% time per open and step"
        aria-expanded={state.hintOpen}
        title={
          state.timerEnabled && helpPenaltySec > 0
            ? `Help / Memo [H] (Costs −10% time / −${helpPenaltySec}s per open & step)`
            : 'Help / Memo [H]'
        }
        className={`${
          compactMobile ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-2.5 text-[11px]'
        } rounded-lg border flex items-center gap-1.5 font-mono-tech transition-all cursor-pointer ${
          state.hintOpen
            ? 'border-[#B09555] text-[#D1B675] bg-[#132B4B] shadow-[0_0_16px_rgba(176,149,85,0.25)]'
            : 'pps-glass text-[#D1B675] hover:border-[#B09555]/75'
        }`}
      >
        <Lightbulb className="w-3.5 h-3.5 shrink-0" />
        <span className="font-semibold">Help</span>
        {!state.hintOpen && state.timerEnabled && helpPenaltySec > 0 && (
          <span className="rounded bg-[#D95338]/25 border border-[#D95338]/55 px-1 py-0.5 text-[9px] font-bold text-[#F8A596]">
            −10%
          </span>
        )}
        {!compactMobile && <span className="text-[9px] text-[#F2EEE6]/45">[H]</span>}
      </button>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          tabIndex={-1}
          onClick={blurClick(onToggleLedger)}
          aria-label="Toggle Exam Ledger (Q)"
          aria-expanded={ledgerOpen}
          title="Exam Ledger & Navigator (Q)"
          className={`${
            compactMobile ? 'w-8 h-8' : 'w-9 h-9'
          } rounded-lg border flex items-center justify-center transition-all cursor-pointer ${
            ledgerOpen
              ? 'border-[#B09555] text-[#D1B675] bg-[#132B4B]'
              : 'pps-glass text-[#F2EEE6]/80 hover:border-[#B09555]/70 hover:text-[#F2EEE6]'
          }`}
        >
          <Compass className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={blurClick(onToggleMute)}
          aria-label={muted ? 'Unmute Audio (M)' : 'Mute Audio (M)'}
          title={muted ? 'Unmute (M)' : 'Mute (M)'}
          className={`${
            compactMobile ? 'w-8 h-8' : 'w-9 h-9'
          } rounded-lg pps-glass hover:border-[#B09555]/70 text-[#F2EEE6]/80 hover:text-[#F2EEE6] flex items-center justify-center transition-all cursor-pointer`}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={blurClick(onTogglePause)}
          aria-label="Pause Game (P)"
          title="Pause (P)"
          className={`${
            compactMobile ? 'w-8 h-8' : 'w-9 h-9'
          } rounded-lg pps-glass hover:border-[#B09555]/70 text-[#F2EEE6]/80 hover:text-[#F2EEE6] flex items-center justify-center transition-all cursor-pointer`}
        >
          <Pause className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={blurClick(onRestart)}
          aria-label="Restart Run (R)"
          title="Restart (R)"
          className={`${
            compactMobile ? 'w-8 h-8' : 'w-9 h-9'
          } rounded-lg pps-glass hover:border-[#B09555]/70 text-[#F2EEE6]/80 hover:text-[#F2EEE6] flex items-center justify-center transition-all cursor-pointer`}
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </>
  );

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between gap-1.5 lg:gap-0 p-2 sm:p-3 lg:p-5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      {/* Central Vault Diamond "CORRECT" Callout during the 850ms solve celebration */}
      {vaultSolved && (
        <div
          data-testid="vault-correct-banner"
          className="fixed inset-0 z-20 pointer-events-none flex items-center justify-center"
        >
          <div className="pps-reveal rounded-xl border-2 border-[#34C759] bg-[#0B342A]/90 px-7 py-3 shadow-[0_0_48px_rgba(52,199,89,0.55)] backdrop-blur-md">
            <div className="font-mono-tech text-2xl sm:text-3xl font-extrabold tracking-[0.28em] text-[#6EE7B7] hud-text-shadow">
              CORRECT
            </div>
          </div>
        </div>
      )}

      {/* Subtle terracotta warning vignette on low integrity */}
      {state.integrity <= 2 && state.phase === 'playing' && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 95px rgba(217, 83, 56, 0.28)',
          }}
        />
      )}

      {/* Fullscreen Zoomed Blueprint Modal (includes active equation right above graph) */}
      {diagramZoomed && state.puzzle.diagramId && (
        <Suspense fallback={null}>
          <ExamDiagram
            diagramId={state.puzzle.diagramId}
            accentHex={sector.accentHex}
            expanded
            questionPrompt={state.puzzle.promptLabel}
            equationDisplay={state.puzzle.equationDisplay}
            onToggleExpand={onToggleDiagramZoom}
          />
        </Suspense>
      )}

      {/* Interactive Exam Ledger & Question Navigator Drawer [Q] */}
      <ExamLedgerDrawer
        open={ledgerOpen}
        campaignId={state.campaignId}
        currentSectorId={state.sectorId}
        currentPuzzleIndex={state.puzzleIndexInSector}
        highestUnlockedSector={state.highestUnlockedSector}
        mastery={mastery}
        onJumpToPuzzle={onJumpToPuzzle}
        onClose={onToggleLedger}
      />

      {/* MOBILE SINGLE-ROW COMPACT TOP BAR (< lg): reclaims ~80px vertical space for Figure & Answers */}
      <div className="lg:hidden shrink-0 pointer-events-auto pps-glass rounded-xl px-2 py-1.5 flex items-center justify-between gap-1.5 relative overflow-hidden">
        <div
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{ backgroundColor: sector.accentHex }}
        />

        {/* Left: Sector/Task Ledger trigger + Shields + Score */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={blurClick(onToggleLedger)}
            aria-label="Toggle Exam Ledger (Q)"
            title="Open Exam Ledger & Navigator"
            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#0D2440]/90 px-2 py-1 text-[10px] font-mono-tech font-bold text-[#F2EEE6] cursor-pointer shrink-0"
          >
            <Compass className="w-3 h-3 text-[#D1B675]" />
            <span style={{ color: sector.accentHex }}>S{state.sectorId}</span>
            <span className="text-[#F2EEE6]/75">
              {state.puzzleIndexInSector + 1}/{sector.puzzleCount}
            </span>
          </button>

          <div
            role="status"
            aria-label={`Shield integrity ${state.integrity} of ${state.maxIntegrity}`}
            className="inline-flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#07182A]/85 px-1.5 py-1 text-[10px] font-mono-tech shrink-0"
          >
            <ShieldSocketIcon
              state={state.integrity <= 0 ? 'empty' : state.integrity <= 2 ? 'cracked' : 'full'}
            />
            <span className="font-bold text-[#F2EEE6] tabular-nums">{state.integrity}</span>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#07182A]/85 px-1.5 py-1 text-[10px] font-mono-tech min-w-0">
            <span className="font-bold text-[#D1B675] tabular-nums truncate">
              {Math.round(displayScore).toLocaleString()}
            </span>
            {state.combo > 1 && (
              <span className="text-[9px] font-bold text-[#3DC5BD] shrink-0">{state.combo}x</span>
            )}
          </div>
        </div>

        {/* Right: Help + Compact Utility Icons */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-hint-btn-mobile"
            onClick={blurClick(onToggleHint)}
            aria-label="Toggle Help Protocol (H) — costs 10% time per open and step"
            aria-expanded={state.hintOpen}
            className={`h-7 px-2 rounded-lg border inline-flex items-center gap-1 text-[10px] font-mono-tech transition cursor-pointer ${
              state.hintOpen
                ? 'border-[#B09555] text-[#D1B675] bg-[#132B4B]'
                : 'border-white/14 bg-[#0D2440]/90 text-[#D1B675]'
            }`}
          >
            <Lightbulb className="w-3 h-3 shrink-0" />
            <span className="font-semibold">Help</span>
            {!state.hintOpen && state.timerEnabled && helpPenaltySec > 0 && (
              <span className="text-[8.5px] font-bold text-[#F8A596]">−10%</span>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurClick(onToggleMute)}
            aria-label={muted ? 'Unmute Audio (M)' : 'Mute Audio (M)'}
            className="w-7 h-7 rounded-lg border border-white/12 bg-[#0D2440]/85 text-[#F2EEE6]/80 flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurClick(onTogglePause)}
            aria-label="Pause Game (P)"
            className="w-7 h-7 rounded-lg border border-white/12 bg-[#0D2440]/85 text-[#F2EEE6]/80 flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurClick(onRestart)}
            aria-label="Restart Run (R)"
            className="w-7 h-7 rounded-lg border border-white/12 bg-[#0D2440]/85 text-[#F2EEE6]/80 flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* TOP PERIMETER CLUSTER — Question card on mobile/tablet; 3-column perimeter on desktop */}
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-start lg:justify-between lg:gap-3">
        {/* Desktop Top-Left: Sovereign Sector Card & Shield Integrity */}
        <div className="hidden lg:block order-1 pointer-events-auto pps-glass rounded-xl px-3.5 py-2.5 min-w-[200px] max-w-[248px] relative overflow-hidden">
          <div
            className="absolute inset-x-0 top-0 h-[2px]"
            style={{ backgroundColor: sector.accentHex }}
          />

          <div className="flex items-center justify-between gap-1.5 mb-1">
            <div className="flex items-center gap-1 min-w-0">
              {state.campaignId !== 'classic' && (
                <span className="rounded bg-[#132B4B] border border-[#B09555]/45 px-1.5 py-0.5 text-[9px] font-mono-tech font-bold uppercase tracking-wider text-[#D1B675] shrink-0">
                  {campaign.shortName}
                </span>
              )}
              <span
                className="text-[10px] font-mono-tech font-bold tracking-wider truncate"
                style={{ color: sector.accentHex }}
              >
                {sector.code}
              </span>
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={blurClick(onToggleLedger)}
              title="Open Exam Ledger & Navigator (Q)"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-mono-tech text-[#F2EEE6]/75 hover:text-[#D1B675] hover:bg-white/5 transition cursor-pointer shrink-0"
            >
              <Compass className="w-3 h-3 text-[#D1B675]" />
              <span>
                {state.puzzleIndexInSector + 1}/{sector.puzzleCount}
              </span>
            </button>
          </div>

          <div className="font-sans font-semibold text-[13px] text-[#F2EEE6] leading-tight truncate mb-2">
            {sector.name}
          </div>

          {/* 5 Shield Integrity Sockets + Exam Marks */}
          <div className="flex items-center justify-between gap-1.5">
            <div
              className="flex items-center gap-0.5"
              role="status"
              aria-label={`Shield integrity ${state.integrity} of ${state.maxIntegrity}`}
            >
              {Array.from({ length: state.maxIntegrity }).map((_, idx) => {
                const socketState =
                  idx < state.integrity
                    ? state.integrity <= 2 && idx === state.integrity - 1
                      ? 'cracked'
                      : 'full'
                    : 'empty';
                return <ShieldSocketIcon key={idx} state={socketState} />;
              })}
              <span className="text-[10px] font-mono-tech text-[#F2EEE6]/55 ml-1">
                {state.integrity}/{state.maxIntegrity}
              </span>
            </div>

            <span className="text-[10px] font-mono-tech text-[#D1B675] shrink-0" data-testid="hud-exam-marks">
              {state.marksEarned}/{state.totalCampaignMarks}m
            </span>
          </div>
        </div>

        {/* Desktop Top-Right: Score + Desktop Utility Bar */}
        <div className="hidden lg:flex order-3 flex-col items-end gap-2 shrink-0">
          <div className="pointer-events-auto pps-glass rounded-xl px-3.5 py-2 text-right min-w-[148px]">
            <div className="flex items-center justify-end gap-1.5">
              {state.combo > 1 && (
                <span className="rounded px-1 py-0.5 text-[9px] font-mono-tech font-bold uppercase tracking-wider bg-[#B09555]/25 text-[#D1B675] border border-[#B09555]/50">
                  {state.combo}x
                </span>
              )}
              <span className="text-[10px] font-mono-tech uppercase tracking-[0.16em] text-[#F2EEE6]/50">
                Score
              </span>
            </div>
            <div
              data-testid="hud-score"
              className="font-mono-tech font-bold text-2xl text-[#F2EEE6] tabular-nums leading-none mt-0.5"
            >
              {Math.round(displayScore).toLocaleString()}
            </div>
            <div className="text-[10px] font-mono-tech text-[#D1B675] mt-1">
              Best {state.bestScore.toLocaleString()}
            </div>
          </div>

          <div className="flex pointer-events-auto items-center gap-1.5">
            {renderUtilityButtons(false)}
          </div>
        </div>

        {/* Question Card (Full-width compact on mobile; Center column with inline figure on desktop) */}
        <div className="order-2 flex flex-col items-center lg:max-w-[540px] lg:flex-1 min-w-0">
          <div
            key={shakeWrong ? `eq-${state.feedback?.id}` : 'eq-steady'}
            className={`pointer-events-auto w-full rounded-xl px-3 sm:px-5 py-2 sm:py-2.5 text-center pps-glass relative overflow-y-auto pps-scroll max-h-[26dvh] lg:max-h-none lg:overflow-hidden ${
              shakeWrong ? 'pps-shake' : ''
            }`}
            style={{
              borderColor: isLowTime
                ? 'rgba(217, 83, 56, 0.85)'
                : 'rgba(176, 149, 85, 0.36)',
            }}
          >
            {/* Subtle top gold/sector optical accent */}
            <div
              className="absolute inset-x-8 sm:inset-x-10 top-0 h-[2px] rounded-full"
              style={{
                background: isLowTime
                  ? 'linear-gradient(90deg, transparent, #D95338, transparent)'
                  : `linear-gradient(90deg, transparent, #B09555, ${sector.accentHex}, transparent)`,
              }}
            />

            {/* Header Metadata Strip */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1 pb-1 border-b border-white/8 text-[9.5px] sm:text-[10px] font-mono-tech">
              <div className="flex items-center gap-1.5 min-w-0">
                {state.puzzle.examRef && (
                  <span
                    data-testid="exam-ref-badge"
                    className="rounded px-1.5 py-0.5 font-bold tracking-wider bg-[#132B4B] text-[#3DC5BD] border border-[#3DC5BD]/35 shrink-0"
                  >
                    {state.puzzle.examRef}
                  </span>
                )}
                <span className="text-[#F2EEE6]/60 truncate">{state.puzzle.categoryLabel}</span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {state.puzzle.marks !== undefined && (
                  <span className="rounded px-1.5 py-0.5 font-semibold bg-[#B09555]/15 text-[#D1B675] border border-[#B09555]/40">
                    [{state.puzzle.marks} {state.puzzle.marks === 1 ? 'MARK' : 'MARKS'}]
                  </span>
                )}
                {state.puzzle.diagramId && (
                  <>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(() => setSideBlueprintOpen((v) => !v))}
                      title={sideBlueprintOpen ? 'Hide Figure' : 'Show Figure'}
                      className="hidden lg:inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold bg-[#0D2440] text-[#3DC5BD] border border-[#3DC5BD]/40 hover:border-[#D1B675] transition cursor-pointer"
                    >
                      <BookOpen className="w-2.5 h-2.5" />
                      <span>{sideBlueprintOpen ? 'Hide Fig' : 'Figure'}</span>
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(onToggleDiagramZoom)}
                      title="Enlarge Figure Fullscreen (B)"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold bg-[#0D2440] text-[#D1B675] border border-[#B09555]/45 hover:border-[#D1B675] transition cursor-pointer"
                    >
                      <Maximize2 className="w-2.5 h-2.5" />
                      <span className="lg:hidden">Zoom Fig</span>
                      <span className="hidden lg:inline">[B]</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Prompt & Properly Typeset Equation */}
            <div className="text-[11px] font-sans font-medium text-[#D1B675] mb-0.5 sm:mb-1 leading-snug">
              <MathText text={state.puzzle.promptLabel} inheritColor />
            </div>

            <div
              data-testid="active-equation"
              className={`font-sans font-bold tracking-tight text-[#F2EEE6] hud-text-shadow leading-snug sm:leading-relaxed break-words ${
                isLongEquation
                  ? 'text-[15px] sm:text-lg md:text-xl'
                  : 'text-xl sm:text-2xl md:text-[26px]'
              }`}
            >
              <MathText text={state.puzzle.equationDisplay} />
            </div>

            {state.puzzle.secondaryLine && (
              <div className="text-[11px] font-mono-tech text-[#3DC5BD] mt-0.5 break-words">
                <MathText text={state.puzzle.secondaryLine} />
              </div>
            )}

            {state.puzzle.contextNote && (
              <div className="text-[10.5px] sm:text-[11px] text-[#F2EEE6]/72 mt-0.5 leading-snug break-words">
                <span className="lg:hidden">
                  <MathText text={mobileContextNote ?? state.puzzle.contextNote} />
                </span>
                <span className="hidden lg:inline">
                  <MathText text={state.puzzle.contextNote} />
                </span>
              </div>
            )}

            {/* Multi-Node Lock Tracker */}
            {isMultiLock && (
              <div className="mt-1.5 flex items-center justify-center gap-2.5 text-[11px] font-mono-tech">
                <span className="text-[#D1B675]">
                  {state.campaignId === 'classic' ? 'Roots Locked' : 'Nodes Locked'}:{' '}
                  {rootsLocked}/{totalRoots}
                </span>
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: totalRoots }).map((_, i) => (
                    <span
                      key={i}
                      className={`inline-block w-5 h-1.5 rounded-full transition-colors ${
                        i < rootsLocked ? 'bg-[#34C759]' : 'bg-white/15'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Desktop-only Inline Figure Blueprint directly underneath the Question (mobile gets dedicated Prime Center Stage below) */}
            {state.puzzle.diagramId && sideBlueprintOpen && (
              <div className="hidden lg:block mt-2 pt-2 border-t border-white/10">
                <Suspense fallback={null}>
                  <ExamDiagram
                    diagramId={state.puzzle.diagramId}
                    accentHex={sector.accentHex}
                    compact
                    onToggleExpand={onToggleDiagramZoom}
                  />
                </Suspense>
              </div>
            )}

            {/* Compact Boss Core + Per-Question 1m/Mark Timer & Live Fastest-Fingers Points */}
            {(state.sectorId === 4 ||
              (timerRatio !== null && state.timeRemainingSec !== null)) && (
              <div
                className={`mt-1.5 sm:mt-2 pt-1.5 border-t border-white/8 grid gap-2 sm:gap-3 ${
                  state.sectorId === 4 && timerRatio !== null ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {state.sectorId === 4 && (
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-mono-tech text-[#F2A496] mb-0.5">
                      <span>Boss Core</span>
                      <span>{state.bossHp}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#D95338] transition-transform duration-300 origin-left"
                        style={{ transform: `scaleX(${Math.max(0, state.bossHp / 100)})` }}
                      />
                    </div>
                  </div>
                )}

                {timerRatio !== null && state.timeRemainingSec !== null && (
                  <div data-testid="question-timer-bar">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono-tech mb-0.5">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          isLowTime ? 'text-[#D95338] font-bold' : 'text-[#3DC5BD]'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span data-testid="question-timer-readout" className="tabular-nums font-bold">
                          {formatCountdown(state.timeRemainingSec)}
                        </span>
                        <span className="text-[#F2EEE6]/45">
                          / {formatCountdown(state.timeLimitSec ?? 60)}
                        </span>
                      </span>
                      <span
                        data-testid="live-speed-points"
                        className="inline-flex items-center gap-1 text-[#D1B675] font-semibold tabular-nums"
                      >
                        <Zap className="w-3 h-3" />
                        +{liveSpeedPoints.points}
                        <span className="hidden sm:inline"> / {liveSpeedPoints.maxPoints}</span> pts (
                        {liveSpeedPoints.timePct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-transform duration-150 origin-left ${
                          isLowTime ? 'bg-[#D95338]' : 'bg-gradient-to-r from-[#3DC5BD] to-[#D1B675]'
                        }`}
                        style={{ transform: `scaleX(${timerRatio})` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Discrete Animated Feedback Strip */}
          {state.feedback && (
            <div
              key={state.feedback.id}
              data-testid="feedback-banner"
              className={`pps-reveal mt-1.5 px-3 py-1 rounded-full border text-[10.5px] sm:text-[11px] font-mono-tech flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 pps-glass max-w-full ${
                state.feedback.kind === 'wrong' || state.feedback.kind === 'timeout'
                  ? 'border-[#D95338]/80 text-[#F8C3B8]'
                  : state.feedback.kind === 'hint_penalty'
                    ? 'border-[#F59E0B]/80 text-[#FDE68A]'
                    : 'border-[#34C759]/70 text-[#B8F3C8]'
              }`}
            >
              <span className="font-semibold">
                <MathText text={state.feedback.message} inheritColor />
              </span>
              {state.feedback.detail && (
                <>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className="text-[#F2EEE6]/75">
                    <MathText text={state.feedback.detail} inheritColor />
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MOBILE PRIME CENTER FIGURE STAGE (< lg): Always visible automatically when question has a figure; stays open for 3D Harmonic Gate otherwise */}
      <div className="lg:hidden flex-1 min-h-0 flex flex-col items-center justify-center">
        {state.puzzle.diagramId && (
          <Suspense fallback={null}>
            <ExamDiagram
              diagramId={state.puzzle.diagramId}
              accentHex={sector.accentHex}
              stage
              onToggleExpand={onToggleDiagramZoom}
            />
          </Suspense>
        )}
      </div>

      {/* MEMO / HINT DRAWER — Bottom sheet on mobile/tablet, right-side drawer on desktop */}
      {state.hintOpen && (
        <aside className="fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] lg:inset-x-auto lg:bottom-auto lg:right-5 lg:top-[134px] z-30 flex flex-col items-stretch lg:items-end gap-2.5 max-h-[58dvh] lg:max-h-[calc(100vh-300px)] overflow-y-auto pps-scroll pointer-events-none">
          {/* Side Marking Guideline / Hint Protocol Drawer */}
          <section
              aria-label="Hint Protocol Algebraic Breakdown"
              data-testid="hint-panel"
              className="pointer-events-auto pps-drawer-right w-full lg:w-[340px] xl:w-[365px] rounded-xl p-3.5 text-left pps-glass-elevated border-[#B09555]/55"
            >
              <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-white/10">
                <span className="inline-flex items-center gap-1.5 font-mono-tech font-bold text-[10px] tracking-[0.16em] uppercase text-[#D1B675]">
                  <Lightbulb className="w-3.5 h-3.5" />
                  {state.campaignId === 'classic'
                    ? 'Help Protocol · Steps'
                    : 'Marking Guideline · Help'}
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={blurClick(onToggleHint)}
                  className="text-[#F2EEE6]/55 hover:text-[#F2EEE6] p-0.5 cursor-pointer"
                  aria-label="Close hint panel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {state.timerEnabled && helpPenaltySec > 0 && (
                <div className="mb-2.5 rounded-lg border border-[#D95338]/40 bg-[#3E140F]/55 px-2.5 py-1.5 text-[10px] font-mono-tech text-[#F8C3B8]">
                  Help cost: <span className="font-bold text-[#FDE68A]">−10% time (−{helpPenaltySec}s)</span>{' '}
                  each time opened &amp; per revealed step.
                </div>
              )}

              <ol className="space-y-2 text-xs text-[#F2EEE6]/90">
                {state.puzzle.hintSteps.slice(0, state.hintStepIndex).map((step, idx) => (
                  <li key={idx} className="pps-reveal flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#B09555]/25 border border-[#B09555]/50 text-[#D1B675] font-mono-tech text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">
                      <MathText text={step} className="!justify-start text-left" />
                    </span>
                  </li>
                ))}
              </ol>

              {state.hintStepIndex < state.puzzle.hintSteps.length && (
                <div className="mt-3 flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-[10px] font-mono-tech text-[#F2EEE6]/50">
                    Step {state.hintStepIndex} of {state.puzzle.hintSteps.length}
                  </span>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="reveal-next-step-btn"
                    onClick={blurClick(onNextHintStep)}
                    className="text-[11px] font-semibold text-[#D1B675] hover:text-[#F2EEE6] px-2.5 py-1 rounded-md border border-[#B09555]/55 bg-[#B09555]/15 hover:bg-[#B09555]/25 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {state.timerEnabled && helpPenaltySec > 0
                      ? `Next Step (−10% · −${helpPenaltySec}s)`
                      : 'Reveal Next Step'}
                  </button>
                </div>
              )}
            </section>
        </aside>
      )}

      {/* UNIFIED ADAPTIVE BOTTOM ANSWER PAD (always open on mobile; collapsible on desktop) */}
      <div className="shrink-0 flex flex-col items-center">
        <button
          type="button"
          tabIndex={-1}
          onClick={blurClick(() => setDeckCollapsed((v) => !v))}
          aria-label={deckCollapsed ? 'Expand Quick-Fire Deck' : 'Collapse Quick-Fire Deck'}
          className="hidden lg:inline-flex pointer-events-auto items-center gap-1.5 px-3 py-1 mb-1 rounded-t-lg border border-b-0 border-white/12 bg-[#091E35]/90 text-[10px] font-mono-tech uppercase tracking-wider text-[#F2EEE6]/60 hover:text-[#D1B675] transition cursor-pointer"
        >
          {deckCollapsed ? (
            <>
              <ChevronUp className="w-3 h-3" />
              <span>Show Quick-Fire Deck</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3 h-3" />
              <span>Hide Quick-Fire Deck</span>
            </>
          )}
        </button>

        {!deckCollapsed && (
          <div
            data-testid="quick-fire-deck"
            className={`pointer-events-auto w-full rounded-xl pps-glass px-2 sm:px-3 py-2 sm:py-2.5 overflow-y-auto pps-scroll ${
              hasFigure ? 'max-h-[30dvh] lg:max-h-none' : 'max-h-[38dvh] lg:max-h-none'
            } ${useSpaciousGrid ? 'max-w-[920px]' : 'max-w-[860px]'}`}
          >
            <div className="lg:hidden text-center text-[10px] font-mono-tech uppercase tracking-[0.14em] text-[#D1B675]/90 mb-1.5">
              {isMultiLock
                ? `Tap ${Math.max(1, totalRoots - rootsLocked)} answer${totalRoots - rootsLocked === 1 ? '' : 's'} to unlock gate`
                : 'Tap the correct answer to fire'}
            </div>

            <div
              className={`grid gap-1.5 sm:gap-2 ${
                useSpaciousGrid
                  ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                  : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
              }`}
            >
              {state.puzzle.options.map((opt, idx) => {
                const status = state.nodeStatuses[idx];
                const isHovered = hoveredSlot === idx;
                const disabled = status !== 'idle';
                const len = opt.label.length;
                const labelSizeClass =
                  len <= 6
                    ? 'text-lg sm:text-xl'
                    : len <= 14
                      ? 'text-[13.5px] sm:text-[15px]'
                      : 'text-xs sm:text-[13px] leading-snug';

                return (
                  <button
                    key={opt.id}
                    type="button"
                    tabIndex={-1}
                    disabled={disabled}
                    data-slot-index={idx}
                    onMouseEnter={() => !disabled && onDeckHoverSlot(idx)}
                    onMouseLeave={() => onDeckHoverSlot(null)}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      e.currentTarget.blur();
                      onFireSlot(idx, {
                        clientX: rect.left + rect.width / 2,
                        clientY: rect.top + rect.height / 2,
                      });
                    }}
                    aria-label={`Fire at Node ${idx + 1}: value ${opt.label}`}
                    className={`group relative flex rounded-lg border transition-all ${
                      useSpaciousGrid
                        ? 'flex-row lg:flex-col items-center justify-between gap-2 lg:gap-0 py-2 px-3 lg:px-2.5 min-h-[42px] lg:min-h-[60px]'
                        : 'flex-col items-center justify-center lg:justify-between py-2 px-2 lg:px-2.5 min-h-[46px] lg:min-h-[68px]'
                    } ${
                      status === 'locked'
                        ? 'border-[#34C759]/80 bg-[#0B342A]/85 text-[#B8F3C8] cursor-default'
                        : status === 'wrong'
                          ? 'border-[#D95338]/55 bg-[#3E140F]/65 text-[#F8A596]/60 line-through cursor-not-allowed'
                          : isHovered
                            ? 'border-[#F59E0B] bg-[#162B46] text-[#FBBF24] cursor-pointer -translate-y-0.5 shadow-[0_6px_22px_rgba(245,158,11,0.32)]'
                            : 'border-white/12 hover:border-[#F59E0B]/90 bg-[#0D2440]/85 hover:bg-[#162B46] hover:text-[#FBBF24] text-[#F2EEE6] cursor-pointer active:scale-[0.96]'
                    }`}
                  >
                    <div
                      className={`items-center justify-between text-[10px] font-mono-tech leading-none ${
                        status !== 'idle'
                          ? 'flex'
                          : 'hidden lg:flex'
                      } ${useSpaciousGrid ? 'shrink-0 lg:w-full order-2 lg:order-none' : 'w-full'}`}
                    >
                      <span
                        className={`hidden lg:inline ${
                          isHovered && status === 'idle' ? 'text-[#FBBF24] font-bold' : 'text-[#F2EEE6]/45'
                        }`}
                      >
                        [{idx + 1}]
                      </span>
                      {status === 'idle' && isHovered && (
                        <span className="hidden lg:inline-flex items-center gap-0.5 text-[9px] uppercase tracking-wider text-[#FBBF24] font-semibold">
                          <Crosshair className="w-2.5 h-2.5" />
                          Lock
                        </span>
                      )}
                      {status === 'locked' && (
                        <span className="text-[9px] uppercase tracking-wider text-[#34C759] font-semibold">
                          Locked
                        </span>
                      )}
                      {status === 'wrong' && (
                        <span className="text-[9px] uppercase tracking-wider text-[#D95338]">
                          Miss
                        </span>
                      )}
                    </div>

                    <span
                      className={`font-sans font-semibold break-words my-0.5 lg:my-1 ${
                        useSpaciousGrid
                          ? 'text-left lg:text-center flex-1 lg:flex-none lg:w-full order-1 lg:order-none'
                          : 'text-center w-full'
                      } ${labelSizeClass}`}
                    >
                      <MathText
                        text={opt.label}
                        inheritColor
                        className={useSpaciousGrid ? '!justify-start lg:!justify-center' : undefined}
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="hidden lg:flex mt-2 items-center justify-between gap-2 text-[10px] font-mono-tech text-[#F2EEE6]/50 px-0.5">
              <span>
                Click 3D nodes or press <span className="text-[#D1B675]">1–6</span> · Drag / WASD orbit ·{' '}
                <span className="text-[#D1B675]">Q</span> Ledger
                {state.puzzle.diagramId ? (
                  <>
                    {' '}
                    · <span className="text-[#D1B675]">B</span> Blueprint
                  </>
                ) : null}
              </span>
              <button
                type="button"
                tabIndex={-1}
                onClick={blurClick(onToggleHint)}
                className="inline-flex items-center gap-1 text-[#D1B675] hover:text-[#F2EEE6] font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Lightbulb className="w-3 h-3" />
                <span>
                  {state.hintOpen
                    ? 'Hide Help'
                    : state.timerEnabled && helpPenaltySec > 0
                      ? `Help (−10% · −${helpPenaltySec}s)`
                      : 'Help / Memo'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
