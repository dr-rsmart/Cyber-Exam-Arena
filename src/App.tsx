import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArenaLoadingScreen } from './components/ArenaLoadingScreen';
import { GameHud } from './components/GameHud';
import { ProfileSetupScreen, type AuthView } from './components/ProfileSetupScreen';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { WelcomeScreen } from './components/WelcomeScreen';
import { ArenaScene } from './game/ArenaScene';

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
  const arenaRef = useRef<ArenaScene | null>(null);

  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [deckHoveredSlot, setDeckHoveredSlot] = useState<number | null>(null);
  const [diagramZoomed, setDiagramZoomed] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [arenaReady, setArenaReady] = useState(false);
  const [splashMounted, setSplashMounted] = useState(true);
  const [loadProgress, setLoadProgress] = useState(30);
  const [loadStatus, setLoadStatus] = useState('Initializing 3D renderer…');
  const readySettledRef = useRef(false);

  const markArenaReady = useCallback(() => {
    if (readySettledRef.current) return;
    readySettledRef.current = true;
    setLoadProgress(100);
    setLoadStatus('Arena ready');
    setArenaReady(true);
  }, []);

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
  } = useGameSession(arenaRef, activeProfile?.id ?? null, arenaReady);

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

  // Unmount splash overlay cleanly once fade-out completes
  useEffect(() => {
    if (!arenaReady) return;
    const timer = window.setTimeout(() => {
      setSplashMounted(false);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [arenaReady]);

  // Visibility-aware safety fallback so no browser can get stuck on the loading screen
  useEffect(() => {
    if (arenaReady) return;
    let timer: number | null = null;

    const scheduleFallback = () => {
      if (timer !== null) window.clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      timer = window.setTimeout(() => {
        reportTelemetry('webgl', 'warn', '3D render readiness timed out; revealing UI');
        markArenaReady();
      }, 12000);
    };

    scheduleFallback();
    document.addEventListener('visibilitychange', scheduleFallback);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', scheduleFallback);
    };
  }, [arenaReady, markArenaReady]);

  // Mount Three.js ArenaScene after first React splash paint so the icon & loader appear immediately
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let arena: ArenaScene | null = null;

    raf1 = window.requestAnimationFrame(() => {
      if (cancelled) return;
      setLoadProgress(55);
      setLoadStatus('Building The Quadratic City…');

      raf2 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        try {
          arena = new ArenaScene(container, {
            onNodeClick: (slotIdx) => fireRef.current(slotIdx),
            onNodeHoverChange: (slotIdx) => setHoveredSlot(slotIdx),
            onRenderReady: () => {
              if (!cancelled) {
                markArenaReady();
              }
            },
            onWebGLContextLost: () => {
              reportTelemetry('webgl', 'error', 'WebGL context lost in ArenaScene');
              setWebglError(true);
            },
            onWebGLContextRestored: () => {
              reportTelemetry('webgl', 'info', 'WebGL context restored in ArenaScene');
              setWebglError(false);
            },
          });
          arenaRef.current = arena;
          arena.syncState({
            campaignId: stateRef.current.campaignId,
            phase: stateRef.current.phase,
            sectorId: stateRef.current.sectorId,
            options: stateRef.current.puzzle.options,
            nodeStatuses: stateRef.current.nodeStatuses,
            bossHp: stateRef.current.bossHp,
          });
          if (!readySettledRef.current) {
            setLoadProgress(88);
            setLoadStatus('Rendering first 3D frame…');
          }
        } catch (err) {
          reportTelemetry('webgl', 'error', 'Failed to initialize Three.js ArenaScene', {
            error: err instanceof Error ? err.message : String(err),
          });
          setWebglError(true);
          markArenaReady();
        }
      });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      arena?.dispose();
      arenaRef.current = null;
    };
  }, [stateRef, markArenaReady]);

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
    disabled: !arenaReady,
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
      {arenaReady && gameState.phase === 'title' && entryStage === 'welcome' && (
        <WelcomeScreen
          existingProfile={activeProfile}
          onStart={handleWelcomeStart}
          onSignIn={handleWelcomeSignIn}
          onOpenLeaderboard={() => handleOpenLeaderboard('exam_mark', 'all')}
        />
      )}

      {/* Stage 2: Sign In / Sign Up / Forgot Password */}
      {arenaReady && gameState.phase === 'title' && entryStage === 'profile' && (
        <ProfileSetupScreen
          activeProfile={activeProfile}
          mode={profileMode}
          initialView={authInitialView}
          onAuthenticated={handleAuthenticated}
          onBack={handleProfileBack}
        />
      )}

      {/* Stage 3: Main Menu (Title Screen Overlay) */}
      {arenaReady && gameState.phase === 'title' && entryStage === 'menu' && (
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
      {arenaReady && gameState.phase !== 'title' && (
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
      {arenaReady && (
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
      )}

      {/* Dual Leaderboard Modal (Exam Mark x Fastest Fingers) */}
      {arenaReady && leaderboardOpen && (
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

      {/* Full-screen Game Icon Loading Splash until 3D Arena renders live frames */}
      {splashMounted && (
        <ArenaLoadingScreen
          progress={loadProgress}
          statusText={loadStatus}
          exiting={arenaReady}
        />
      )}
    </div>
  );
}
