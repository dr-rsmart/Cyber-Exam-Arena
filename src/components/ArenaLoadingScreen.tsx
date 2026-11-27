import React from 'react';
import { GameLogo } from './GameLogo';

interface ArenaLoadingScreenProps {
  progress: number;
  statusText: string;
  exiting: boolean;
}

export const ArenaLoadingScreen: React.FC<ArenaLoadingScreenProps> = ({
  progress,
  statusText,
  exiting,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      data-testid="arena-loading-screen"
      role="status"
      aria-live="polite"
      aria-busy={!exiting}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center transition-opacity duration-300 ease-out ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(13, 36, 64, 0.72) 0%, #030C15 68%)',
      }}
    >
      <div className="flex flex-col items-center w-full max-w-[320px]">
        <div className="relative w-24 h-24 flex items-center justify-center">
          <GameLogo
            className="w-24 h-24 pps-splash-emblem overflow-visible"
            ariaLabel="Cyber-Exam Arena emblem"
          />
        </div>

        <div className="mt-5 font-mono-tech text-[10px] uppercase tracking-[0.26em] text-[#3DC5BD]">
          The Quadratic City · Mathematics
        </div>

        <h1 className="mt-1.5 font-editorial text-[28px] font-semibold leading-[1.1] text-[#F2EEE6]">
          Cyber-Exam <span className="text-[#D1B675]">Arena</span>
        </h1>

        <div className="mt-6 w-full max-w-[280px]">
          <div
            role="progressbar"
            aria-label="3D Arena loading progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clamped}
            className="relative h-1.5 w-full rounded-full bg-white/[0.08] border border-[#B09555]/30 overflow-hidden"
          >
            <div
              className="relative h-full rounded-full transition-[width] duration-300 ease-out overflow-hidden"
              style={{
                width: `${clamped}%`,
                background: 'linear-gradient(90deg, #3DC5BD 0%, #D1B675 100%)',
              }}
            >
              {!exiting && (
                <div
                  className="pps-progress-sheen absolute inset-y-0 w-1/2"
                  style={{
                    background:
                      'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.45) 50%, transparent 100%)',
                  }}
                />
              )}
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 font-mono-tech text-[11px] text-[#F2EEE6]/70">
            <span className="truncate">{statusText}</span>
            <span className="text-[#D1B675] tabular-nums shrink-0">{clamped}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
