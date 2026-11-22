import Redis from 'ioredis';
import { env } from './env.js';

// Main client used for seat locks and reads.
export const redis = new Redis(env.redisUrl);

// BullMQ needs its own connections with maxRetriesPerRequest disabled.
export function createQueueConnection() {
  return new Redis(env.redisUrl, { maxRetriesPerRequest: null });
}

redis.on('connect', () => console.log('[redis] connected'));
redis.on('error', (err) => console.error('[redis] error', err.message));
