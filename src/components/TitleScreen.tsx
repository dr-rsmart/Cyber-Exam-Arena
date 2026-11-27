import React from 'react';
import {
  Award,
  BookOpen,
  Clock,
  Lock,
  LogOut,
  Play,
  RotateCcw,
  ShieldCheck,
  Trophy,
  UserCog,
} from 'lucide-react';
import { CAMPAIGN_ORDER, CAMPAIGNS, getAllSectorTemplates, SECTOR_ORDER } from '../game/mathEngine';
import { getAvatarOption, getInitials } from '../game/profile';
import type { CampaignId, MasteryRecord, PlayerProfile, SectorId } from '../game/types';
import { computeCampaignMasteryStats, getNscAchievementLevel } from './ExamLedgerDrawer';
import { GameLogo } from './GameLogo';

interface TitleScreenProps {
  selectedCampaign: CampaignId;
  selectedSector: SectorId;
  highestUnlockedSector: SectorId;
  bestScore: number;
  timerEnabled: boolean;
  mastery: MasteryRecord;
  activeProfile: PlayerProfile | null;
  onSelectCampaign: (campaignId: CampaignId) => void;
  onSelectSector: (sectorId: SectorId) => void;
  onToggleTimer: () => void;
  onStart: (sectorId?: SectorId) => void;
  onOpenLeaderboard: () => void;
  onManageProfile: () => void;
  onSignOut: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedCampaign,
  selectedSector,
  highestUnlockedSector,
  bestScore,
  timerEnabled,
  mastery,
  activeProfile,
  onSelectCampaign,
  onSelectSector,
  onToggleTimer,
  onStart,
  onOpenLeaderboard,
  onManageProfile,
  onSignOut,
}) => {
  const campaign = CAMPAIGNS[selectedCampaign];
  const unlockedCount = campaign.unlockAllSectors ? 4 : highestUnlockedSector;
  const stats = computeCampaignMasteryStats(selectedCampaign, mastery);
  const levelInfo = getNscAchievementLevel(stats.pct);
  const bank = getAllSectorTemplates(selectedCampaign);
  const avatar = getAvatarOption(activeProfile?.avatarId);

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8 lg:px-10 lg:py-10 pb-[max(1rem,env(safe-area-inset-bottom))] pointer-events-auto lg:pointer-events-none overflow-y-auto pps-scroll"
      style={{
        background:
          'linear-gradient(95deg, rgba(3, 12, 21, 0.97) 0%, rgba(5, 18, 32, 0.93) 36%, rgba(7, 24, 42, 0.65) 55%, rgba(7, 24, 42, 0.28) 100%)',
      }}
    >
      {/* Top Sovereign Masthead */}
      <header className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 pps-reveal pointer-events-auto">
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] font-mono-tech uppercase tracking-[0.2em] sm:tracking-[0.26em] text-[#D1B675]">
            <GameLogo className="w-5 h-5 shrink-0" ariaLabel="Cyber-Exam Arena icon" />
            Cyber-Exam Arena
          </span>
          <span className="hidden sm:inline-block h-3.5 w-px bg-white/15" />
          <span className="hidden sm:inline-block rounded-full border border-[#B09555]/40 bg-[#091E35]/80 px-2.5 py-0.5 text-[10px] font-mono-tech font-semibold tracking-wider text-[#F2EEE6]/85">
            {campaign.subject.toUpperCase()} · {campaign.badge}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {stats.completedTasks > 0 && (
            <div className="hidden xl:flex items-center gap-2 rounded-full border border-[#B09555]/35 bg-[#091E35]/85 px-3 py-1 text-[11px] font-mono-tech text-[#F2EEE6]/85">
              <Award className="w-3.5 h-3.5 text-[#D1B675]" />
              <span>
                {stats.totalMarks > 0
                  ? `${stats.earnedMarks}/${stats.totalMarks} Marks`
                  : `${stats.completedTasks}/${stats.totalTasks} Mastered`}
              </span>
              <span className="text-[#D1B675] font-semibold">
                {stats.pct}%{stats.totalMarks > 0 ? ` · ${levelInfo.label}` : ''}
              </span>
            </div>
          )}
          {bestScore > 0 && (
            <div className="hidden md:block rounded-full border border-white/12 bg-[#091E35]/85 px-3 py-1 text-[11px] font-mono-tech text-[#F2EEE6]/70">
              Best ({campaign.shortName})
              <span className="text-[#D1B675] font-semibold ml-1.5">
                {bestScore.toLocaleString()} pts
              </span>
            </div>
          )}

          <button
            type="button"
            data-testid="menu-leaderboard-btn"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#B09555]/50 bg-[#091E35]/90 hover:bg-[#132B4B] hover:border-[#D1B675] px-3 py-1 text-[11px] font-mono-tech font-semibold text-[#D1B675] transition cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Leaderboards</span>
          </button>

          {activeProfile && (
            <>
              <button
                type="button"
                data-testid="menu-profile-btn"
                onClick={onManageProfile}
                title={
                  activeProfile.email
                    ? `Signed in as ${activeProfile.email}`
                    : 'Manage scholar account'
                }
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#091E35]/90 hover:bg-[#132B4B] hover:border-[#3DC5BD]/70 pl-1.5 pr-3 py-1 text-[11px] font-mono-tech text-[#F2EEE6] transition cursor-pointer"
              >
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border"
                  style={{
                    backgroundColor: avatar.surfaceHex,
                    borderColor: avatar.accentHex,
                    color: avatar.accentHex,
                  }}
                >
                  {getInitials(activeProfile.displayName)}
                </span>
                <span className="max-w-[120px] truncate font-semibold">
                  {activeProfile.displayName}
                </span>
                <UserCog className="w-3 h-3 text-[#3DC5BD]" />
              </button>

              <button
                type="button"
                data-testid="menu-signout-btn"
                onClick={onSignOut}
                title="Sign out of your account"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#091E35]/90 hover:bg-[#2A1519] hover:border-[#D95338]/75 px-3 py-1 text-[11px] font-mono-tech font-semibold text-[#F2EEE6]/80 hover:text-[#F8A596] transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Editorial Left-Third Command Dock */}
      <main className="my-auto max-w-[535px] py-4 sm:py-5 pointer-events-auto">
        <div className="pps-stagger border-l-2 border-[#B09555]/75 pl-4 sm:pl-6">
          {/* Sovereign Harmonic Core Emblem & Editorial Title Lockup */}
          <div className="mb-4 sm:mb-5 flex items-center gap-3 sm:gap-4">
            <GameLogo
              className="w-12 h-12 sm:w-[76px] sm:h-[76px] shrink-0 overflow-visible"
              ariaLabel="The Quadratic City emblem"
            />

            <div className="min-w-0">
              <div className="font-mono-tech text-[9.5px] sm:text-[10px] uppercase tracking-[0.2em] sm:tracking-[0.3em] text-[#D1B675] mb-0.5">
                Cyber-Exam Arena · {campaign.subject}
              </div>
              <h1 className="font-editorial text-2xl sm:text-[42px] font-semibold leading-[1.06] text-[#F2EEE6]">
                The Quadratic <span className="text-[#D1B675]">City</span>
              </h1>
            </div>
          </div>

          {/* Segmented Mission Pack Selector */}
          <div className="mb-3.5 sm:mb-4">
            <div className="text-[10px] font-mono-tech uppercase tracking-[0.2em] text-[#F2EEE6]/55 mb-2">
              Select Mode &amp; Exam Pack
            </div>
            <div
              role="tablist"
              aria-label="Mission Pack Selector"
              className="grid grid-cols-3 gap-1 sm:gap-1.5 rounded-xl border border-white/12 bg-[#07182A]/90 p-1 sm:p-1.5"
            >
              {CAMPAIGN_ORDER.map((cid) => {
                const cfg = CAMPAIGNS[cid];
                const isSelected = selectedCampaign === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    data-campaign-tab={cid}
                    onClick={() => onSelectCampaign(cid)}
                    className={`text-left px-2 sm:px-3 py-2 rounded-lg border transition-all cursor-pointer min-w-0 ${
                      isSelected
                        ? 'bg-[#132B4B] border-[#B09555]/80 text-[#F2EEE6] shadow-[0_6px_18px_rgba(3,12,21,0.45)]'
                        : 'bg-transparent border-transparent hover:bg-[#0D2440]/80 hover:border-white/10 text-[#F2EEE6]/68'
                    }`}
                  >
                    <div
                      className={`text-[8px] sm:text-[9px] font-mono-tech uppercase tracking-[0.12em] sm:tracking-[0.18em] truncate ${
                        isSelected ? 'text-[#D1B675]' : 'text-[#3DC5BD]/85'
                      }`}
                    >
                      {cfg.code}
                    </div>
                    <div className="text-[11px] sm:text-xs font-semibold truncate mt-0.5">
                      {cfg.shortName}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[#F2EEE6]/75 text-xs sm:text-sm leading-relaxed max-w-lg mb-4 sm:mb-5">
            {campaign.subtitle}
          </p>

          {/* Primary Brushed-Gold CTA + Clean Mode Toggle */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 mb-5 sm:mb-6">
            <button
              type="button"
              data-start="true"
              onClick={() => onStart(selectedSector)}
              className="pps-gold-cta w-full sm:w-auto inline-flex items-center justify-center gap-2 font-sans font-bold text-sm tracking-wide px-6 py-3 rounded-lg active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              {selectedCampaign === 'classic' ? 'Start Test Run' : `Launch ${campaign.shortName}`}
            </button>

            <button
              type="button"
              data-testid="toggle-timer"
              onClick={onToggleTimer}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 font-mono-tech text-xs font-semibold px-3 sm:px-3.5 py-2.5 sm:py-3 rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                timerEnabled
                  ? 'bg-[#0D2440]/90 border-[#6B7CF5]/55 text-[#F2EEE6] hover:border-[#B09555]/80'
                  : 'bg-[#0B2D29]/85 border-[#3DC5BD]/65 text-[#F2EEE6] hover:border-[#3DC5BD]'
              }`}
            >
              {timerEnabled ? (
                <>
                  <Clock className="w-3.5 h-3.5 text-[#6B7CF5]" />
                  <span>Timer: 1m / Mark</span>
                </>
              ) : (
                <>
                  <BookOpen className="w-3.5 h-3.5 text-[#3DC5BD]" />
                  <span>Practice: Untimed</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 font-mono-tech font-semibold text-xs px-3 sm:px-3.5 py-2.5 sm:py-3 bg-[#091E35]/85 hover:bg-[#132B4B] text-[#D1B675] border border-[#B09555]/45 hover:border-[#D1B675] rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trophy className="w-3.5 h-3.5" />
              Leaderboard
            </button>

            {selectedSector > 1 && (
              <button
                type="button"
                onClick={() => onStart(1)}
                className="inline-flex items-center gap-1.5 font-sans font-semibold text-xs px-3.5 py-3 bg-[#091E35]/85 hover:bg-[#132B4B] text-[#F2EEE6]/85 border border-white/14 hover:border-[#B09555]/60 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#D1B675]" />
                Sector 1
              </button>
            )}
          </div>

          {/* 4-Sector Architecture Grid */}
          <div>
            <div className="flex items-center justify-between text-[10px] font-mono-tech uppercase tracking-[0.2em] text-[#F2EEE6]/55 mb-2">
              <span>Select District ({unlockedCount} of 4 unlocked)</span>
              {campaign.restoreIntegrityBetweenSectors && (
                <span className="inline-flex items-center gap-1 text-[#3DC5BD]">
                  <ShieldCheck className="w-3 h-3" />
                  Shield Restores Per Sector
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SECTOR_ORDER.map((id) => {
                const sec = campaign.sectors[id];
                const locked = !campaign.unlockAllSectors && id > highestUnlockedSector;
                const active = selectedSector === id;
                const secTasks = bank[id].slice(0, sec.puzzleCount);
                const secDone = secTasks.filter(
                  (t) => mastery[t.id] === 'mastered' || mastery[t.id] === 'assisted',
                ).length;
                const secPct = secTasks.length > 0 ? Math.round((secDone / secTasks.length) * 100) : 0;

                return (
                  <button
                    key={id}
                    type="button"
                    disabled={locked}
                    data-sector-card={id}
                    onClick={() => onSelectSector(id)}
                    className={`relative overflow-hidden text-left px-3.5 py-3 rounded-xl border transition-all ${
                      locked
                        ? 'bg-[#07182A]/65 border-white/6 text-[#F2EEE6]/35 cursor-not-allowed'
                        : active
                          ? 'bg-[#132B4B]/95 border-[#B09555] text-[#F2EEE6] shadow-[0_10px_28px_rgba(2,9,15,0.5)] cursor-pointer'
                          : 'bg-[#0D2440]/80 border-white/10 hover:border-[#B09555]/65 hover:bg-[#132B4B]/75 text-[#F2EEE6]/85 cursor-pointer'
                    }`}
                  >
                    {/* Top-edge sector colour hairline */}
                    <div
                      className="absolute inset-x-0 top-0 h-[2px]"
                      style={{
                        backgroundColor: locked ? 'rgba(255,255,255,0.06)' : sec.accentHex,
                        opacity: active ? 1 : 0.6,
                      }}
                    />

                    <div className="flex items-center justify-between text-[10px] font-mono-tech mb-1">
                      <span
                        className="font-bold tracking-wider"
                        style={{ color: locked ? '#526171' : sec.accentHex }}
                      >
                        {sec.code}
                      </span>
                      {locked ? (
                        <span className="inline-flex items-center gap-1 text-[#F2EEE6]/35">
                          <Lock className="w-3 h-3" /> Locked
                        </span>
                      ) : (
                        <span className="text-[#F2EEE6]/55">
                          {secDone > 0 ? `${secDone}/${sec.puzzleCount} done` : `${sec.puzzleCount} tasks`}
                        </span>
                      )}
                    </div>

                    <div className="text-[13px] font-semibold truncate text-[#F2EEE6]">{sec.name}</div>
                    <div className="text-[10px] font-mono-tech text-[#F2EEE6]/55 truncate mt-0.5">
                      {sec.focus}
                    </div>

                    {!locked && secDone > 0 && (
                      <div className="mt-2 w-full h-1 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${secPct}%`, backgroundColor: sec.accentHex }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {/* Refined Borderless Telemetry Control Footer (desktop only) */}
      <footer className="hidden sm:flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-tech text-[#F2EEE6]/55 tracking-wide pps-reveal">
        <span>
          <kbd className="text-[#D1B675]">1–6</kbd> / Click 3D Nodes Fire
        </span>
        <span>
          <kbd className="text-[#D1B675]">WASD</kbd> / Drag Orbit
        </span>
        <span>
          <kbd className="text-[#D1B675]">H</kbd> Memo
        </span>
        <span>
          <kbd className="text-[#D1B675]">B</kbd> Blueprint
        </span>
        <span>
          <kbd className="text-[#D1B675]">Q</kbd> Exam Ledger
        </span>
        <span>
          <kbd className="text-[#D1B675]">P</kbd> Pause
        </span>
      </footer>
    </div>
  );
};
