import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, buildFailFastThresholds, buildHeaders, buildStages } from './lib/common.js';

const VUS = Number(__ENV.VUS || '20');

export const options = {
  stages: buildStages(VUS),
  thresholds: buildFailFastThresholds({
    'http_req_duration{scenario:health}': ['p(95)<200', 'p(99)<500'],
  }),
};

export default function () {
  const headers = buildHeaders();
  const h = http.get(`${BASE_URL}/api/v1/health`, { headers, tags: { scenario: 'health' } });
  const r = http.get(`${BASE_URL}/api/v1/ready`, { headers, tags: { scenario: 'health' } });
  const m = http.get(`${BASE_URL}/api/v1/metrics`, { headers, tags: { scenario: 'health' } });

  check(h, { 'health 200': (res) => res.status === 200 });
  check(r, { 'ready 200': (res) => res.status === 200 && res.body.includes('"ready":true') });
  check(m, { 'metrics 200': (res) => res.status === 200 && res.body.includes('cyber_pg_pool_connections') });

  sleep(0.25);
}
