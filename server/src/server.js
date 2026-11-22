import http from 'node:http';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { redis } from './config/redis.js';
import { createApp } from './app.js';
import { bookingQueue } from './queues/bookingQueue.js';
import { initRealtime } from './realtime/socket.js';

async function main() {
  await connectDB();
  const app = createApp();

  // Express and Socket.io share one HTTP server (and one port).
  const server = http.createServer(app);
  const realtime = initRealtime(server);

  server.listen(env.port, () => {
    console.log(`[api] listening on http://localhost:${env.port}`);
  });

  // Graceful shutdown: stop taking requests, then close connections.
  const shutdown = async (signal) => {
    console.log(`[api] ${signal} received, shutting down`);
    await realtime.close().catch(() => {});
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
