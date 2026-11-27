import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { ProfileSetupScreen, type AuthView } from './components/ProfileSetupScreen';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { WelcomeScreen } from './components/WelcomeScreen';
import type { ArenaRenderer } from './game/arena/arenaTypes';
import { MobileArenaCanvas } from './game/MobileArenaCanvas';

function shouldUseMobileArena(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return window.innerWidth < 1024 || coarsePointer;
}

const LeaderboardModal = lazy(() =>
  import('./components/LeaderboardModal').then((m) => ({ default: m.LeaderboardModal })),
);
import {
  getCurrentAuthSession,
  logoutSession,
  submitRunToApi,
} from './game/apiClient';
import { recordRunToLeaderboard, type RecordedRunRankings } from './game/leaderboard';
import { isLeaderboardEligibleCampaign } from './game/mathEngine';
import {
  clearActiveProfileId,
  getActivePlayerProfile,
  upsertPlayerProfile,
} from './game/profile';
import { broadcastCrossTab, connectRealtimeSync } from './game/realtimeSync';
import { reportTelemetry } from './game/telemetry';
import type {
  CampaignId,
  EntryStage,
  LeaderboardBoard,
  PlayerProfile,
  RunStatsSnapshot,
} from './game/types';
import { useGameKeyboard } from './hooks/useGameKeyboard';
import { useGameSession } from './hooks/useGameSession';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const arenaRef = useRef<ArenaRenderer | null>(null);

  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [deckHoveredSlot, setDeckHoveredSlot] = useState<number | null>(null);
  const [diagramZoomed, setDiagramZoomed] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [webglError, setWebglError] = useState(false);

  // Persistent session flow: remain logged in on Main Menu until explicit Sign Out
  const [activeProfile, setActiveProfile] = useState<PlayerProfile | null>(() =>
    getActivePlayerProfile(),
  );
  const [authInitialView, setAuthInitialView] = useState<AuthView>(() =>
    getActivePlayerProfile()?.mustChangePassword ? 'change-password' : 'signup',
  );
  const [entryStage, setEntryStage] = useState<EntryStage>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'menu';
    const existing = getActivePlayerProfile();
    if (!existing) return 'welcome';
    return existing.mustChangePassword ? 'profile' : 'menu';
  });
  const [profileMode, setProfileMode] = useState<'onboarding' | 'manage'>('onboarding');

  // Dual Leaderboard state (Exam Mark x Fastest Fingers)
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardBoard, setLeaderboardBoard] = useState<LeaderboardBoard>('exam_mark');
  const [leaderboardCampaign, setLeaderboardCampaign] = useState<CampaignId | 'all'>('all');
  const [leaderboardRevision, setLeaderboardRevision] = useState(0);
  const [lastRunRankings, setLastRunRankings] = useState<RecordedRunRankings | null>(null);
  const recordedSnapshotRef = useRef<RunStatsSnapshot | null>(null);

  const {
    gameState,
    stateRef,
    vaultSolved,
    selectedSector,
    setSelectedSector,
    muted,
    mastery,
    playUiClick,
    handleSelectCampaign,
    handleToggleTimer,
    handleFireSlot,
    handleStart,
    handleNextSector,
    handleRestart,
    handleReturnTitle,
    handleToggleHint,
    handleNextHintStep,
    handleJumpToPuzzle,
    handleToggleMute,
    handleTogglePause,
    handleResume,
  } = useGameSession(arenaRef, activeProfile?.id ?? null);

  const fireRef = useRef(handleFireSlot);
  fireRef.current = handleFireSlot;

  // Record completed/overloaded runs automatically to both Exam Mark & Fastest Fingers leaderboards
  // (Classic Arena test run is practice-only and intentionally excluded from leaderboard rankings)
  useEffect(() => {
    const snap = gameState.endSnapshot;
    if (!snap) {
      recordedSnapshotRef.current = null;
      setLastRunRankings(null);
      return;
    }
    if (recordedSnapshotRef.current === snap) return;
    recordedSnapshotRef.current = snap;

    if (!isLeaderboardEligibleCampaign(snap.campaignId)) {
      setLastRunRankings(null);
      return;
    }

    const effectiveProfile: PlayerProfile = activeProfile ?? {
      id: 'guest-scholar',
      displayName: 'Guest Scholar',
      handle: '@guest',
      school: 'Sovereign Academy',
      grade: 'Grade 12 · NSC',
      avatarId: 'gold-crest',
      createdAt: new Date().toISOString(),
    };

    const rankings = recordRunToLeaderboard(effectiveProfile, snap);
    setLastRunRankings(rankings);
    setLeaderboardRevision((r) => r + 1);

    // Submit to backend PostgreSQL leaderboard when signed into an authenticated scholar account
    if (!activeProfile) return;
    let cancelled = false;
    void submitRunToApi(activeProfile, snap).then((remoteRankings) => {
      if (cancelled || !remoteRankings) return;
      setLastRunRankings(remoteRankings);
      setLeaderboardRevision((r) => r + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [gameState.endSnapshot, activeProfile]);

  // Restore persistent HttpOnly server session on boot so logged-in users remain logged in
  useEffect(() => {
    let cancelled = false;
    void getCurrentAuthSession().then((res) => {
      if (cancelled || !res.ok || !res.data) return;
      if (res.data.authenticated && res.data.profile) {
        const hydrated: PlayerProfile = {
          ...res.data.profile,
          ...(res.data.mustChangePassword ? { mustChangePassword: true } : {}),
        };
        upsertPlayerProfile(hydrated);
        setActiveProfile(hydrated);
        if (res.data.mustChangePassword) {
          setAuthInitialView('change-password');
          setProfileMode('onboarding');
          setEntryStage('profile');
        } else {
          setEntryStage('menu');
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Live SSE + cross-tab BroadcastChannel sync (live leaderboards, role changes, multi-tab sign-out)
  useEffect(() => {
    return connectRealtimeSync({
      onLeaderboardUpdated: () => {
        setLeaderboardRevision((r) => r + 1);
      },
      onRoleChanged: ({ profileId, role }) => {
        setActiveProfile((prev) => {
          if (!prev || prev.id !== profileId) return prev;
          const updated = { ...prev, role };
          upsertPlayerProfile(updated);
          return updated;
        });
      },
      onCrossTabSignOut: () => {
        setActiveProfile(null);
        setAuthInitialView('signin');
        setProfileMode('onboarding');
        setEntryStage('profile');
      },
    });
  }, []);

  // Reset transient overlays whenever puzzle or phase changes
  useEffect(() => {
    setDiagramZoomed(false);
    setDeckHoveredSlot(null);
    arenaRef.current?.setExternalHoveredSlot(null);
  }, [gameState.puzzle.id, gameState.phase]);

  // Mount lightweight 2D MobileArenaCanvas on phones/touch devices (0 KB Three.js, 0 WebGL freeze),
  // and lazy-load the full 3D Three.js ArenaScene after first paint on desktop (>= 1024px fine pointer).
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const syncCurrent = (arena: ArenaRenderer) => {
      arena.syncState({
        campaignId: stateRef.current.campaignId,
        phase: stateRef.current.phase,
        sectorId: stateRef.current.sectorId,
        options: stateRef.current.puzzle.options,
        nodeStatuses: stateRef.current.nodeStatuses,
        bossHp: stateRef.current.bossHp,
      });
    };

    if (shouldUseMobileArena()) {
      const mobileArena = new MobileArenaCanvas(container);
      arenaRef.current = mobileArena;
      syncCurrent(mobileArena);
      return () => {
        mobileArena.dispose();
        arenaRef.current = null;
      };
    }

    let cancelled = false;
    let mountedArena: ArenaRenderer | null = null;
    const rafId = window.requestAnimationFrame(() => {
      void import('./game/ArenaScene')
        .then(({ ArenaScene }) => {
          if (cancelled || !canvasMountRef.current) return;
          const arena = new ArenaScene(canvasMountRef.current, {
            onNodeClick: (slotIdx) => fireRef.current(slotIdx),
            onNodeHoverChange: (slotIdx) => setHoveredSlot(slotIdx),
            onWebGLContextLost: () => {
              reportTelemetry('webgl', 'error', 'WebGL context lost in ArenaScene');
              setWebglError(true);
            },
            onWebGLContextRestored: () => {
              reportTelemetry('webgl', 'info', 'WebGL context restored in ArenaScene');
              setWebglError(false);
            },
          });
          mountedArena = arena;
          arenaRef.current = arena;
          syncCurrent(arena);
        })
        .catch((err) => {
          if (cancelled) return;
          reportTelemetry('webgl', 'error', 'Failed to initialize Three.js ArenaScene', {
            error: err instanceof Error ? err.message : String(err),
          });
          setWebglError(true);
        });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      mountedArena?.dispose();
      arenaRef.current = null;
    };
  }, [stateRef]);

  // Push discrete game state changes into Three.js ArenaScene
  useEffect(() => {
    arenaRef.current?.syncState({
      campaignId: gameState.campaignId,
      phase: gameState.phase,
      sectorId: gameState.sectorId,
      options: gameState.puzzle.options,
      nodeStatuses: gameState.nodeStatuses,
      bossHp: gameState.bossHp,
    });
  }, [
    gameState.campaignId,
    gameState.phase,
    gameState.sectorId,
    gameState.puzzle,
    gameState.nodeStatuses,
    gameState.bossHp,
  ]);

  const handleWelcomeStart = useCallback(() => {
    playUiClick();
    setProfileMode('onboarding');
    setAuthInitialView('signup');
    setEntryStage('profile');
  }, [playUiClick]);

  const handleWelcomeSignIn = useCallback(() => {
    playUiClick();
    setProfileMode('onboarding');
    setAuthInitialView('signin');
    setEntryStage('profile');
  }, [playUiClick]);

  const handleAuthenticated = useCallback(
    (profile: PlayerProfile) => {
      playUiClick();
      const cleanProfile: PlayerProfile = { ...profile, mustChangePassword: false };
      upsertPlayerProfile(cleanProfile);
      setActiveProfile(cleanProfile);
      setEntryStage('menu');
    },
    [playUiClick],
  );

  const handleSignOut = useCallback(() => {
    playUiClick();
    clearActiveProfileId();
    setActiveProfile(null);
    setProfileMode('onboarding');
    setAuthInitialView('signin');
    setEntryStage('profile');
    broadcastCrossTab({ type: 'signed_out' });
    void logoutSession();
  }, [playUiClick]);

  const handleManageProfile = useCallback(() => {
    playUiClick();
    setProfileMode('manage');
    setAuthInitialView('signin');
    setEntryStage('profile');
  }, [playUiClick]);

  const handleProfileBack = useCallback(() => {
    playUiClick();
    setEntryStage(profileMode === 'manage' && activeProfile ? 'menu' : 'welcome');
  }, [playUiClick, profileMode, activeProfile]);

  const handleOpenLeaderboard = useCallback(
    (board: LeaderboardBoard = 'exam_mark', campaign: CampaignId | 'all' = 'all') => {
      playUiClick();
      setLeaderboardBoard(board);
      const safeCampaign: CampaignId | 'all' =
        campaign !== 'all' && !isLeaderboardEligibleCampaign(campaign) ? 'all' : campaign;
      setLeaderboardCampaign(safeCampaign);
      setLeaderboardOpen(true);
    },
    [playUiClick],
  );

  const onSelectCampaign = useCallback(
    (nextCampaignId: CampaignId) => {
      setLedgerOpen(false);
      handleSelectCampaign(nextCampaignId);
    },
    [handleSelectCampaign],
  );

  const handleToggleDiagramZoom = useCallback(() => {
    if (!stateRef.current.puzzle.diagramId) return;
    playUiClick();
    setDiagramZoomed((v) => !v);
  }, [playUiClick, stateRef]);

  const handleToggleLedger = useCallback(() => {
    playUiClick();
    setLedgerOpen((v) => !v);
  }, [playUiClick]);

  const handleDeckHoverSlot = useCallback((slotIndex: number | null) => {
    setDeckHoveredSlot(slotIndex);
    arenaRef.current?.setExternalHoveredSlot(slotIndex);
  }, []);

  useGameKeyboard({
    phase: gameState.phase,
    entryStage,
    hasDiagram: Boolean(gameState.puzzle.diagramId),
    ledgerOpen,
    diagramZoomed,
    leaderboardOpen,
    onWelcomeStart: handleWelcomeStart,
    onCloseLeaderboard: () => setLeaderboardOpen(false),
    onStart: () => handleStart(selectedSector),
    onNextSector: handleNextSector,
    onCloseLedger: () => setLedgerOpen(false),
    onCloseDiagram: () => setDiagramZoomed(false),
    onTogglePause: handleTogglePause,
    onToggleMute: handleToggleMute,
    onToggleLedger: handleToggleLedger,
    onToggleDiagramZoom: handleToggleDiagramZoom,
    onToggleHint: handleToggleHint,
    onRestart: handleRestart,
    onFireSlot: handleFireSlot,
  });

  const effectiveHoveredSlot = deckHoveredSlot ?? hoveredSlot;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#030C15] select-none">
      {/* Isolated Three.js WebGL Mount Container */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 w-full h-full"
        aria-label="Cyber-Exam Arena — The Quadratic City 3D Mathematics Arena"
      />

      {/* Graceful fallback if WebGL context cannot initialize */}
      {webglError && (
        <div className="fixed inset-0 z-0 flex items-center justify-center bg-[#030C15] text-[#F2EEE6]/80 p-8 text-center">
          <div>
            <p className="font-editorial text-xl text-[#D1B675] mb-2">3D Arena Renderer Unavailable</p>
            <p className="text-sm text-[#F2EEE6]/65">
              You can still solve equations using the Quick-Fire Deck (keys 1–6).
            </p>
          </div>
        </div>
      )}

      {/* Stage 1: Welcome Landing Page */}
      {gameState.phase === 'title' && entryStage === 'welcome' && (
        <WelcomeScreen
          existingProfile={activeProfile}
          onStart={handleWelcomeStart}
          onSignIn={handleWelcomeSignIn}
          onOpenLeaderboard={() => handleOpenLeaderboard('exam_mark', 'all')}
        />
      )}

      {/* Stage 2: Sign In / Sign Up / Forgot Password */}
      {gameState.phase === 'title' && entryStage === 'profile' && (
        <ProfileSetupScreen
          activeProfile={activeProfile}
          mode={profileMode}
          initialView={authInitialView}
          onAuthenticated={handleAuthenticated}
          onBack={handleProfileBack}
        />
      )}

      {/* Stage 3: Main Menu (Title Screen Overlay) */}
      {gameState.phase === 'title' && entryStage === 'menu' && (
        <TitleScreen
          selectedCampaign={gameState.campaignId}
          selectedSector={selectedSector}
          highestUnlockedSector={gameState.highestUnlockedSector}
          bestScore={gameState.bestScore}
          timerEnabled={gameState.timerEnabled}
          mastery={mastery}
          activeProfile={activeProfile}
          onSelectCampaign={onSelectCampaign}
          onSelectSector={setSelectedSector}
          onToggleTimer={handleToggleTimer}
          onStart={handleStart}
          onOpenLeaderboard={() => handleOpenLeaderboard('exam_mark', gameState.campaignId)}
          onManageProfile={handleManageProfile}
          onSignOut={handleSignOut}
        />
      )}

      {/* Active Gameplay HUD */}
      {gameState.phase !== 'title' && (
        <GameHud
          state={gameState}
          vaultSolved={vaultSolved}
          hoveredSlot={effectiveHoveredSlot}
          muted={muted}
          diagramZoomed={diagramZoomed}
          ledgerOpen={ledgerOpen}
          mastery={mastery}
          onFireSlot={handleFireSlot}
          onDeckHoverSlot={handleDeckHoverSlot}
          onToggleHint={handleToggleHint}
          onNextHintStep={handleNextHintStep}
          onToggleDiagramZoom={handleToggleDiagramZoom}
          onToggleLedger={handleToggleLedger}
          onJumpToPuzzle={handleJumpToPuzzle}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRestart={handleRestart}
        />
      )}

      {/* Pause / Sector Clear / Victory / Game Over Modals */}
      <StatusModal
        state={gameState}
        mastery={mastery}
        lastRunRankings={lastRunRankings}
        onResume={handleResume}
        onNextSector={handleNextSector}
        onRestart={handleRestart}
        onReturnTitle={() => {
          setEntryStage('menu');
          handleReturnTitle();
        }}
        onOpenLeaderboard={(board) =>
          handleOpenLeaderboard(board ?? 'exam_mark', gameState.campaignId)
        }
      />

      {/* Dual Leaderboard Modal (Exam Mark x Fastest Fingers) */}
      {leaderboardOpen && (
        <Suspense fallback={null}>
          <LeaderboardModal
            open={leaderboardOpen}
            initialBoard={leaderboardBoard}
            initialCampaign={leaderboardCampaign}
            activeProfile={activeProfile}
            revision={leaderboardRevision}
            onClose={() => setLeaderboardOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
