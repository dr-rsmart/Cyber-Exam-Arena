import { monitorEventLoopDelay } from 'node:perf_hooks';

const LATENCY_BUCKETS_MS = [5, 15, 50, 100, 250, 500, 1000, 3000];

export interface PoolSnapshot {
  engine: string;
  totalCount: number;
  idleCount: number;
  waitingCount: number;
}

function normalizeRouteLabel(pathname: string): string {
  if (pathname.startsWith('/api/v1/profiles/')) {
    if (pathname.includes('/progress')) return '/api/v1/profiles/:id/progress';
    if (pathname.includes('/mastery')) return '/api/v1/profiles/:id/mastery';
    return '/api/v1/profiles/:id';
  }
  if (pathname.startsWith('/api/v1/admin/profiles/')) {
    return '/api/v1/admin/profiles/:id/role';
  }
  if (pathname.startsWith('/assets/')) return '/assets/*';
  return pathname;
}

export class MetricsRegistry {
  private readonly requestCounts = new Map<string, number>();
  private readonly bucketCounts = new Array<number>(LATENCY_BUCKETS_MS.length + 1).fill(0);
  private latencySumMs = 0;
  private latencyCount = 0;
  private readonly loopMonitor = monitorEventLoopDelay({ resolution: 20 });

  constructor() {
    this.loopMonitor.enable();
  }

  public observeRequest(method: string, pathname: string, status: number, durationMs: number): void {
    const route = normalizeRouteLabel(pathname);
    const key = `${method.toUpperCase()}|${route}|${status}`;
    this.requestCounts.set(key, (this.requestCounts.get(key) ?? 0) + 1);

    this.latencySumMs += Math.max(0, durationMs);
    this.latencyCount += 1;
    for (let i = 0; i < LATENCY_BUCKETS_MS.length; i += 1) {
      if (durationMs <= LATENCY_BUCKETS_MS[i]) {
        this.bucketCounts[i] += 1;
      }
    }
    this.bucketCounts[LATENCY_BUCKETS_MS.length] += 1;
  }

  public renderPrometheus(context: {
    sseClients: number;
    maxSseClients: number;
    pool: PoolSnapshot;
  }): string {
    const lines: string[] = [];
    const mem = process.memoryUsage();
    const lagP99Ms = Number.isFinite(this.loopMonitor.percentile(99))
      ? this.loopMonitor.percentile(99) / 1e6
      : 0;

    lines.push('# HELP cyber_http_requests_total Total HTTP requests handled by Cyber-Exam Arena.');
    lines.push('# TYPE cyber_http_requests_total counter');
    for (const [key, count] of this.requestCounts.entries()) {
      const [method, route, status] = key.split('|');
      lines.push(
        `cyber_http_requests_total{method="${method}",route="${route}",status="${status}"} ${count}`,
      );
    }

    lines.push('# HELP cyber_http_request_duration_ms HTTP request duration histogram in milliseconds.');
    lines.push('# TYPE cyber_http_request_duration_ms histogram');
    for (let i = 0; i < LATENCY_BUCKETS_MS.length; i += 1) {
      lines.push(
        `cyber_http_request_duration_ms_bucket{le="${LATENCY_BUCKETS_MS[i]}"} ${this.bucketCounts[i]}`,
      );
    }
    lines.push(
      `cyber_http_request_duration_ms_bucket{le="+Inf"} ${this.bucketCounts[LATENCY_BUCKETS_MS.length]}`,
    );
    lines.push(`cyber_http_request_duration_ms_sum ${this.latencySumMs.toFixed(2)}`);
    lines.push(`cyber_http_request_duration_ms_count ${this.latencyCount}`);

    lines.push('# HELP cyber_sse_clients_active Active Server-Sent Events connections.');
    lines.push('# TYPE cyber_sse_clients_active gauge');
    lines.push(`cyber_sse_clients_active ${context.sseClients}`);
    lines.push('# HELP cyber_sse_clients_max Configured maximum SSE connections per worker.');
    lines.push('# TYPE cyber_sse_clients_max gauge');
    lines.push(`cyber_sse_clients_max ${context.maxSseClients}`);

    lines.push('# HELP cyber_pg_pool_connections PostgreSQL connection pool state.');
    lines.push('# TYPE cyber_pg_pool_connections gauge');
    lines.push(`cyber_pg_pool_connections{state="total"} ${context.pool.totalCount}`);
    lines.push(`cyber_pg_pool_connections{state="idle"} ${context.pool.idleCount}`);
    lines.push(`cyber_pg_pool_connections{state="waiting"} ${context.pool.waitingCount}`);

    lines.push('# HELP cyber_event_loop_lag_p99_ms Node.js event loop p99 delay in ms.');
    lines.push('# TYPE cyber_event_loop_lag_p99_ms gauge');
    lines.push(`cyber_event_loop_lag_p99_ms ${lagP99Ms.toFixed(2)}`);

    lines.push('# HELP cyber_process_resident_memory_bytes Process RSS memory in bytes.');
    lines.push('# TYPE cyber_process_resident_memory_bytes gauge');
    lines.push(`cyber_process_resident_memory_bytes ${mem.rss}`);
    lines.push('# HELP cyber_process_heap_used_bytes V8 heap used in bytes.');
    lines.push('# TYPE cyber_process_heap_used_bytes gauge');
    lines.push(`cyber_process_heap_used_bytes ${mem.heapUsed}`);

    return `${lines.join('\n')}\n`;
  }

  public dispose(): void {
    this.loopMonitor.disable();
  }
}
