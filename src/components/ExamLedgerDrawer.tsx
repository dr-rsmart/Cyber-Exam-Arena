import React from 'react';
import { Award, CheckCircle2, Compass, HelpCircle, X, XCircle } from 'lucide-react';
import { getAllSectorTemplates, getCampaignConfig, SECTOR_ORDER } from '../game/mathEngine';
import type { CampaignId, MasteryRecord, PuzzleTemplate, SectorId } from '../game/types';

interface ExamLedgerDrawerProps {
  open: boolean;
  campaignId: CampaignId;
  currentSectorId: SectorId;
  currentPuzzleIndex: number;
  highestUnlockedSector: SectorId;
  mastery: MasteryRecord;
  onJumpToPuzzle: (sectorId: SectorId, puzzleIndex: number) => void;
  onClose: () => void;
}

export function computeCampaignMasteryStats(campaignId: CampaignId, mastery: MasteryRecord) {
  const bank = getAllSectorTemplates(campaignId);
  const campaign = getCampaignConfig(campaignId);
  let totalTasks = 0;
  let masteredTasks = 0;
  let assistedTasks = 0;
  let totalMarks = 0;
  let earnedMarks = 0;

  for (const sec of SECTOR_ORDER) {
    const count = campaign.sectors[sec].puzzleCount;
    const list = bank[sec].slice(0, count);
    for (const t of list) {
      totalTasks += 1;
      const m = t.marks ?? 0;
      totalMarks += m;
      const st = mastery[t.id];
      if (st === 'mastered') {
        masteredTasks += 1;
        earnedMarks += m;
      } else if (st === 'assisted') {
        assistedTasks += 1;
        earnedMarks += m;
      }
    }
  }

  const pct =
    totalMarks > 0
      ? Math.round((earnedMarks / totalMarks) * 100)
      : totalTasks > 0
        ? Math.round(((masteredTasks + assistedTasks) / totalTasks) * 100)
        : 0;

  return {
    totalTasks,
    completedTasks: masteredTasks + assistedTasks,
    masteredTasks,
    assistedTasks,
    totalMarks,
    earnedMarks,
    pct,
  };
}

export function getNscAchievementLevel(pct: number): { level: number; label: string } {
  if (pct >= 80) return { level: 7, label: 'Distinction' };
  if (pct >= 70) return { level: 6, label: 'Meritorious' };
  if (pct >= 60) return { level: 5, label: 'Substantial' };
  if (pct >= 50) return { level: 4, label: 'Adequate' };
  if (pct >= 40) return { level: 3, label: 'Moderate' };
  if (pct >= 30) return { level: 2, label: 'Elementary' };
  return { level: 1, label: 'Foundational' };
}

export const ExamLedgerDrawer: React.FC<ExamLedgerDrawerProps> = ({
  open,
  campaignId,
  currentSectorId,
  currentPuzzleIndex,
  highestUnlockedSector,
  mastery,
  onJumpToPuzzle,
  onClose,
}) => {
  if (!open) return null;

  const campaign = getCampaignConfig(campaignId);
  const bank = getAllSectorTemplates(campaignId);
  const stats = computeCampaignMasteryStats(campaignId, mastery);
  const levelInfo = getNscAchievementLevel(stats.pct);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-start bg-[#030C15]/55 backdrop-blur-[3px] pointer-events-auto"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-label="Exam Ledger and Question Navigator"
        data-testid="exam-ledger-drawer"
        onClick={(e) => e.stopPropagation()}
        className="pps-drawer-left h-full w-full max-w-[390px] pps-glass-elevated border-r border-[#B09555]/35 flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#D1B675]" />
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-[#D1B675]">
                Exam Ledger · Navigator
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Exam Ledger"
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-[#0D2440] px-2 py-1 text-[10px] font-mono-tech uppercase tracking-wider text-[#F2EEE6]/80 hover:border-[#B09555]/75 hover:text-[#F2EEE6] transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              [Q]
            </button>
          </div>
          <h2 className="font-editorial text-lg font-semibold text-[#F2EEE6]">{campaign.name}</h2>

          {/* Mastery Summary Card */}
          <div className="mt-3 rounded-lg border border-white/10 bg-[#07182A]/90 p-3">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-mono-tech text-[#F2EEE6]/70">
                {stats.totalMarks > 0
                  ? `${stats.earnedMarks} / ${stats.totalMarks} Marks Mastered`
                  : `${stats.completedTasks} / ${stats.totalTasks} Nodes Mastered`}
              </span>
              <span className="inline-flex items-center gap-1 font-mono-tech font-semibold text-[#D1B675]">
                <Award className="w-3.5 h-3.5" />
                {stats.pct}%{stats.totalMarks > 0 ? ` · L${levelInfo.level}` : ''}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, stats.pct)}%`,
                  background: 'linear-gradient(90deg, #3DC5BD, #D1B675)',
                }}
              />
            </div>
            <div className="mt-2 flex items-center gap-3 text-[10px] font-mono-tech text-[#F2EEE6]/60">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#D1B675]" /> Mastered ({stats.masteredTasks})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#3DC5BD]" /> Assisted ({stats.assistedTasks})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#D95338]" /> Needs Review
              </span>
            </div>
          </div>
        </div>

        {/* Scrollable Sector & Question List */}
        <div className="flex-1 overflow-y-auto pps-scroll px-4 py-3 space-y-4">
          {SECTOR_ORDER.map((secId) => {
            const sec = campaign.sectors[secId];
            const locked = !campaign.unlockAllSectors && secId > highestUnlockedSector;
            const list: PuzzleTemplate[] = bank[secId].slice(0, sec.puzzleCount);

            return (
              <div key={secId}>
                <div className="flex items-center justify-between mb-2 px-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: locked ? '#526171' : sec.accentHex }}
                    />
                    <span className="font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#F2EEE6]/85 truncate">
                      {sec.code} · {sec.name}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono-tech text-[#F2EEE6]/45 shrink-0">
                    {locked ? 'Locked' : `${list.length} tasks`}
                  </span>
                </div>

                <div className="space-y-1">
                  {list.map((t, idx) => {
                    const isCurrent = secId === currentSectorId && idx === currentPuzzleIndex;
                    const st = mastery[t.id];
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          onJumpToPuzzle(secId, idx);
                          onClose();
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg border transition-all flex items-center justify-between gap-2 ${
                          locked
                            ? 'border-white/5 bg-[#07182A]/40 text-[#F2EEE6]/30 cursor-not-allowed'
                            : isCurrent
                              ? 'border-[#B09555] bg-[#132B4B] text-[#F2EEE6] shadow-[0_0_0_1px_rgba(176,149,85,0.35)] cursor-pointer'
                              : 'border-white/8 bg-[#0D2440]/65 hover:border-[#B09555]/55 hover:bg-[#132B4B]/80 text-[#F2EEE6]/85 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {st === 'mastered' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#D1B675] shrink-0" />
                          ) : st === 'assisted' ? (
                            <HelpCircle className="w-3.5 h-3.5 text-[#3DC5BD] shrink-0" />
                          ) : st === 'missed' ? (
                            <XCircle className="w-3.5 h-3.5 text-[#D95338] shrink-0" />
                          ) : (
                            <span
                              className="w-3 h-3 rounded-full border shrink-0"
                              style={{
                                borderColor: isCurrent ? '#D1B675' : 'rgba(242,238,230,0.25)',
                              }}
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-tech text-[11px] font-bold text-[#F2EEE6]">
                                {t.examRef ?? `#${idx + 1}`}
                              </span>
                              <span className="text-[11px] text-[#F2EEE6]/65 truncate">
                                {t.categoryLabel}
                              </span>
                            </div>
                          </div>
                        </div>

                        {t.marks !== undefined && (
                          <span className="shrink-0 font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-[#D1B675]">
                            {t.marks}m
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
};
