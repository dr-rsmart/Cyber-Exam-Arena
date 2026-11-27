/**
 * Sequential k6 Stress Orchestrator with Live Host Abort Watchdog
 * ---------------------------------------------------------------
 * Runs the 5 isolated scenarios sequentially with cooldown between runs and
 * aborts immediately if host guardrails are breached:
 *   - RAM > 90%
 *   - Disk Queue Length > 2 (Windows) / high I/O wait
 *   - CPU > 95%
 *   - k6 fail-fast thresholds (error rate > 5%, p99 > 3s)
 *
 * Usage:
 *   node perf/run-stress.mjs --phase=local
 *   node perf/run-stress.mjs --phase=phaseA   # 1000 VUs (1 worker)
 *   node perf/run-stress.mjs --phase=phaseB   # 3000 VUs (1 worker)
 *   node perf/run-stress.mjs --phase=phaseC --worker=0 --workers=2  # 5000 VUs split 2x2500
 */

import { execSync, spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const PHASES = {
  local: { vus: 15, rampUp: '5s', hold: '10s', rampDown: '3s', cooldownSec: 2, totalScholars: 200 },
  phaseA: { vus: 1000, rampUp: '30s', hold: '120s', rampDown: '30s', cooldownSec: 30, totalScholars: 5000 },
  phaseB: { vus: 3000, rampUp: '45s', hold: '180s', rampDown: '30s', cooldownSec: 45, totalScholars: 5000 },
  phaseC: { vus: 2500, rampUp: '45s', hold: '180s', rampDown: '30s', cooldownSec: 45, totalScholars: 5000 },
};

const SCENARIOS = [
  { name: '01-health', script: 'perf/k6/01-health.js' },
  { name: '02-login', script: 'perf/k6/02-login.js' },
  { name: '03-dashboard', script: 'perf/k6/03-dashboard.js' },
  { name: '04-sse', script: 'perf/k6/04-sse.js' },
  { name: '05-db-stress', script: 'perf/k6/05-db-stress.js' },
];

function getArg(prefix, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`${prefix}=`));
  return hit ? hit.slice(prefix.length + 1) : fallback;
}

function readHostTelemetry() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const ramPct = Math.round(((totalMem - freeMem) / totalMem) * 1000) / 10;

  let diskQueue = 0;
  let cpuPct = 0;

  if (process.platform === 'win32') {
    try {
      const out = execSync(
        'powershell -NoProfile -Command "(Get-Counter \'\\PhysicalDisk(_Total)\\Current Disk Queue Length\',\'\\Processor(_Total)\\% Processor Time\' -ErrorAction SilentlyContinue).CounterSamples | ForEach-Object { $_.CookedValue }"',
        { encoding: 'utf8', timeout: 2500 },
      )
        .trim()
        .split(/\r?\n/)
        .map((v) => Number.parseFloat(v.trim()));
      if (Number.isFinite(out[0])) diskQueue = Math.round(out[0] * 100) / 100;
      if (Number.isFinite(out[1])) cpuPct = Math.round(out[1] * 10) / 10;
    } catch {
      // Fall back gracefully if perf counters are unavailable
    }
  } else {
    const load1 = os.loadavg()[0];
    cpuPct = Math.min(100, Math.round((load1 / Math.max(1, os.cpus().length)) * 1000) / 10);
  }

  return { ramPct, diskQueue, cpuPct };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runScenario(scenario, cfg, workerIndex, totalWorkers) {
  console.log(`\n${'='.repeat(64)}`);
  console.log(`SCENARIO: ${scenario.name} | VUs=${cfg.vus} | worker=${workerIndex + 1}/${totalWorkers}`);
  console.log('='.repeat(64));

  const allowHighRam = process.argv.includes('--ignore-host-ram');
  const initial = readHostTelemetry();
  console.log(`Pre-flight host telemetry: RAM=${initial.ramPct}% CPU=${initial.cpuPct}% DiskQ=${initial.diskQueue}`);
  if (!allowHighRam && initial.ramPct > 90) {
    throw new Error(`ABORT_PREFLIGHT: Host RAM (${initial.ramPct}%) already exceeds 90% safety ceiling.`);
  }

  const k6Bin = process.env.K6_BIN || 'k6';
  const child = spawn(k6Bin, ['run', path.resolve(scenario.script)], {
    stdio: 'inherit',
    env: {
      ...process.env,
      BASE_URL: process.env.BASE_URL || 'http://127.0.0.1:4000',
      VUS: String(cfg.vus),
      RAMP_UP: cfg.rampUp,
      HOLD: cfg.hold,
      RAMP_DOWN: cfg.rampDown,
      WORKER_INDEX: String(workerIndex),
      TOTAL_WORKERS: String(totalWorkers),
      TOTAL_SCHOLARS: String(cfg.totalScholars),
    },
  });

  let abortReason = null;
  let consecutiveDiskBreaches = 0;
  let consecutiveCpuBreaches = 0;
  const watchdog = setInterval(() => {
    const t = readHostTelemetry();
    if (!allowHighRam && t.ramPct > 90) {
      abortReason = `Host RAM exceeded 90% (${t.ramPct}%)`;
    } else if (t.diskQueue > 2) {
      consecutiveDiskBreaches += 1;
      if (consecutiveDiskBreaches >= 2) {
        abortReason = `Host Disk Queue Length sustained > 2 (${t.diskQueue})`;
      }
    } else {
      consecutiveDiskBreaches = 0;
    }

    if (!abortReason && t.cpuPct > 95) {
      consecutiveCpuBreaches += 1;
      if (consecutiveCpuBreaches >= 2) {
        abortReason = `Host CPU sustained > 95% (${t.cpuPct}%)`;
      }
    } else if (!abortReason) {
      consecutiveCpuBreaches = 0;
    }

    if (abortReason) {
      console.error(`\n[WATCHDOG ABORT] ${abortReason} — terminating k6 immediately!`);
      child.kill('SIGTERM');
    }
  }, 3000);

  const exitCode = await new Promise((resolve) => {
    child.on('exit', (code) => resolve(code ?? 1));
    child.on('error', () => resolve(1));
  });
  clearInterval(watchdog);

  if (abortReason) {
    throw new Error(`ABORTED (${scenario.name}): ${abortReason}`);
  }
  if (exitCode !== 0) {
    throw new Error(`FAILED (${scenario.name}): k6 exited with code ${exitCode} (threshold breached).`);
  }
}

async function main() {
  const phaseName = getArg('--phase', 'local');
  const cfg = PHASES[phaseName];
  if (!cfg) {
    console.error(`Unknown --phase=${phaseName}. Valid: ${Object.keys(PHASES).join(', ')}`);
    process.exit(1);
  }
  const workerIndex = Number.parseInt(getArg('--worker', '0'), 10);
  const totalWorkers = Number.parseInt(getArg('--workers', phaseName === 'phaseC' ? '2' : '1'), 10);

  for (let i = 0; i < SCENARIOS.length; i += 1) {
    await runScenario(SCENARIOS[i], cfg, workerIndex, totalWorkers);
    if (i < SCENARIOS.length - 1 && cfg.cooldownSec > 0) {
      console.log(`Cooldown ${cfg.cooldownSec}s before next isolated scenario...`);
      await sleep(cfg.cooldownSec * 1000);
    }
  }

  console.log(`\nALL 5 SEQUENTIAL STRESS SCENARIOS PASSED (${phaseName}).`);
}

main().catch((err) => {
  console.error(`\nSTRESS SUITE STOPPED: ${err.message}`);
  process.exit(1);
});
