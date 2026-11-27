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
      { headers, tags: { scenario: 'dashboard_auth' } },
    );
    loggedIn = loginRes.status === 200;
  }

  const responses = http.batch([
    ['GET', `${BASE_URL}/api/v1/campaigns`, null, { headers, tags: { scenario: 'dashboard' } }],
    [
      'GET',
      `${BASE_URL}/api/v1/profiles/${encodeURIComponent(scholar.id)}/progress`,
      null,
      { headers, tags: { scenario: 'dashboard' } },
    ],
    [
      'GET',
      `${BASE_URL}/api/v1/leaderboards?board=exam_mark&campaign=nsc-2025-p1&limit=25`,
      null,
      { headers, tags: { scenario: 'dashboard' } },
    ],
    [
      'GET',
      `${BASE_URL}/api/v1/leaderboards?board=fastest_fingers&campaign=nsc-2025-p1&limit=25`,
      null,
      { headers, tags: { scenario: 'dashboard' } },
    ],
  ]);

  check(responses[0], { 'campaigns 200': (r) => r.status === 200 });
  check(responses[1], { 'progress 200': (r) => r.status === 200 });
  check(responses[2], { 'exam leaderboard 200': (r) => r.status === 200 });
  check(responses[3], { 'speed leaderboard 200': (r) => r.status === 200 });

  sleep(0.5);
}
