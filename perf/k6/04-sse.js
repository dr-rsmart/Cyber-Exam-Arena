import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, buildFailFastThresholds, buildHeaders, buildStages } from './lib/common.js';

const VUS = Number(__ENV.VUS || '20');

export const options = {
  stages: buildStages(VUS),
  thresholds: buildFailFastThresholds(),
};

/**
 * SSE connection stress: verifies /api/v1/events handshake, text/event-stream headers,
 * and connected event frame under concurrent load without triggering artificial client timeouts.
 */
export default function () {
  const res = http.get(`${BASE_URL}/api/v1/events?once=1`, {
    headers: buildHeaders({ Accept: 'text/event-stream' }),
    tags: { scenario: 'sse' },
  });

  check(res, {
    'sse 200 OK': (r) => r.status === 200,
    'sse content-type': (r) => String(r.headers['Content-Type'] || '').includes('text/event-stream'),
    'sse connected event received': (r) => r.body.includes('event: connected'),
  });

  sleep(0.25);
}
