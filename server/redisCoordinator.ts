import net from 'node:net';
import tls from 'node:tls';

export interface DistributedCoordinator {
  readonly mode: 'redis' | 'memory';
  publish(channel: string, payload: string): Promise<void>;
  subscribe(channel: string, handler: (payload: string) => void): Promise<void>;
  incrementWindow(key: string, windowMs: number): Promise<number | null>;
  close(): Promise<void>;
}

function encodeResp(args: string[]): string {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const bytes = Buffer.byteLength(arg, 'utf8');
    out += `$${bytes}\r\n${arg}\r\n`;
  }
  return out;
}

class MemoryCoordinator implements DistributedCoordinator {
  public readonly mode = 'memory' as const;
  private readonly handlers = new Map<string, Set<(payload: string) => void>>();

  public async publish(channel: string, payload: string): Promise<void> {
    const subs = this.handlers.get(channel);
    if (!subs) return;
    for (const fn of subs) {
      fn(payload);
    }
  }

  public async subscribe(channel: string, handler: (payload: string) => void): Promise<void> {
    let subs = this.handlers.get(channel);
    if (!subs) {
      subs = new Set();
      this.handlers.set(channel, subs);
    }
    subs.add(handler);
  }

  public async incrementWindow(): Promise<number | null> {
    return null;
  }

  public async close(): Promise<void> {
    this.handlers.clear();
  }
}

/**
 * Lightweight zero-dependency RESP2 Redis coordinator supporting multi-pod SSE
 * Pub/Sub fan-out and distributed rate-limit counters when REDIS_URL is set.
 * Fails open to local single-node behavior if REDIS_URL is omitted or unreachable.
 */
class RedisRespCoordinator implements DistributedCoordinator {
  public readonly mode = 'redis' as const;
  private readonly cmdSocket: net.Socket;
  private readonly subSocket: net.Socket;
  private readonly handlers = new Map<string, Set<(payload: string) => void>>();
  private cmdQueue: Array<{ resolve: (val: string) => void; reject: (err: Error) => void }> = [];
  private cmdBuffer = '';
  private subBuffer = '';
  private closed = false;

  private constructor(cmdSocket: net.Socket, subSocket: net.Socket) {
    this.cmdSocket = cmdSocket;
    this.subSocket = subSocket;

    this.cmdSocket.on('data', (chunk) => {
      this.cmdBuffer += chunk.toString('utf8');
      this.drainCmdBuffer();
    });

    this.subSocket.on('data', (chunk) => {
      this.subBuffer += chunk.toString('utf8');
      this.drainSubBuffer();
    });

    const onErr = () => {
      for (const pending of this.cmdQueue) {
        pending.reject(new Error('Redis connection error'));
      }
      this.cmdQueue = [];
    };
    this.cmdSocket.on('error', onErr);
    this.subSocket.on('error', () => {});
  }

  public static async connect(redisUrl: string): Promise<RedisRespCoordinator> {
    const parsed = new URL(redisUrl);
    const useTls = parsed.protocol === 'rediss:';
    const host = parsed.hostname || '127.0.0.1';
    const port = Number.parseInt(parsed.port || '6379', 10);
    const password = parsed.password ? decodeURIComponent(parsed.password) : null;

    const dial = () =>
      new Promise<net.Socket>((resolve, reject) => {
        const sock = useTls
          ? tls.connect({ host, port, servername: host })
          : net.createConnection({ host, port });
        sock.setTimeout(3000, () => {
          sock.destroy(new Error('Redis connection timeout'));
        });
        sock.once('connect', () => {
          sock.setTimeout(0);
          resolve(sock);
        });
        sock.once('error', reject);
      });

    const [cmdSock, subSock] = await Promise.all([dial(), dial()]);
    const coord = new RedisRespCoordinator(cmdSock, subSock);

    if (password) {
      await coord.sendCommand(['AUTH', password]);
      subSock.write(encodeResp(['AUTH', password]));
    }
    await coord.sendCommand(['PING']);
    return coord;
  }

  private drainCmdBuffer(): void {
    while (this.cmdQueue.length > 0) {
      const idx = this.cmdBuffer.indexOf('\r\n');
      if (idx < 0) break;
      const line = this.cmdBuffer.slice(0, idx);
      this.cmdBuffer = this.cmdBuffer.slice(idx + 2);
      const pending = this.cmdQueue.shift();
      if (!pending) break;
      if (line.startsWith('-')) {
        pending.reject(new Error(line.slice(1)));
      } else {
        pending.resolve(line.slice(1));
      }
    }
  }

  private drainSubBuffer(): void {
    // Parse standard RESP2 pub/sub message arrays: *3\r\n$7\r\nmessage\r\n$<len>\r\n<ch>\r\n$<len>\r\n<msg>\r\n
    const lines = this.subBuffer.split('\r\n');
    if (lines.length < 7) return;
    let i = 0;
    while (i + 6 < lines.length) {
      if (lines[i] === '*3' && lines[i + 2] === 'message') {
        const channel = lines[i + 4];
        const payload = lines[i + 6];
        const subs = this.handlers.get(channel);
        if (subs) {
          for (const fn of subs) fn(payload);
        }
        i += 7;
      } else {
        i += 1;
      }
    }
    this.subBuffer = lines.slice(i).join('\r\n');
  }

  private sendCommand(args: string[]): Promise<string> {
    if (this.closed || this.cmdSocket.destroyed) {
      return Promise.reject(new Error('Redis socket closed'));
    }
    return new Promise<string>((resolve, reject) => {
      this.cmdQueue.push({ resolve, reject });
      this.cmdSocket.write(encodeResp(args));
    });
  }

  public async publish(channel: string, payload: string): Promise<void> {
    try {
      await this.sendCommand(['PUBLISH', channel, payload]);
    } catch {
      // Fail open on transient Redis errors
    }
  }

  public async subscribe(channel: string, handler: (payload: string) => void): Promise<void> {
    let subs = this.handlers.get(channel);
    const isNew = !subs;
    if (!subs) {
      subs = new Set();
      this.handlers.set(channel, subs);
    }
    subs.add(handler);
    if (isNew && !this.subSocket.destroyed) {
      this.subSocket.write(encodeResp(['SUBSCRIBE', channel]));
    }
  }

  public async incrementWindow(key: string, windowMs: number): Promise<number | null> {
    try {
      const countStr = await this.sendCommand(['INCR', key]);
      const count = Number.parseInt(countStr, 10);
      if (count === 1) {
        await this.sendCommand(['PEXPIRE', key, String(windowMs)]);
      }
      return Number.isFinite(count) ? count : null;
    } catch {
      return null;
    }
  }

  public async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.cmdSocket.destroy();
    this.subSocket.destroy();
    this.handlers.clear();
  }
}

export async function createDistributedCoordinator(
  redisUrl?: string,
): Promise<DistributedCoordinator> {
  const url = redisUrl?.trim();
  if (!url) return new MemoryCoordinator();
  try {
    return await RedisRespCoordinator.connect(url);
  } catch {
    return new MemoryCoordinator();
  }
}
