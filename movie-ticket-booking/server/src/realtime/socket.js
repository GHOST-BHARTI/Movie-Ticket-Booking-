import { Server } from 'socket.io';
import Redis from 'ioredis';
import { env } from '../config/env.js';
import { SEAT_CHANNEL } from './seatEvents.js';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const roomFor = (showId) => `show:${showId}`;

/**
 * Live seat map. A browser viewing a show joins that show's room; whenever seats for
 * the show change, every browser in the room gets a `seats:changed` event and
 * refetches the seat map. Only the show id is sent, never who holds what.
 */
export function initRealtime(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.clientUrls },
    serveClient: false,
  });

  io.on('connection', (socket) => {
    socket.on('show:join', (showId) => {
      if (typeof showId === 'string' && OBJECT_ID.test(showId)) socket.join(roomFor(showId));
    });
    socket.on('show:leave', (showId) => {
      if (typeof showId === 'string') socket.leave(roomFor(showId));
    });
  });

  // A connection in subscribe mode can't run other commands, so it gets its own.
  const subscriber = new Redis(env.redisUrl);
  subscriber.subscribe(SEAT_CHANNEL).catch((err) => console.error('[realtime] subscribe failed', err.message));
  subscriber.on('message', (_channel, message) => {
    try {
      const { showId, reason } = JSON.parse(message);
      io.to(roomFor(showId)).emit('seats:changed', { showId, reason });
    } catch {
      /* ignore malformed messages */
    }
  });

  console.log('[realtime] socket.io ready');

  return {
    io,
    async close() {
      await new Promise((resolve) => io.close(() => resolve()));
      await subscriber.quit();
    },
  };
}
