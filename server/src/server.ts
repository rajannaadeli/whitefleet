import http from 'http';
import { app } from './app';
import { env } from './config/env';
import { prismaClient } from './prisma/client';
import { startRecurringTaskEngine, runNow } from './modules/resource-center/recurring-task-engine';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function warmUpDb(maxAttempts = 3, delayMs = 2000): Promise<void> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await prismaClient.$queryRaw`SELECT 1`;
      console.log('✓ Database connection pool warmed up');
      return;
    } catch (e) {
      if (attempt < maxAttempts) {
        console.log(`  DB warm-up attempt ${attempt}/${maxAttempts} failed — retrying in ${delayMs / 1000}s…`);
        await sleep(delayMs);
      } else {
        console.warn(`⚠ DB warm-up failed after ${maxAttempts} attempts (non-fatal — pooler will connect on first request)`);
      }
    }
  }
}

async function start() {
  await warmUpDb();

  const server = http.createServer(app);

  // Keep TCP connections alive to Supabase — avoids re-connecting on every request
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 70_000;

  server.listen(env.PORT, () => {
    console.log(`whitefleet-backend listening on port ${env.PORT}`);
  });

  // Start recurring task cron (daily at 00:05)
  startRecurringTaskEngine();

  // Optionally trigger immediately for testing
  if (process.env.RUN_TASK_ENGINE_NOW === '1') {
    console.log('[RecurringTaskEngine] RUN_TASK_ENGINE_NOW=1 — triggering immediately…');
    runNow().catch((e) => console.error('[RecurringTaskEngine] manual run error:', e));
  }
}

process.on('SIGINT', async () => {
  await prismaClient.$disconnect();
  process.exit(0);
});

start();
