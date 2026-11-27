import path from 'node:path';
import { createApp } from './app.ts';
import { loadLocalEnv } from './env.ts';

loadLocalEnv();

const port = Number.parseInt(process.env.PORT ?? process.env.API_PORT ?? '4000', 10);
const host =
  process.env.HOST ??
  (process.env.RAILWAY_ENVIRONMENT || process.env.NODE_ENV === 'production'
    ? '0.0.0.0'
    : '127.0.0.1');
const databaseUrl = process.env.DATABASE_URL?.trim() || undefined;
const migrateDatabaseUrl = process.env.MIGRATE_DATABASE_URL?.trim() || undefined;
const dbPath =
  process.env.CYBER_EXAMS_DB_PATH ?? path.resolve(process.cwd(), 'data', 'cyber-exam-arena.sqlite');
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  : undefined;

const app = await createApp({
  databaseUrl,
  migrateDatabaseUrl,
  dbPath,
  allowedOrigins,
});

app.server.listen(port, host, () => {
  process.stdout.write(
    `${JSON.stringify({
      ts: new Date().toISOString(),
      level: 'info',
      event: 'server_started',
      url: `http://${host}:${port}`,
      engine: app.db.engine,
      database: app.db.targetLabel,
    })}\n`,
  );
});

let shuttingDown = false;
const shutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  process.stdout.write(
    `${JSON.stringify({ ts: new Date().toISOString(), level: 'info', event: 'shutdown_started', signal })}\n`,
  );
  await app.close();
  process.exit(0);
};

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
