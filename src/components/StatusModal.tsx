import React from 'react';
import {
  ArrowRight,
  Award,
  Home,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import type { RecordedRunRankings } from '../game/leaderboard';
import { getCampaignConfig, getSectorConfig } from '../game/mathEngine';
import type { GameState, LeaderboardBoard, MasteryRecord, SectorId } from '../game/types';
import { computeCampaignMasteryStats, getNscAchievementLevel } from './ExamLedgerDrawer';

interface StatusModalProps {
  state: GameState;
  mastery: MasteryRecord;
  lastRunRankings: RecordedRunRankings | null;
  onResume: () => void;
  onNextSector: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onOpenLeaderboard: (board?: LeaderboardBoard) => void;
}

function formatDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const MasteryRing: React.FC<{ pct: number; accent: string; sublabel: string }> = ({
  pct,
  accent,
  sublabel,
}) => {
  const r = 34;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circ * (1 - clamped / 100);
  return (
    <div className="relative w-[88px] h-[88px] shrink-0 flex items-center justify-center">
      <svg viewBox="0 0 84 84" className="w-full h-full -rotate-90">
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="6"
        />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke={accent}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono-tech font-bold text-base text-[#F2EEE6] leading-none">
          {clamped}%
        </span>
        <span className="font-mono-tech text-[9px] uppercase tracking-wider text-[#D1B675] mt-0.5">
          {sublabel}
        </span>
      </div>
    </div>
  );
};

export const StatusModal: React.FC<StatusModalProps> = ({
  state,
  mastery,
  lastRunRankings,
  onResume,
  onNextSector,
  onRestart,
  onReturnTitle,
  onOpenLeaderboard,
}) => {
  if (state.phase === 'title' || state.phase === 'playing') return null;

  const campaign = getCampaignConfig(state.campaignId);
  const currentSector = getSectorConfig(state.sectorId, state.campaignId);
  const nextSector =
    state.sectorId < 4
      ? getSectorConfig((state.sectorId + 1) as SectorId, state.campaignId)
      : null;
  const snap = state.endSnapshot;
  const masteryStats = computeCampaignMasteryStats(state.campaignId, mastery);
  const achievement = getNscAchievementLevel(snap?.examMarkPct ?? masteryStats.pct);

  const topRuleColor =
    state.phase === 'gameover'
      ? '#D95338'
      : state.phase === 'victory' || state.phase === 'sector_clear'
        ? '#B09555'
        : '#3DC5BD';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-[#030C15]/78 backdrop-blur-md">
      <div
        role="dialog"
        aria-modal="true"
        data-testid={`modal-${state.phase}`}
        className="pps-modal-enter relative w-full max-w-[460px] max-h-[92dvh] overflow-y-auto pps-scroll rounded-2xl p-5 sm:p-7 text-[#F2EEE6] pps-glass-elevated"
      >
        {/* Top Sovereign Hairline Rule */}
        <div
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{
            background: `linear-gradient(90deg, transparent, ${topRuleColor}, #D1B675, transparent)`,
          }}
        />

        {state.phase === 'paused' && (
          <>
            <div className="text-[10px] font-mono-tech text-[#3DC5BD] uppercase tracking-[0.26em] mb-1">
              Arena Suspended
            </div>
            <h2 className="font-editorial font-semibold text-2xl text-[#F2EEE6] mb-1.5">
              Session Paused
            </h2>
            <p className="text-xs font-mono-tech text-[#F2EEE6]/60 mb-5">
              {state.campaignId !== 'classic' ? `${campaign.shortName} · ` : ''}
              {currentSector.code} · {currentSector.name}
            </p>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="rounded-xl border border-white/10 bg-[#07182A]/85 p-3.5">
                <div className="text-[10px] font-mono-tech uppercase tracking-wider text-[#F2EEE6]/55">
                  Score
                </div>
                <div className="font-mono-tech font-bold text-xl tabular-nums text-[#D1B675] mt-0.5">
                  {state.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#07182A]/85 p-3.5">
                <div className="text-[10px] font-mono-tech uppercase tracking-wider text-[#F2EEE6]/55">
                  Shield Integrity
                </div>
                <div className="font-mono-tech font-bold text-xl tabular-nums text-[#3DC5BD] mt-0.5">
                  {state.integrity} / {state.maxIntegrity}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="pps-gold-cta w-full py-3 px-4 rounded-lg font-sans font-bold text-sm tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume Session
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  className="py-2.5 px-4 rounded-lg border border-white/14 hover:border-[#B09555]/70 bg-[#0D2440] hover:bg-[#132B4B] text-[#F2EEE6] font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#D1B675]" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="py-2.5 px-4 rounded-lg border border-white/14 hover:border-[#B09555]/70 bg-[#0D2440] hover:bg-[#132B4B] text-[#F2EEE6] font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5 text-[#D1B675]" />
                  Title Screen
                </button>
              </div>
            </div>
          </>
        )}

        {state.phase === 'sector_clear' && nextSector && (
          <>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech text-[#34C759] uppercase tracking-[0.24em] mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              Harmonic Gate Synchronized
            </div>
            <h2 className="font-editorial font-semibold text-2xl text-[#F2EEE6] mb-1.5">
              {currentSector.name} Cleared
            </h2>
            <p className="text-sm text-[#F2EEE6]/72 mb-5 leading-relaxed">
              Advancing to <span className="font-semibold text-[#D1B675]">{nextSector.name}</span> —{' '}
              {nextSector.subtitle}
            </p>

            <div className="grid grid-cols-3 gap-2.5 mb-6">
              <div className="rounded-xl border border-white/10 bg-[#07182A]/85 p-3">
                <div className="text-[10px] font-mono-tech uppercase text-[#F2EEE6]/50">Score</div>
                <div className="font-mono-tech font-bold text-lg tabular-nums text-[#D1B675] mt-0.5">
                  {state.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#07182A]/85 p-3">
                <div className="text-[10px] font-mono-tech uppercase text-[#F2EEE6]/50">Solved</div>
                <div className="font-mono-tech font-bold text-lg tabular-nums text-[#F2EEE6] mt-0.5">
                  {state.equationsSolved}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#07182A]/85 p-3">
                <div className="text-[10px] font-mono-tech uppercase text-[#F2EEE6]/50">Shield</div>
                <div className="font-mono-tech font-bold text-lg tabular-nums text-[#3DC5BD] mt-0.5">
                  {state.integrity}/{state.maxIntegrity}
                </div>
              </div>
            </div>

            <button
              type="button"
              data-next-sector="true"
              onClick={onNextSector}
              className="pps-gold-cta w-full py-3 px-4 rounded-lg font-sans font-bold text-sm tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Enter {nextSector.code}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        )}

        {state.phase === 'victory' && snap && (
          <>
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech text-[#D1B675] uppercase tracking-[0.22em] mb-1">
                  <Award className="w-3.5 h-3.5" />
                  {state.campaignId === 'classic'
                    ? 'Citadel Synchronized'
                    : `Level ${achievement.level} · ${achievement.label}`}
                </div>
                <h2 className="font-editorial font-semibold text-2xl sm:text-3xl text-[#F2EEE6] leading-tight">
                  {state.campaignId === 'classic'
                    ? 'Citadel Core Mastered'
                    : `${campaign.shortName} Complete`}
                </h2>
                <p className="text-xs text-[#F2EEE6]/70 mt-1.5 leading-relaxed">
                  {state.campaignId === 'classic'
                    ? 'All four mathematical sectors synchronized across The Quadratic City.'
                    : `${snap.campaignName} completed with official Marking Guideline precision.`}
                </p>
              </div>
              <MasteryRing pct={snap.examMarkPct} accent="#D1B675" sublabel="Exam Mark" />
            </div>

            <div className="grid grid-cols-3 gap-2.5 mb-3.5">
              <div className="rounded-xl border border-white/10 bg-[#07182A]/85 p-3">
                <div className="text-[10px] font-mono-tech uppercase text-[#F2EEE6]/50">
                  Speed Pts
                </div>
                <div className="font-mono-tech font-bold text-lg tabular-nums text-[#3DC5BD] mt-0.5">
                  {snap.score.toLocaleString()}
                </div>
                <div className="text-[10px] font-mono-tech text-[#F2EEE6]/45">
                  {snap.avgSpeedPct}% avg speed
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#07182A]/85 p-3">
                <div className="text-[10px] font-mono-tech uppercase text-[#F2EEE6]/50">
                  Exam Mark
                </div>
                <div className="font-mono-tech font-bold text-lg tabular-nums text-[#D1B675] mt-0.5">
                  {snap.examMarksEarned}/{snap.examMarksTotal}
                </div>
                <div className="text-[10px] font-mono-tech text-[#F2EEE6]/45">
                  {snap.accuracy}% accuracy
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#07182A]/85 p-3">
                <div className="text-[10px] font-mono-tech uppercase text-[#F2EEE6]/50">Time</div>
                <div className="font-mono-tech font-bold text-lg tabular-nums text-[#F2EEE6] mt-0.5">
                  {formatDuration(snap.elapsedSec)}
                </div>
                <div className="text-[10px] font-mono-tech text-[#F2EEE6]/45">
                  {snap.hintsUsed} {snap.hintsUsed === 1 ? 'Help' : 'Helps'}
                </div>
              </div>
            </div>

            {!campaign.leaderboardEligible ? (
              <div className="rounded-xl border border-[#3DC5BD]/35 bg-[#07182A]/90 px-3.5 py-2.5 mb-4 text-[11px] font-mono-tech text-[#3DC5BD] leading-relaxed">
                <span className="font-bold uppercase tracking-wider text-[#D1B675]">
                  Test Run · Practice Only:
                </span>{' '}
                Not counted toward the leaderboard. Launch an official NSC exam from the Main Menu
                to compete for rankings.
              </div>
            ) : (
              lastRunRankings && (
                <div className="grid grid-cols-2 gap-2 mb-4">
                  <button
                    type="button"
                    onClick={() => onOpenLeaderboard('exam_mark')}
                    className="rounded-xl border border-[#B09555]/45 bg-[#0D2440]/85 hover:bg-[#132B4B] px-3 py-2 text-left transition cursor-pointer"
                  >
                    <div className="inline-flex items-center gap-1 text-[9px] font-mono-tech uppercase tracking-wider text-[#D1B675]">
                      <Award className="w-3 h-3" />
                      Exam Mark Rank
                    </div>
                    <div className="font-mono-tech text-sm font-bold text-[#F2EEE6] mt-0.5">
                      #{lastRunRankings.examMarkRank}{' '}
                      <span className="text-[10px] font-normal text-[#F2EEE6]/50">
                        of {lastRunRankings.totalContenders}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLeaderboard('fastest_fingers')}
                    className="rounded-xl border border-[#3DC5BD]/45 bg-[#0D2440]/85 hover:bg-[#132B4B] px-3 py-2 text-left transition cursor-pointer"
                  >
                    <div className="inline-flex items-center gap-1 text-[9px] font-mono-tech uppercase tracking-wider text-[#3DC5BD]">
                      <Zap className="w-3 h-3" />
                      Fastest Fingers Rank
                    </div>
                    <div className="font-mono-tech text-sm font-bold text-[#F2EEE6] mt-0.5">
                      #{lastRunRankings.fastestFingersRank}{' '}
                      <span className="text-[10px] font-normal text-[#F2EEE6]/50">
                        of {lastRunRankings.totalContenders}
                      </span>
                    </div>
                  </button>
                </div>
              )
            )}

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="pps-gold-cta w-full py-3 px-4 rounded-lg font-sans font-bold text-sm tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenLeaderboard('fastest_fingers')}
                  className="py-2.5 px-4 rounded-lg border border-[#B09555]/50 hover:border-[#D1B675] bg-[#0D2440] hover:bg-[#132B4B] text-[#D1B675] font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Leaderboards
                </button>
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="py-2.5 px-4 rounded-lg border border-white/14 hover:border-[#B09555]/70 bg-[#0D2440] hover:bg-[#132B4B] text-[#F2EEE6] font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5 text-[#D1B675]" />
                  Main Menu
                </button>
              </div>
            </div>
          </>
        )}

        {state.phase === 'gameover' && snap && (
          <>
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech text-[#D95338] uppercase tracking-[0.22em] mb-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Harmonic Shield Depleted
                </div>
                <h2 className="font-editorial font-semibold text-2xl sm:text-3xl text-[#F2EEE6]">
                  Arena Overload
                </h2>
                <p className="text-xs text-[#F2EEE6]/70 mt-1.5 leading-relaxed">
                  Reached {getSectorConfig(snap.sectorReached, snap.campaignId).code}:{' '}
                  {snap.sectorName}. Remember: Help [H] reveals steps at a 10% time cost.
                </p>
              </div>
              <MasteryRing pct={snap.examMarkPct} accent="#D95338" sublabel="Exam Mark" />
            </div>

            <div className="grid grid-cols-3 gap-2.5 mb-4">
              <div className="rounded-xl border border-white/10 bg-[#07182A]/85 p-3">
                <div className="text-[10px] font-mono-tech uppercase text-[#F2EEE6]/50">
                  Exam Mark
                </div>
                <div className="font-mono-tech font-bold text-lg tabular-nums text-[#D1B675] mt-0.5">
                  {snap.examMarksEarned}/{snap.examMarksTotal}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#07182A]/85 p-3">
                <div className="text-[10px] font-mono-tech uppercase text-[#F2EEE6]/50">
                  Speed Pts
                </div>
                <div className="font-mono-tech font-bold text-lg tabular-nums text-[#3DC5BD] mt-0.5">
                  {snap.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#07182A]/85 p-3">
                <div className="text-[10px] font-mono-tech uppercase text-[#F2EEE6]/50">Solved</div>
                <div className="font-mono-tech font-bold text-lg tabular-nums text-[#F2EEE6] mt-0.5">
                  {snap.equationsSolved}
                </div>
              </div>
            </div>

            {!campaign.leaderboardEligible ? (
              <div className="rounded-xl border border-[#3DC5BD]/35 bg-[#07182A]/90 px-3.5 py-2.5 mb-4 text-[11px] font-mono-tech text-[#3DC5BD] leading-relaxed">
                <span className="font-bold uppercase tracking-wider text-[#D1B675]">
                  Test Run · Practice Only:
                </span>{' '}
                Not counted toward the leaderboard. Try again or launch an official NSC exam to get
                ranked.
              </div>
            ) : (
              lastRunRankings && (
                <div className="grid grid-cols-2 gap-2 mb-4">
                  <button
                    type="button"
                    onClick={() => onOpenLeaderboard('exam_mark')}
                    className="rounded-xl border border-[#B09555]/40 bg-[#0D2440]/85 hover:bg-[#132B4B] px-3 py-2 text-left transition cursor-pointer"
                  >
                    <div className="inline-flex items-center gap-1 text-[9px] font-mono-tech uppercase tracking-wider text-[#D1B675]">
                      <Award className="w-3 h-3" />
                      Exam Mark Rank
                    </div>
                    <div className="font-mono-tech text-sm font-bold text-[#F2EEE6] mt-0.5">
                      #{lastRunRankings.examMarkRank}{' '}
                      <span className="text-[10px] font-normal text-[#F2EEE6]/50">
                        of {lastRunRankings.totalContenders}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLeaderboard('fastest_fingers')}
                    className="rounded-xl border border-[#3DC5BD]/40 bg-[#0D2440]/85 hover:bg-[#132B4B] px-3 py-2 text-left transition cursor-pointer"
                  >
                    <div className="inline-flex items-center gap-1 text-[9px] font-mono-tech uppercase tracking-wider text-[#3DC5BD]">
                      <Zap className="w-3 h-3" />
                      Fastest Fingers Rank
                    </div>
                    <div className="font-mono-tech text-sm font-bold text-[#F2EEE6] mt-0.5">
                      #{lastRunRankings.fastestFingersRank}{' '}
                      <span className="text-[10px] font-normal text-[#F2EEE6]/50">
                        of {lastRunRankings.totalContenders}
                      </span>
                    </div>
                  </button>
                </div>
              )
            )}

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="w-full py-3 px-4 rounded-lg bg-[#D95338] hover:bg-[#e56348] text-[#F2EEE6] font-sans font-bold text-sm tracking-wide inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-[0_8px_24px_rgba(217,83,56,0.32)]"
              >
                <RotateCcw className="w-4 h-4" />
                Try Again
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenLeaderboard('fastest_fingers')}
                  className="py-2.5 px-4 rounded-lg border border-[#B09555]/50 hover:border-[#D1B675] bg-[#0D2440] hover:bg-[#132B4B] text-[#D1B675] font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Leaderboards
                </button>
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="py-2.5 px-4 rounded-lg border border-white/14 hover:border-[#B09555]/70 bg-[#0D2440] hover:bg-[#132B4B] text-[#F2EEE6] font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5 text-[#D1B675]" />
                  Main Menu
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
