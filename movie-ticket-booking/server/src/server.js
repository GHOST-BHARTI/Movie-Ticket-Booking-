import http from 'node:http';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { redis } from './config/redis.js';
import { createApp } from './app.js';
import { bookingQueue } from './queues/bookingQueue.js';
import { initRealtime } from './realtime/socket.js';
import { startWorker } from './workers/ticketWorker.js';
import { ensureDemoData, expireStaleHolds } from './seed/demoData.js';

const MAINTENANCE_EVERY_MS = 60 * 1000;
const RESTOCK_EVERY_MS = 6 * 60 * 60 * 1000;

async function main() {
  await connectDB();

  if (env.autoSeed) {
    const r = await ensureDemoData({ adminPassword: env.adminPassword });
    console.log(`[seed] demo data ready: ${r.movies} films, ${r.showsAdded} shows added`);
  }

  const app = createApp();

  // Express and Socket.io share one HTTP server (and one port).
  const server = http.createServer(app);
  const realtime = initRealtime(server);
  const worker = env.runWorkerInApi ? startWorker() : null;

  // Housekeeping: expire holds whose expiry job was lost, and keep demo shows topped up.
  const sweep = setInterval(() => {
    expireStaleHolds()
      .then((n) => n && console.log(`[maintenance] expired ${n} stale holds`))
      .catch((err) => console.error('[maintenance]', err.message));
  }, MAINTENANCE_EVERY_MS);
  const restock = env.autoSeed
    ? setInterval(() => ensureDemoData({ adminPassword: env.adminPassword }).catch((err) => console.error('[seed]', err.message)), RESTOCK_EVERY_MS)
    : null;

  server.listen(env.port, () => {
    console.log(`[api] listening on port ${env.port}`);
  });

  // Graceful shutdown: stop taking requests, then close connections.
  const shutdown = async (signal) => {
    console.log(`[api] ${signal} received, shutting down`);
    clearInterval(sweep);
    if (restock) clearInterval(restock);
    await realtime.close().catch(() => {});
    if (worker) await worker.close().catch(() => {});
    server.close(async () => {
      await Promise.allSettled([disconnectDB(), bookingQueue.close(), redis.quit()]);
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[api] failed to start', err);
  process.exit(1);
});
