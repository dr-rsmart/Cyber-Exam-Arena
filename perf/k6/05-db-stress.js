import http from 'k6/http';
import { check, sleep } from 'k6';
import {
  BASE_URL,
  buildFailFastThresholds,
  buildHeaders,
  buildStages,
  getShardedScholar,
} from './lib/common.js';

const VUS = Number(__ENV.VUS || '20');
let loggedIn = false;

export const options = {
  noCookiesReset: true,
  stages: buildStages(VUS),
  thresholds: buildFailFastThresholds(),
};

export default function () {
  const scholar = getShardedScholar(__VU);
  const headers = buildHeaders();

  if (!loggedIn) {
    const loginRes = http.post(
      `${BASE_URL}/api/v1/auth/login`,
      JSON.stringify({ email: scholar.email, password: scholar.password }),
      { headers, tags: { scenario: 'db_auth' } },
    );
    loggedIn = loginRes.status === 200;
  }

  // 1. Monotonic progress write
  const progRes = http.put(
    `${BASE_URL}/api/v1/profiles/${encodeURIComponent(scholar.id)}/progress/nsc-2025-p1`,
    JSON.stringify({ bestScore: 6000 + ((__ITER * 73) % 8000), highestUnlockedSector: 4 }),
    { headers, tags: { scenario: 'db_write' } },
  );
  check(progRes, { 'progress PUT 200': (r) => r.status === 200 });

  // 2. Monotonic mastery transaction write
  const masteryRes = http.put(
    `${BASE_URL}/api/v1/profiles/${encodeURIComponent(scholar.id)}/mastery/nsc-2025-p1`,
    JSON.stringify({ mastery: { 'p1-q1-1-1': 'mastered', 'p1-q1-1-2': 'assisted' } }),
    { headers, tags: { scenario: 'db_write' } },
  );
  check(masteryRes, { 'mastery PUT 200': (r) => r.status === 200 });

  // 3. Idempotent run submission + SQL-native rank calculation
  const clientRunId = `k6-${__VU}-${__ITER}`;
  const runRes = http.post(
    `${BASE_URL}/api/v1/runs`,
    JSON.stringify({
      profileId: scholar.id,
      clientRunId,
      campaignId: 'nsc-2025-p1',
      examMarksEarned: 120,
      speedPoints: 9600,
      avgSpeedPct: 80,
      equationsSolved: 40,
      accuracy: 85,
      elapsedSec: 600,
      hintsUsed: 1,
    }),
    {
      headers: buildHeaders({ 'Idempotency-Key': clientRunId }),
      tags: { scenario: 'db_run' },
    },
  );
  check(runRes, { 'run POST 201': (r) => r.status === 201 });

  sleep(0.5);
}
