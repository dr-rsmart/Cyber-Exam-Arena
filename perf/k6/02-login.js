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

export const options = {
  stages: buildStages(VUS),
  thresholds: buildFailFastThresholds(),
};

export default function () {
  const scholar = getShardedScholar(__VU);
  const headers = buildHeaders();

  const loginRes = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ email: scholar.email, password: scholar.password }),
    { headers, tags: { scenario: 'login' } },
  );

  const loginOk = check(loginRes, {
    'login 200': (r) => r.status === 200,
    'session cookie set': (r) => Boolean(r.cookies.cyber_exam_arena_session),
  });

  if (loginOk) {
    const meRes = http.get(`${BASE_URL}/api/v1/auth/me`, {
      headers,
      tags: { scenario: 'login_me' },
    });
    check(meRes, {
      'auth/me authenticated': (r) => r.status === 200 && r.body.includes('"authenticated":true'),
    });
  }

  sleep(1);
}
