import { redis } from '../config/redis.js';

/**
 * Seat changes are announced on a Redis pub/sub channel instead of directly on the
 * socket server. Why: seats change in two different processes (the API when a user
 * holds or pays, the worker when a hold expires), and there may be several API
 * instances behind a load balancer. Every API instance subscribes to this channel and
 * forwards the message to the browsers connected to it, so everyone gets the update
 * no matter which process made the change.
 */
export const SEAT_CHANNEL = 'seat-events';

export async function publishSeatChange(showId, reason) {
  try {
    await redis.publish(SEAT_CHANNEL, JSON.stringify({ showId: String(showId), reason, at: Date.now() }));
  } catch (err) {
    // A missed live update is not fatal: clients also refresh on reconnect and on focus.
    console.error('[realtime] publish failed', err.message);
  }
}
