import React from 'react';
import { ArrowRight, Clock, Lightbulb, LogIn, Trophy, Zap } from 'lucide-react';
import type { PlayerProfile } from '../game/types';
import { GameLogo } from './GameLogo';

interface WelcomeScreenProps {
  existingProfile: PlayerProfile | null;
  onStart: () => void;
  onSignIn: () => void;
  onOpenLeaderboard: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  existingProfile,
  onStart,
  onSignIn,
  onOpenLeaderboard,
}) => {
  return (
    <div
      data-testid="welcome-screen"
      className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8 lg:px-12 lg:py-10 pb-[max(1rem,env(safe-area-inset-bottom))] pointer-events-auto overflow-y-auto pps-scroll"
      style={{
        background:
          'linear-gradient(100deg, rgba(3, 12, 21, 0.96) 0%, rgba(5, 18, 32, 0.9) 42%, rgba(7, 24, 42, 0.62) 72%, rgba(7, 24, 42, 0.32) 100%)',
      }}
    >
      {/* Top Masthead */}
      <header className="flex items-center justify-between gap-2 sm:gap-4 pps-reveal">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <span className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] font-mono-tech uppercase tracking-[0.2em] sm:tracking-[0.26em] text-[#D1B675] truncate">
            <GameLogo className="w-5 h-5 shrink-0" ariaLabel="Cyber-Exam Arena icon" />
            Cyber-Exam Arena
          </span>
          <span className="hidden sm:inline-block h-3.5 w-px bg-white/15" />
          <span className="hidden sm:inline-block rounded-full border border-[#B09555]/40 bg-[#091E35]/85 px-2.5 py-0.5 text-[10px] font-mono-tech font-semibold tracking-wider text-[#F2EEE6]/85">
            MATHEMATICS · THE QUADRATIC CITY
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenLeaderboard}
          data-testid="welcome-leaderboard-btn"
          className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-[#B09555]/45 bg-[#091E35]/90 hover:bg-[#132B4B] hover:border-[#D1B675] px-3 sm:px-3.5 py-1.5 text-[11px] font-mono-tech font-semibold text-[#D1B675] transition cursor-pointer shrink-0"
        >
          <Trophy className="w-3.5 h-3.5" />
          <span>Leaderboards</span>
        </button>
      </header>

      {/* Center-Left Hero */}
      <main className="my-auto max-w-[600px] py-5 sm:py-6">
        <div className="pps-stagger border-l-2 border-[#B09555]/80 pl-4 sm:pl-7">
          {/* Flow Stepper */}
          <div className="inline-flex flex-wrap items-center gap-1.5 sm:gap-2 rounded-full border border-white/12 bg-[#07182A]/85 px-2.5 sm:px-3 py-1 text-[9.5px] sm:text-[10px] font-mono-tech uppercase tracking-[0.14em] sm:tracking-[0.18em] text-[#F2EEE6]/70 mb-4 sm:mb-5">
            <span className="text-[#D1B675] font-bold">01 Welcome</span>
            <span className="text-white/25">→</span>
            <span>02 Account</span>
            <span className="text-white/25">→</span>
            <span>03 Main Menu</span>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-5">
            <GameLogo
              className="w-12 h-12 sm:w-20 sm:h-20 shrink-0 overflow-visible"
              ariaLabel="Cyber-Exam Arena emblem"
            />
            <div className="min-w-0">
              <div className="font-mono-tech text-[9.5px] sm:text-[10px] uppercase tracking-[0.22em] sm:tracking-[0.3em] text-[#3DC5BD] mb-0.5 sm:mb-1">
                Mathematics Realm · The Quadratic City
              </div>
              <h1 className="font-editorial text-3xl sm:text-5xl font-semibold leading-[1.04] text-[#F2EEE6]">
                Cyber-Exam <span className="text-[#D1B675]">Arena</span>
              </h1>
            </div>
          </div>

          <p className="text-[#F2EEE6]/80 text-xs sm:text-base leading-relaxed max-w-xl mb-5 sm:mb-6">
            Enter <span className="text-[#F2EEE6] font-semibold">The Quadratic City</span>, the
            Mathematics arena inside Cyber-Exam Arena. Warm up on the unranked Classic Arena test
            run, then conquer official NSC Grade 12 Paper 1 and Paper 2 exams to climb both live
            leaderboards.
          </p>

          {/* Competitive Rules Trio */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5 mb-5 sm:mb-7">
            <div className="rounded-xl border border-white/10 bg-[#091E35]/82 p-3 sm:p-3.5">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech uppercase tracking-wider text-[#3DC5BD] font-bold mb-1">
                <Clock className="w-3.5 h-3.5" />
                1 Min / Mark
              </div>
              <p className="text-[11px] text-[#F2EEE6]/70 leading-snug">
                Every question runs its own live countdown scaled strictly to its mark allocation.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#091E35]/82 p-3 sm:p-3.5">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech uppercase tracking-wider text-[#D1B675] font-bold mb-1">
                <Zap className="w-3.5 h-3.5" />
                Fastest Fingers
              </div>
              <p className="text-[11px] text-[#F2EEE6]/70 leading-snug">
                100 pts per mark scaled by % time left. Faster locks mean higher leaderboard points.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#091E35]/82 p-3 sm:p-3.5">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech uppercase tracking-wider text-[#D95338] font-bold mb-1">
                <Lightbulb className="w-3.5 h-3.5" />
                Help Costs 10%
              </div>
              <p className="text-[11px] text-[#F2EEE6]/70 leading-snug">
                Need a hint? Every Help open and revealed step deducts 10% of that question&apos;s
                time.
              </p>
            </div>
          </div>

          {/* Primary Start / Sign In CTAs */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              data-welcome-start="true"
              onClick={onStart}
              className="pps-gold-cta inline-flex items-center justify-center gap-2.5 font-sans font-bold text-sm sm:text-base tracking-wide px-6 sm:px-8 py-3 sm:py-3.5 rounded-xl active:scale-[0.99] transition-all cursor-pointer"
            >
              <span>Sign Up &amp; Start</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-testid="welcome-signin-btn"
              onClick={onSignIn}
              className="inline-flex items-center justify-center gap-2 font-mono-tech text-xs font-semibold px-5 py-3 sm:py-3.5 rounded-xl border border-[#3DC5BD]/55 bg-[#091E35]/90 hover:bg-[#132B4B] hover:border-[#3DC5BD] text-[#3DC5BD] transition cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In with Email</span>
            </button>

            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="inline-flex items-center justify-center gap-2 font-mono-tech text-xs font-semibold px-4 py-3 sm:py-3.5 rounded-xl border border-white/15 bg-[#091E35]/85 hover:bg-[#132B4B] hover:border-[#B09555]/70 text-[#F2EEE6]/85 transition cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-[#D1B675]" />
              <span>Exam Mark × Fastest Fingers</span>
            </button>
          </div>

          {existingProfile && (
            <p className="mt-3 text-[11px] font-mono-tech text-[#3DC5BD]/90">
              Saved profile ready: <span className="text-[#F2EEE6] font-semibold">{existingProfile.displayName}</span>{' '}
              ({existingProfile.handle}) — continue or create a new profile on the next step.
            </p>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tech text-[#F2EEE6]/50 pps-reveal">
        <span>Press Enter or click Sign Up to create your scholar profile</span>
        <span>Classic Arena (Test Run) · NSC Nov 2025 P1 · NSC Nov 2025 P2</span>
      </footer>
    </div>
  );
};
