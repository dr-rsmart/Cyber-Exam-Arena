import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShotOrigin } from '../game/arena/arenaTypes';
import type { ArenaScene } from '../game/ArenaScene';
import { CyberAudioEngine } from '../game/audioEngine';
import {
  fetchProfileProgressFromApi,
  flushOfflineSyncOutbox,
  syncMasteryToApi,
  syncProgressToApi,
} from '../game/apiClient';
import { getLastSectorId, resolveCampaignId } from '../game/campaignRegistry';
import {
  createInitialGameState,
  fireAtSlot,
  jumpToPuzzle,
  proceedToNextSector,
  returnToTitle,
  revealNextHintStep,
  setPaused,
  startGameRun,
  tickTimer,
  toggleHintProtocol,
} from '../game/gameState';
import { getCampaignConfig } from '../game/mathEngine';
import {
  readStoredBestScore,
  readStoredMastery,
  readStoredUnlockedSector,
  writeStoredBestScore,
  writeStoredMastery,
  writeStoredUnlockedSector,
} from '../game/storage';
import type {
  CampaignId,
  GameEvent,
  GamePhase,
  GameState,
  MasteryRecord,
  QuestionMastery,
  SectorId,
} from '../game/types';

function mapBodyDatasetState(phase: GamePhase): string {
  if (phase === 'title') return 'title';
  if (phase === 'paused') return 'paused';
  if (phase === 'gameover' || phase === 'victory') return 'gameover';
  return 'playing';
}

function blurActiveElement(): void {
  const active = document.activeElement as HTMLElement | null;
  active?.blur();
}

function mergeMasteryMonotonic(
  local: MasteryRecord,
  remote: MasteryRecord,
): MasteryRecord {
  const rank: Record<QuestionMastery, number> = { missed: 1, assisted: 2, mastered: 3 };
  const merged: MasteryRecord = { ...local };
  for (const [puzzleId, status] of Object.entries(remote)) {
    const prev = merged[puzzleId];
    if (!prev || rank[status] > rank[prev]) {
      merged[puzzleId] = status;
    }
  }
  return merged;
}

export function useGameSession(
  arenaRef: React.RefObject<ArenaScene | null>,
  activeProfileId: string | null = null,
  timerReady = true,
) {
  const [gameState, setGameState] = useState<GameState>(() => {
    const params = new URLSearchParams(window.location.search);
    const campaignId = resolveCampaignId(params.get('pack') ?? params.get('campaign'));
    const autostart = params.get('autostart') === '1';
    const timerEnabled = params.get('untimed') !== '1';
    const sectorParam = Number.parseInt(params.get('sector') ?? '', 10);
    const storedUnlocked = readStoredUnlockedSector(undefined, activeProfileId);
    const startSector: SectorId =
      sectorParam === 1 || sectorParam === 2 || sectorParam === 3 || sectorParam === 4
        ? sectorParam
        : 1;
    const unlocked: SectorId = startSector > storedUnlocked ? startSector : storedUnlocked;

    return createInitialGameState({
      campaignId,
      startSector,
      bestScore: readStoredBestScore(campaignId, undefined, activeProfileId),
      highestUnlockedSector: unlocked,
      timerEnabled,
      autostart,
    });
  });

  const [selectedSector, setSelectedSector] = useState<SectorId>(gameState.sectorId);
  const [muted, setMuted] = useState(false);
  const [mastery, setMastery] = useState<MasteryRecord>(() =>
    readStoredMastery(gameState.campaignId, undefined, activeProfileId),
  );

  const audioRef = useRef<CyberAudioEngine | null>(null);
  const stateRef = useRef<GameState>(gameState);
  stateRef.current = gameState;
  const profileIdRef = useRef<string | null>(activeProfileId);
  const solveTimerRef = useRef<number | null>(null);
  const [vaultSolved, setVaultSolved] = useState(false);

  const clearPendingSolveTransition = useCallback(() => {
    if (solveTimerRef.current !== null) {
      window.clearTimeout(solveTimerRef.current);
      solveTimerRef.current = null;
    }
    setVaultSolved(false);
    arenaRef.current?.setVaultSolved(false);
  }, [arenaRef]);

  const getAudio = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new CyberAudioEngine();
    }
    return audioRef.current;
  }, []);

  // Clean up Web Audio context & pending celebration timer on unmount
  useEffect(() => {
    return () => {
      if (solveTimerRef.current !== null) {
        window.clearTimeout(solveTimerRef.current);
      }
      audioRef.current?.dispose();
    };
  }, []);

  // Mirror key state onto document.body for accessibility & verification
  useEffect(() => {
    document.body.dataset.state = mapBodyDatasetState(gameState.phase);
    document.body.dataset.phase = gameState.phase;
    document.body.dataset.campaign = gameState.campaignId;
    document.body.dataset.sector = String(gameState.sectorId);
    document.body.dataset.score = String(gameState.score);
    document.body.dataset.integrity = String(gameState.integrity);
  }, [
    gameState.phase,
    gameState.campaignId,
    gameState.sectorId,
    gameState.score,
    gameState.integrity,
  ]);

  // Reload profile-scoped progression when switching player accounts
  useEffect(() => {
    if (profileIdRef.current === activeProfileId) return;
    profileIdRef.current = activeProfileId;
    const cid = stateRef.current.campaignId;
    const campaignCfg = getCampaignConfig(cid);
    const nextBest = readStoredBestScore(cid, undefined, activeProfileId);
    const storedUnlocked = readStoredUnlockedSector(undefined, activeProfileId);
    const nextUnlocked: SectorId = campaignCfg.unlockAllSectors
      ? getLastSectorId(cid)
      : storedUnlocked;
    setMastery(readStoredMastery(cid, undefined, activeProfileId));
    setGameState((prev) => ({
      ...prev,
      bestScore: nextBest,
      highestUnlockedSector: nextUnlocked,
    }));
  }, [activeProfileId]);

  // Two-way server progress/mastery hydration & offline outbox replay on sign-in / reconnect
  useEffect(() => {
    if (!activeProfileId) return;
    let cancelled = false;

    const hydrateAndFlush = async () => {
      await flushOfflineSyncOutbox(activeProfileId);
      const remote = await fetchProfileProgressFromApi(activeProfileId);
      if (cancelled || !remote?.progress) return;

      for (const [cidKey, summary] of Object.entries(remote.progress)) {
        const cid = cidKey as CampaignId;
        const localBest = readStoredBestScore(cid, undefined, activeProfileId);
        const mergedBest = Math.max(localBest, summary.bestScore);
        writeStoredBestScore(cid, mergedBest, undefined, activeProfileId);

        if (cid === 'classic') {
          const localSector = readStoredUnlockedSector(undefined, activeProfileId);
          const mergedSector = Math.max(localSector, summary.highestUnlockedSector) as SectorId;
          writeStoredUnlockedSector(mergedSector, undefined, activeProfileId);
        }

        const localMastery = readStoredMastery(cid, undefined, activeProfileId);
        const mergedMastery = mergeMasteryMonotonic(localMastery, summary.mastery ?? {});
        writeStoredMastery(cid, mergedMastery, undefined, activeProfileId);
      }

      const activeCid = stateRef.current.campaignId;
      const cfg = getCampaignConfig(activeCid);
      const nextBest = readStoredBestScore(activeCid, undefined, activeProfileId);
      const nextUnlocked: SectorId = cfg.unlockAllSectors
        ? getLastSectorId(activeCid)
        : readStoredUnlockedSector(undefined, activeProfileId);

      setMastery(readStoredMastery(activeCid, undefined, activeProfileId));
      setGameState((prev) => ({
        ...prev,
        bestScore: Math.max(prev.bestScore, nextBest),
        highestUnlockedSector: Math.max(prev.highestUnlockedSector, nextUnlocked) as SectorId,
      }));
    };

    void hydrateAndFlush();
    const onOnline = () => {
      void flushOfflineSyncOutbox(activeProfileId);
    };
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
    };
  }, [activeProfileId]);

  // Persist best score and Classic unlocked sector (local + background API sync)
  useEffect(() => {
    writeStoredBestScore(gameState.campaignId, gameState.bestScore, undefined, activeProfileId);
    if (gameState.campaignId === 'classic') {
      writeStoredUnlockedSector(gameState.highestUnlockedSector, undefined, activeProfileId);
    }
    if (activeProfileId && (gameState.bestScore > 0 || gameState.highestUnlockedSector > 1)) {
      void syncProgressToApi(
        activeProfileId,
        gameState.campaignId,
        gameState.bestScore,
        gameState.highestUnlockedSector,
      );
    }
  }, [gameState.campaignId, gameState.bestScore, gameState.highestUnlockedSector, activeProfileId]);

  // Atomic, campaign-keyed mastery update (prevents cross-campaign overwrite)
  const recordMastery = useCallback(
    (campaignId: CampaignId, puzzleId: string, nextStatus: QuestionMastery, onlyIfUnset = false) => {
      setMastery((prev) => {
        if (onlyIfUnset && prev[puzzleId]) return prev;
        if (prev[puzzleId] === 'mastered') return prev;
        if (prev[puzzleId] === nextStatus) return prev;
        const updated: MasteryRecord = { ...prev, [puzzleId]: nextStatus };
        const pid = profileIdRef.current;
        writeStoredMastery(campaignId, updated, undefined, pid);
        if (pid) {
          void syncMasteryToApi(pid, campaignId, { [puzzleId]: nextStatus });
        }
        return updated;
      });
    },
    [],
  );

  // Domain event subscriber: routes pure GameEvents to Audio, 3D VFX, and Mastery
  const dispatchDomainEvents = useCallback(
    (events: GameEvent[], campaignId: CampaignId, shotOrigin?: ShotOrigin) => {
      if (events.length === 0) return;
      const audio = getAudio();
      const arena = arenaRef.current;
      for (const evt of events) {
        switch (evt.type) {
          case 'shot_fired':
            audio.playLaserFire(0.92 + Math.random() * 0.16);
            break;
          case 'root_locked':
            audio.playRootLock(evt.combo, false);
            arena?.triggerShotEffect(evt.slotIndex, 'correct', shotOrigin);
            break;
          case 'puzzle_solved':
            audio.playRootLock(evt.combo, true);
            arena?.triggerShotEffect(evt.slotIndex, 'correct', shotOrigin);
            recordMastery(campaignId, evt.puzzleId, evt.mastery);
            break;
          case 'sector_cleared':
            audio.playSectorClear(false);
            arena?.triggerShotEffect(evt.slotIndex, 'sector_clear', shotOrigin);
            recordMastery(campaignId, evt.puzzleId, evt.mastery);
            break;
          case 'victory':
            audio.playSectorClear(true);
            arena?.triggerShotEffect(evt.slotIndex, 'sector_clear', shotOrigin);
            recordMastery(campaignId, evt.puzzleId, evt.mastery);
            break;
          case 'wrong_hit':
            audio.playWrongHit();
            if (evt.isGameOver) audio.playDefeat();
            arena?.triggerShotEffect(evt.slotIndex, 'wrong', shotOrigin);
            recordMastery(campaignId, evt.puzzleId, 'missed', true);
            break;
          case 'timeout':
            audio.playWrongHit();
            if (evt.isGameOver) audio.playDefeat();
            arena?.triggerShotEffect(2, 'timeout');
            break;
          case 'surge_tick':
            audio.playSurgeTick();
            break;
        }
      }
    },
    [arenaRef, getAudio, recordMastery],
  );

  // Discrete 10Hz timer tick (side effects dispatched OUTSIDE React state updater)
  useEffect(() => {
    if (!timerReady || gameState.phase !== 'playing' || vaultSolved) return;
    const interval = window.setInterval(() => {
      const current = stateRef.current;
      const outcome = tickTimer(current, 0.1);
      if (outcome.state !== current) {
        stateRef.current = outcome.state;
        setGameState(outcome.state);
      }
      dispatchDomainEvents(outcome.events, current.campaignId);
    }, 100);
    return () => window.clearInterval(interval);
  }, [timerReady, gameState.phase, vaultSolved, dispatchDomainEvents]);

  const handleSelectCampaign = useCallback(
    (nextCampaignId: CampaignId) => {
      clearPendingSolveTransition();
      getAudio().playHintToggle();
      const campaignCfg = getCampaignConfig(nextCampaignId);
      const pid = profileIdRef.current;
      const storedUnlocked = readStoredUnlockedSector(undefined, pid);
      const nextBest = readStoredBestScore(nextCampaignId, undefined, pid);
      const nextUnlocked: SectorId = campaignCfg.unlockAllSectors
        ? getLastSectorId(nextCampaignId)
        : storedUnlocked;
      setSelectedSector(1);
      setMastery(readStoredMastery(nextCampaignId, undefined, pid));
      setGameState((prev) =>
        createInitialGameState({
          campaignId: nextCampaignId,
          startSector: 1,
          bestScore: nextBest,
          highestUnlockedSector: nextUnlocked,
          timerEnabled: prev.timerEnabled,
          autostart: false,
        }),
      );
    },
    [clearPendingSolveTransition, getAudio],
  );

  const handleToggleTimer = useCallback(() => {
    getAudio().playHintToggle();
    setGameState((prev) => ({
      ...prev,
      timerEnabled: !prev.timerEnabled,
    }));
  }, [getAudio]);

  const handleFireSlot = useCallback(
    (slotIndex: number, origin?: ShotOrigin) => {
      if (solveTimerRef.current !== null) return;
      const current = stateRef.current;
      const outcome = fireAtSlot(current, slotIndex);
      if (outcome.result === 'ignored') return;

      if (outcome.result === 'puzzle_solved') {
        // Hold a crisp 850ms Vault-Solve Celebration Beat:
        // Lock the final answer node so its green tether beam connects to the vault diamond,
        // turn the central vault diamond emerald green with "CORRECT", then advance.
        const lockedStatuses = [...current.nodeStatuses];
        lockedStatuses[slotIndex] = 'locked';
        const option = current.puzzle.options[slotIndex];
        const lockedValues = option
          ? [...current.lockedValues, option.value]
          : current.lockedValues;

        const celebrationState: GameState = {
          ...current,
          nodeStatuses: lockedStatuses,
          lockedValues,
          score: outcome.state.score,
          bestScore: outcome.state.bestScore,
          combo: outcome.state.combo,
          maxCombo: outcome.state.maxCombo,
          correctHits: outcome.state.correctHits,
          totalAttempts: outcome.state.totalAttempts,
          bossHp: outcome.state.bossHp,
          feedbackSeq: outcome.state.feedbackSeq,
          feedback: {
            id: outcome.state.feedbackSeq,
            kind: 'hit',
            message: 'CORRECT',
            detail: `+${outcome.scoreDelta} pts`,
          },
        };

        stateRef.current = celebrationState;
        setGameState(celebrationState);
        setVaultSolved(true);
        arenaRef.current?.setVaultSolved(true);
        dispatchDomainEvents(outcome.events, current.campaignId, origin);

        solveTimerRef.current = window.setTimeout(() => {
          solveTimerRef.current = null;
          setVaultSolved(false);
          arenaRef.current?.setVaultSolved(false);
          stateRef.current = outcome.state;
          setGameState(outcome.state);
        }, 850);
        return;
      }

      stateRef.current = outcome.state;
      setGameState(outcome.state);
      dispatchDomainEvents(outcome.events, current.campaignId, origin);
    },
    [arenaRef, dispatchDomainEvents],
  );

  const handleStart = useCallback(
    (sectorOverride?: SectorId) => {
      clearPendingSolveTransition();
      blurActiveElement();
      const target = sectorOverride ?? selectedSector;
      setSelectedSector(target);
      getAudio().playHintToggle();
      setGameState((prev) => startGameRun(prev, target));
    },
    [clearPendingSolveTransition, getAudio, selectedSector],
  );

  const handleNextSector = useCallback(() => {
    clearPendingSolveTransition();
    blurActiveElement();
    getAudio().playHintToggle();
    setGameState((prev) => {
      const next = proceedToNextSector(prev);
      setSelectedSector(next.sectorId);
      return next;
    });
  }, [clearPendingSolveTransition, getAudio]);

  const handleRestart = useCallback(() => {
    clearPendingSolveTransition();
    blurActiveElement();
    getAudio().playHintToggle();
    setGameState((prev) => startGameRun(prev, prev.sectorId));
  }, [clearPendingSolveTransition, getAudio]);

  const handleReturnTitle = useCallback(() => {
    clearPendingSolveTransition();
    blurActiveElement();
    setGameState((prev) => returnToTitle(prev));
  }, [clearPendingSolveTransition]);

  const handleToggleHint = useCallback(() => {
    const prev = stateRef.current;
    const next = toggleHintProtocol(prev);
    if (next === prev) return;
    stateRef.current = next;
    setGameState(next);
    const audio = getAudio();
    if (next.integrity < prev.integrity) {
      audio.playWrongHit();
      if (next.phase === 'gameover') audio.playDefeat();
      arenaRef.current?.triggerShotEffect(2, 'timeout');
    } else {
      audio.playHintToggle();
    }
  }, [arenaRef, getAudio]);

  const handleNextHintStep = useCallback(() => {
    const prev = stateRef.current;
    const next = revealNextHintStep(prev);
    if (next === prev) return;
    stateRef.current = next;
    setGameState(next);
    const audio = getAudio();
    if (next.integrity < prev.integrity) {
      audio.playWrongHit();
      if (next.phase === 'gameover') audio.playDefeat();
      arenaRef.current?.triggerShotEffect(2, 'timeout');
    } else {
      audio.playHintToggle();
    }
  }, [arenaRef, getAudio]);

  const handleJumpToPuzzle = useCallback(
    (sectorId: SectorId, puzzleIndex: number) => {
      clearPendingSolveTransition();
      getAudio().playHintToggle();
      setSelectedSector(sectorId);
      setGameState((prev) => jumpToPuzzle(prev, sectorId, puzzleIndex));
    },
    [clearPendingSolveTransition, getAudio],
  );

  const handleToggleMute = useCallback(() => {
    const nextMuted = getAudio().toggleMute();
    setMuted(nextMuted);
  }, [getAudio]);

  const handleTogglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev.phase === 'playing') return setPaused(prev, true);
      if (prev.phase === 'paused') return setPaused(prev, false);
      return prev;
    });
  }, []);

  const handleResume = useCallback(() => {
    setGameState((prev) => setPaused(prev, false));
  }, []);

  const playUiClick = useCallback(() => {
    getAudio().playHintToggle();
  }, [getAudio]);

  return {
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
  };
}
