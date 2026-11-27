import type { CampaignId, PlayerRole } from './types';

export type CrossTabMessage =
  | { type: 'signed_out' }
  | { type: 'profile_changed'; profileId: string }
  | { type: 'leaderboard_updated'; campaignId?: CampaignId };

export interface RealtimeSyncCallbacks {
  onLeaderboardUpdated?: (payload: { campaignId?: CampaignId; profileId?: string }) => void;
  onRoleChanged?: (payload: { profileId: string; role: PlayerRole }) => void;
  onProfileUpdated?: (payload: { profileId: string }) => void;
  onCrossTabSignOut?: () => void;
}

const CHANNEL_NAME = 'cyber-exam-arena-sync-v1';

export function broadcastCrossTab(msg: CrossTabMessage): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage(msg);
    ch.close();
  } catch {
    // Ignore unsupported environments
  }
}

/**
 * Subscribes to both Server-Sent Events (/api/v1/events) for cross-user live updates
 * and BroadcastChannel for instant multi-tab coherence on the same browser.
 */
export function connectRealtimeSync(callbacks: RealtimeSyncCallbacks): () => void {
  let eventSource: EventSource | null = null;
  let channel: BroadcastChannel | null = null;

  if (typeof EventSource !== 'undefined') {
    try {
      eventSource = new EventSource('/api/v1/events');

      eventSource.addEventListener('leaderboard_updated', (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as {
            campaignId?: CampaignId;
            profileId?: string;
          };
          callbacks.onLeaderboardUpdated?.(parsed);
        } catch {
          callbacks.onLeaderboardUpdated?.({});
        }
      });

      eventSource.addEventListener('role_changed', (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as {
            profileId: string;
            role: PlayerRole;
          };
          callbacks.onRoleChanged?.(parsed);
        } catch {
          // Ignore malformed event
        }
      });

      eventSource.addEventListener('profile_updated', (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as { profileId: string };
          callbacks.onProfileUpdated?.(parsed);
        } catch {
          // Ignore malformed event
        }
      });
    } catch {
      eventSource = null;
    }
  }

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (ev: MessageEvent<CrossTabMessage>) => {
        const msg = ev.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'signed_out') {
          callbacks.onCrossTabSignOut?.();
        } else if (msg.type === 'leaderboard_updated') {
          callbacks.onLeaderboardUpdated?.({ campaignId: msg.campaignId });
        } else if (msg.type === 'profile_changed') {
          callbacks.onProfileUpdated?.({ profileId: msg.profileId });
        }
      };
    } catch {
      channel = null;
    }
  }

  return () => {
    eventSource?.close();
    channel?.close();
  };
}
