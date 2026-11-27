import type http from 'node:http';
import type { CampaignId, PlayerRole } from '../src/game/types.ts';
import type { DistributedCoordinator } from './redisCoordinator.ts';

export type RealtimeEventMap = {
  connected: { ts: string };
  leaderboard_updated: { campaignId: CampaignId; profileId: string; runId: string };
  profile_updated: { profileId: string };
  role_changed: { profileId: string; role: PlayerRole };
};

export type RealtimeEventName = keyof RealtimeEventMap;

const DEFAULT_MAX_SSE_CLIENTS = 2000;
const HEARTBEAT_MS = 25_000;
const REDIS_SSE_CHANNEL = 'cyber-exam-arena:sse:v1';

export class RealtimeEventHub {
  private readonly clients = new Set<http.ServerResponse>();
  private readonly heartbeatTimer: NodeJS.Timeout;
  private coordinator: DistributedCoordinator | null = null;
  public readonly maxClients: number;

  constructor(maxClients?: number) {
    const envMax = Number.parseInt(process.env.MAX_SSE_CLIENTS ?? String(DEFAULT_MAX_SSE_CLIENTS), 10);
    this.maxClients =
      maxClients ?? (Number.isFinite(envMax) ? Math.max(10, Math.min(20_000, envMax)) : DEFAULT_MAX_SSE_CLIENTS);

    this.heartbeatTimer = setInterval(() => {
      for (const res of this.clients) {
        if (res.writableEnded || res.destroyed) {
          this.clients.delete(res);
          continue;
        }
        try {
          res.write(': keepalive\n\n');
        } catch {
          this.clients.delete(res);
        }
      }
    }, HEARTBEAT_MS);
    this.heartbeatTimer.unref();
  }

  public async attachCoordinator(coordinator: DistributedCoordinator): Promise<void> {
    this.coordinator = coordinator;
    if (coordinator.mode === 'redis') {
      await coordinator.subscribe(REDIS_SSE_CHANNEL, (raw) => {
        try {
          const parsed = JSON.parse(raw) as {
            event: RealtimeEventName;
            data: RealtimeEventMap[RealtimeEventName];
          };
          this.broadcastLocal(parsed.event, parsed.data);
        } catch {
          // Ignore malformed pub/sub message
        }
      });
    }
  }

  public get clientCount(): number {
    return this.clients.size;
  }

  public attach(req: http.IncomingMessage, res: http.ServerResponse, once = false): boolean {
    if (this.clients.size >= this.maxClients) {
      return false;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', once ? 'close' : 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    this.clients.add(res);
    this.writeEvent(res, 'connected', { ts: new Date().toISOString() });

    if (once) {
      this.clients.delete(res);
      res.end();
      return true;
    }

    const cleanup = () => {
      this.clients.delete(res);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
    return true;
  }

  public broadcast<K extends RealtimeEventName>(event: K, data: RealtimeEventMap[K]): void {
    if (this.coordinator && this.coordinator.mode === 'redis') {
      void this.coordinator.publish(REDIS_SSE_CHANNEL, JSON.stringify({ event, data }));
      return;
    }
    this.broadcastLocal(event, data);
  }

  private broadcastLocal<K extends RealtimeEventName>(event: K, data: RealtimeEventMap[K]): void {
    for (const res of this.clients) {
      if (res.writableEnded || res.destroyed) {
        this.clients.delete(res);
        continue;
      }
      this.writeEvent(res, event, data);
    }
  }

  private writeEvent<K extends RealtimeEventName>(
    res: http.ServerResponse,
    event: K,
    data: RealtimeEventMap[K],
  ): void {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      this.clients.delete(res);
    }
  }

  public closeAll(): void {
    clearInterval(this.heartbeatTimer);
    for (const res of this.clients) {
      try {
        res.end();
      } catch {
        // Ignore already-closed streams
      }
    }
    this.clients.clear();
  }
}
