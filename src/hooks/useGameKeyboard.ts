import { useEffect, useRef } from 'react';
import type { EntryStage, GamePhase } from '../game/types';

export interface GameKeyboardHandlers {
  disabled?: boolean;
  phase: GamePhase;
  entryStage: EntryStage;
  hasDiagram: boolean;
  ledgerOpen: boolean;
  diagramZoomed: boolean;
  leaderboardOpen: boolean;
  onWelcomeStart: () => void;
  onCloseLeaderboard: () => void;
  onStart: () => void;
  onNextSector: () => void;
  onCloseLedger: () => void;
  onCloseDiagram: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleLedger: () => void;
  onToggleDiagramZoom: () => void;
  onToggleHint: () => void;
  onRestart: () => void;
  onFireSlot: (slotIndex: number) => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function useGameKeyboard(handlers: GameKeyboardHandlers): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const h = handlersRef.current;

      if (h.disabled) {
        return;
      }

      if (e.code === 'Escape' && h.leaderboardOpen) {
        e.preventDefault();
        h.onCloseLeaderboard();
        return;
      }

      if (h.leaderboardOpen || isEditableElement(e.target)) {
        return;
      }

      if (h.phase === 'title') {
        if (h.entryStage === 'profile') {
          return;
        }
        if (h.entryStage === 'welcome') {
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            h.onWelcomeStart();
          }
          return;
        }
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          h.onStart();
        }
        return;
      }

      if (h.phase === 'sector_clear') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          h.onNextSector();
        }
        return;
      }

      if (e.code === 'Escape') {
        if (h.ledgerOpen) {
          e.preventDefault();
          h.onCloseLedger();
          return;
        }
        if (h.diagramZoomed) {
          e.preventDefault();
          h.onCloseDiagram();
          return;
        }
        if (h.phase === 'playing' || h.phase === 'paused') {
          e.preventDefault();
          h.onTogglePause();
        }
        return;
      }

      if (e.code === 'KeyP') {
        if (h.phase === 'playing' || h.phase === 'paused') {
          e.preventDefault();
          h.onTogglePause();
        }
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        h.onToggleMute();
        return;
      }

      if (h.phase !== 'playing') return;

      if (e.code === 'KeyQ') {
        e.preventDefault();
        h.onToggleLedger();
        return;
      }

      if (e.code === 'KeyB' && h.hasDiagram) {
        e.preventDefault();
        h.onToggleDiagramZoom();
        return;
      }

      if (e.code === 'KeyH') {
        e.preventDefault();
        h.onToggleHint();
        return;
      }

      if (e.code === 'KeyR') {
        e.preventDefault();
        h.onRestart();
        return;
      }

      const digitMatch = /^Digit([1-6])$/.exec(e.code) || /^Numpad([1-6])$/.exec(e.code);
      if (digitMatch) {
        e.preventDefault();
        const slotIdx = Number.parseInt(digitMatch[1], 10) - 1;
        h.onFireSlot(slotIdx);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
