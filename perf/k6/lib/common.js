export const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:4000').replace(/\/+$/, '');
export const STRESS_PASSWORD = __ENV.STRESS_PASSWORD || 'StressPass2026!';
export const PERF_BYPASS_SECRET = __ENV.PERF_TEST_SECRET || '';
export const WORKER_INDEX = Number(__ENV.WORKER_INDEX || '0');
export const TOTAL_WORKERS = Math.max(1, Number(__ENV.TOTAL_WORKERS || '1'));
export const TOTAL_SCHOLARS = Math.max(10, Number(__ENV.TOTAL_SCHOLARS || '5000'));

export function buildHeaders(extra = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...extra,
  };
  if (PERF_BYPASS_SECRET) {
    headers['X-Perf-Bypass'] = PERF_BYPASS_SECRET;
  }
  return headers;
}

/**
 * Deterministically assigns each VU on each distributed worker a unique seeded
 * stress-scholar account so multi-worker Phase C runs (2 workers x 2500 VUs)
 * never collide on the same profile row.
 */
export function getShardedScholar(vuId) {
  const perWorker = Math.max(1, Math.floor(TOTAL_SCHOLARS / TOTAL_WORKERS));
  const start = WORKER_INDEX * perWorker + 1;
  const idx = start + ((vuId - 1) % perWorker);
  const padded = String(idx).padStart(4, '0');
  return {
    id: `stress-scholar-${padded}`,
    email: `stress-scholar-${padded}@perf.local`,
    password: STRESS_PASSWORD,
  };
}

/**
 * Standard fail-fast thresholds:
 * - Abort immediately if Error Rate > 5%
 * - Abort immediately if p99 Response Latency > 3 seconds
 * - Abort immediately if check pass rate < 95%
 */
export function buildFailFastThresholds(extra = {}) {
  return {
    http_req_failed: [{ threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '10s' }],
    http_req_duration: [{ threshold: 'p(99)<3000', abortOnFail: true, delayAbortEval: '10s' }],
    checks: [{ threshold: 'rate>0.95', abortOnFail: true, delayAbortEval: '10s' }],
    ...extra,
  };
}

export function buildStages(targetVus) {
  const rampUp = __ENV.RAMP_UP || '15s';
  const hold = __ENV.HOLD || '30s';
  const rampDown = __ENV.RAMP_DOWN || '10s';
  return [
    { duration: rampUp, target: targetVus },
    { duration: hold, target: targetVus },
    { duration: rampDown, target: 0 },
  ];
}
