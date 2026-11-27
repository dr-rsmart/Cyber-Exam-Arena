import React, { useEffect, useMemo, useState } from 'react';
import { Award, Clock, Crown, Medal, Trophy, X, Zap } from 'lucide-react';
import { fetchLeaderboardFromApi } from '../game/apiClient';
import { getLeaderboardRankings, type RankedLeaderboardRow } from '../game/leaderboard';
import {
  CAMPAIGNS,
  isLeaderboardEligibleCampaign,
  LEADERBOARD_CAMPAIGN_ORDER,
} from '../game/mathEngine';
import { getAvatarOption, getInitials } from '../game/profile';
import type { CampaignId, LeaderboardBoard, PlayerProfile } from '../game/types';
import { getNscAchievementLevel } from './ExamLedgerDrawer';

interface LeaderboardModalProps {
  open: boolean;
  initialBoard?: LeaderboardBoard;
  initialCampaign?: CampaignId | 'all';
  activeProfile: PlayerProfile | null;
  revision?: number;
  onClose: () => void;
}

function formatTimeMMSS(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  open,
  initialBoard = 'exam_mark',
  initialCampaign = 'all',
  activeProfile,
  revision = 0,
  onClose,
}) => {
  const safeInitialCampaign: CampaignId | 'all' =
    initialCampaign !== 'all' && !isLeaderboardEligibleCampaign(initialCampaign)
      ? 'all'
      : initialCampaign;
  const [board, setBoard] = useState<LeaderboardBoard>(initialBoard);
  const [campaignFilter, setCampaignFilter] = useState<CampaignId | 'all'>(safeInitialCampaign);
  const [remoteRows, setRemoteRows] = useState<RankedLeaderboardRow[] | null>(null);

  useEffect(() => {
    if (open) {
      setBoard(initialBoard);
      setCampaignFilter(safeInitialCampaign);
    }
  }, [open, initialBoard, safeInitialCampaign]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void fetchLeaderboardFromApi(board, campaignFilter, 50, 0).then((data) => {
      if (cancelled) return;
      setRemoteRows(data ? data.rows : null);
    });
    return () => {
      cancelled = true;
    };
  }, [open, board, campaignFilter, revision]);

  const localRows = useMemo(
    () => getLeaderboardRankings(board, campaignFilter),
    [board, campaignFilter, open, revision],
  );

  const rows = remoteRows ?? localRows;
  const isLiveSynced = remoteRows !== null;

  if (!open) return null;

  const myRow = activeProfile
    ? rows.find((r) => r.entry.playerId === activeProfile.id) ?? null
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#030C15]/80 backdrop-blur-md pointer-events-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cyber-Exam Arena Leaderboards"
        data-testid="leaderboard-modal"
        onClick={(e) => e.stopPropagation()}
        className="pps-modal-enter relative w-full max-w-[820px] max-h-[92dvh] flex flex-col rounded-2xl pps-glass-elevated text-[#F2EEE6] overflow-hidden"
      >
        {/* Top Accent Rule */}
        <div
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{
            background:
              board === 'exam_mark'
                ? 'linear-gradient(90deg, transparent, #D1B675, #B09555, transparent)'
                : 'linear-gradient(90deg, transparent, #3DC5BD, #6B7CF5, transparent)',
          }}
        />

        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-white/10">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <div className="inline-flex items-center gap-2 text-[10px] font-mono-tech uppercase tracking-[0.24em] text-[#D1B675] mb-1">
                <Trophy className="w-3.5 h-3.5" />
                <span>Hall of Scholars · Dual Leaderboards</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9px] tracking-wider border ${
                    isLiveSynced
                      ? 'border-[#34C759]/50 bg-[#34C759]/15 text-[#6EE7B7]'
                      : 'border-white/15 bg-white/5 text-[#F2EEE6]/55'
                  }`}
                >
                  {isLiveSynced ? 'LIVE DB' : 'LOCAL'}
                </span>
              </div>
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#F2EEE6]">
                Cyber-Exam Arena Standings
              </h2>
              <p className="text-[11px] font-mono-tech text-[#F2EEE6]/55 mt-0.5">
                Mathematics · The Quadratic City · Official Ranked Exams Only (Test Run excluded)
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Leaderboard"
              className="w-9 h-9 rounded-lg border border-white/14 bg-[#0D2440] hover:border-[#B09555]/75 text-[#F2EEE6]/75 hover:text-[#F2EEE6] flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Dual-Board Switcher: Exam Mark x Fastest Fingers */}
          <div
            role="tablist"
            aria-label="Leaderboard Type"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={board === 'exam_mark'}
              data-testid="leaderboard-tab-exam-mark"
              onClick={() => setBoard('exam_mark')}
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition cursor-pointer ${
                board === 'exam_mark'
                  ? 'bg-[#132B4B] border-[#D1B675] text-[#F2EEE6] shadow-[0_8px_24px_rgba(176,149,85,0.2)]'
                  : 'bg-[#07182A]/80 border-white/10 text-[#F2EEE6]/65 hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                    board === 'exam_mark'
                      ? 'bg-[#B09555]/20 border-[#D1B675]/60 text-[#D1B675]'
                      : 'bg-white/5 border-white/10 text-[#F2EEE6]/50'
                  }`}
                >
                  <Award className="w-4 h-4" />
                </span>
                <div>
                  <div className="font-semibold text-sm">Exam Mark Leaderboard</div>
                  <div className="text-[10px] font-mono-tech text-[#F2EEE6]/55">
                    Highest Exam % &amp; Marks Earned
                  </div>
                </div>
              </div>
              {board === 'exam_mark' && (
                <span className="text-[9px] font-mono-tech font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#B09555]/25 text-[#D1B675]">
                  Active
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={board === 'fastest_fingers'}
              data-testid="leaderboard-tab-fastest-fingers"
              onClick={() => setBoard('fastest_fingers')}
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition cursor-pointer ${
                board === 'fastest_fingers'
                  ? 'bg-[#132B4B] border-[#3DC5BD] text-[#F2EEE6] shadow-[0_8px_24px_rgba(61,197,189,0.2)]'
                  : 'bg-[#07182A]/80 border-white/10 text-[#F2EEE6]/65 hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                    board === 'fastest_fingers'
                      ? 'bg-[#3DC5BD]/20 border-[#3DC5BD]/60 text-[#3DC5BD]'
                      : 'bg-white/5 border-white/10 text-[#F2EEE6]/50'
                  }`}
                >
                  <Zap className="w-4 h-4" />
                </span>
                <div>
                  <div className="font-semibold text-sm">Fastest Fingers Leaderboard</div>
                  <div className="text-[10px] font-mono-tech text-[#F2EEE6]/55">
                    Most Speed Points (Time Left % × Marks × 100)
                  </div>
                </div>
              </div>
              {board === 'fastest_fingers' && (
                <span className="text-[9px] font-mono-tech font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#3DC5BD]/20 text-[#3DC5BD]">
                  Active
                </span>
              )}
            </button>
          </div>

          {/* Campaign Filters + Scoring Formula Callout */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCampaignFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-tech border transition cursor-pointer ${
                  campaignFilter === 'all'
                    ? 'bg-[#132B4B] border-[#B09555] text-[#D1B675] font-semibold'
                    : 'bg-[#07182A]/80 border-white/10 text-[#F2EEE6]/60 hover:text-[#F2EEE6]'
                }`}
              >
                All Official Packs
              </button>
              {LEADERBOARD_CAMPAIGN_ORDER.map((cid) => (
                <button
                  key={cid}
                  type="button"
                  onClick={() => setCampaignFilter(cid)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-tech border transition cursor-pointer ${
                    campaignFilter === cid
                      ? 'bg-[#132B4B] border-[#B09555] text-[#D1B675] font-semibold'
                      : 'bg-[#07182A]/80 border-white/10 text-[#F2EEE6]/60 hover:text-[#F2EEE6]'
                  }`}
                >
                  {CAMPAIGNS[cid].shortName}
                </button>
              ))}
            </div>

            <div className="text-[10px] font-mono-tech text-[#F2EEE6]/55">
              {board === 'exam_mark'
                ? 'Sorted by Exam Mark % → Marks → Accuracy'
                : 'Points = (Seconds Left / Total Seconds) × (Marks × 100)'}
            </div>
          </div>
        </div>

        {/* Active Player Standing Banner */}
        {activeProfile && (
          <div className="px-5 sm:px-6 py-2.5 bg-[#07182A]/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tech">
            <div className="flex items-center gap-2">
              <span className="rounded px-1.5 py-0.5 text-[9px] uppercase font-bold bg-[#B09555]/25 text-[#D1B675] border border-[#B09555]/50">
                Your Rank
              </span>
              <span className="text-[#F2EEE6] font-semibold">{activeProfile.displayName}</span>
              <span className="text-[#F2EEE6]/50">({activeProfile.handle})</span>
            </div>

            {myRow ? (
              <div className="flex items-center gap-3">
                <span className="text-[#D1B675] font-bold">
                  #{myRow.rank} of {rows.length}
                </span>
                <span className="text-[#F2EEE6]/70">
                  {myRow.entry.examMarksEarned}/{myRow.entry.examMarksTotal}m ({myRow.entry.examMarkPct}%)
                </span>
                <span className="text-[#3DC5BD] font-bold">
                  {myRow.entry.speedPoints.toLocaleString()} pts
                </span>
              </div>
            ) : (
              <span className="text-[#3DC5BD]">
                Complete a run to post your official standing on this board!
              </span>
            )}
          </div>
        )}

        {/* Ranked Table */}
        <div className="flex-1 overflow-y-auto pps-scroll px-3 sm:px-6 py-2.5 sm:py-3">
          <div className="space-y-2">
            {rows.map(({ rank, entry }) => {
              const av = getAvatarOption(entry.avatarId);
              const isMe = activeProfile?.id === entry.playerId;
              const level = getNscAchievementLevel(entry.examMarkPct);

              return (
                <div
                  key={`${entry.id}-${board}`}
                  data-testid={isMe ? 'leaderboard-my-row' : undefined}
                  className={`flex items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-2.5 sm:py-3 rounded-xl border transition ${
                    isMe
                      ? 'bg-[#132B4B]/95 border-[#D1B675] shadow-[0_6px_20px_rgba(176,149,85,0.2)]'
                      : rank <= 3
                        ? 'bg-[#0D2440]/90 border-white/14'
                        : 'bg-[#07182A]/75 border-white/8'
                  }`}
                >
                  {/* Rank + Avatar + Identity */}
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                    <div className="w-6 sm:w-8 flex items-center justify-center shrink-0">
                      {rank === 1 ? (
                        <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-[#FACC15]" />
                      ) : rank === 2 ? (
                        <Medal className="w-4 h-4 sm:w-5 sm:h-5 text-[#CBD5E1]" />
                      ) : rank === 3 ? (
                        <Medal className="w-4 h-4 sm:w-5 sm:h-5 text-[#D97706]" />
                      ) : (
                        <span className="font-mono-tech text-xs font-bold text-[#F2EEE6]/50">
                          #{rank}
                        </span>
                      )}
                    </div>

                    <div
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center font-mono-tech font-bold text-[11px] sm:text-xs border shrink-0"
                      style={{
                        backgroundColor: av.surfaceHex,
                        borderColor: av.accentHex,
                        color: av.accentHex,
                      }}
                    >
                      {getInitials(entry.playerName)}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-xs sm:text-sm text-[#F2EEE6] truncate">
                          {entry.playerName}
                        </span>
                        {isMe && (
                          <span className="rounded px-1.5 py-0.5 text-[9px] font-mono-tech font-bold uppercase bg-[#D1B675] text-[#030C15]">
                            YOU
                          </span>
                        )}
                        {campaignFilter === 'all' && (
                          <span className="rounded px-1.5 py-0.5 text-[9px] font-mono-tech bg-[#091E35] border border-white/12 text-[#3DC5BD]">
                            {CAMPAIGNS[entry.campaignId].shortName}
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] sm:text-[11px] font-mono-tech text-[#F2EEE6]/50 truncate">
                        {entry.playerHandle} · {entry.school}
                      </div>
                    </div>
                  </div>

                  {/* Metrics */}
                  <div className="flex items-center gap-3 sm:gap-6 shrink-0 text-right font-mono-tech">
                    {board === 'exam_mark' ? (
                      <>
                        <div className="hidden sm:block">
                          <div className="text-[10px] uppercase text-[#F2EEE6]/45">Speed Pts</div>
                          <div className="text-xs font-semibold text-[#3DC5BD] tabular-nums">
                            {entry.speedPoints.toLocaleString()} pts
                          </div>
                        </div>
                        <div className="hidden md:block">
                          <div className="text-[10px] uppercase text-[#F2EEE6]/45">Accuracy</div>
                          <div className="text-xs text-[#F2EEE6]/80 tabular-nums">
                            {entry.accuracy}%
                          </div>
                        </div>
                        <div className="min-w-[78px] sm:min-w-[104px]">
                          <div className="text-sm sm:text-base font-bold text-[#D1B675] tabular-nums leading-tight">
                            {entry.examMarkPct}%
                          </div>
                          <div className="text-[9.5px] sm:text-[10px] text-[#F2EEE6]/60 tabular-nums">
                            {entry.examMarksEarned}/{entry.examMarksTotal}m · L{level.level}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="hidden sm:block">
                          <div className="text-[10px] uppercase text-[#F2EEE6]/45">Exam Mark</div>
                          <div className="text-xs font-semibold text-[#D1B675] tabular-nums">
                            {entry.examMarksEarned}/{entry.examMarksTotal}m ({entry.examMarkPct}%)
                          </div>
                        </div>
                        <div className="hidden md:block">
                          <div className="text-[10px] uppercase text-[#F2EEE6]/45">Run Time</div>
                          <div className="text-xs text-[#F2EEE6]/80 tabular-nums inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-[#F2EEE6]/45" />
                            {formatTimeMMSS(entry.elapsedSec)}
                          </div>
                        </div>
                        <div className="min-w-[84px] sm:min-w-[112px]">
                          <div className="text-sm sm:text-base font-bold text-[#3DC5BD] tabular-nums leading-tight">
                            {entry.speedPoints.toLocaleString()} pts
                          </div>
                          <div className="text-[9.5px] sm:text-[10px] text-[#F2EEE6]/60 tabular-nums">
                            {entry.avgSpeedPct}% avg left
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
