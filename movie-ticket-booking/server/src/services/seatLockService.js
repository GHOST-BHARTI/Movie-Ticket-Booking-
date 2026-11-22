import { redis } from '../config/redis.js';

/**
 * Seat locking with Redis.
 *
 * Each held seat is one Redis key:   seatlock:<showId>:<seatId>  ->  <ownerId>
 * with an expiry (PX). If the user never pays, Redis deletes the key by itself and
 * the seat becomes available again. No cron job is needed to "unhold" seats.
 *
 * Locking several seats must be all-or-nothing: if a user picks A1, A2, A3 and A2 is
 * taken, none of them should be held. A Lua script runs atomically inside Redis
 * (no other command can run in between), so check-then-set has no race window.
 */

const LOCK_SCRIPT = `
  local owner = ARGV[1]
  local ttl = tonumber(ARGV[2])
  local conflicts = {}
  for i, key in ipairs(KEYS) do
    local current = redis.call('GET', key)
    if current and current ~= owner then
      table.insert(conflicts, key)
    end
  end
  if #conflicts > 0 then
    return conflicts
  end
  for i, key in ipairs(KEYS) do
    redis.call('SET', key, owner, 'PX', ttl)
  end
  return {}
`;

// Only delete a lock if we still own it. Without the ownership check, a slow request
// could delete a lock that already expired and was taken by someone else.
const RELEASE_SCRIPT = `
  local owner = ARGV[1]
  local released = 0
  for i, key in ipairs(KEYS) do
    if redis.call('GET', key) == owner then
      redis.call('DEL', key)
      released = released + 1
    end
  end
  return released
`;

const OWNS_ALL_SCRIPT = `
  local owner = ARGV[1]
  for i, key in ipairs(KEYS) do
    if redis.call('GET', key) ~= owner then
      return 0
    end
  end
  return 1
`;

redis.defineCommand('lockSeats', { lua: LOCK_SCRIPT });
redis.defineCommand('releaseSeats', { lua: RELEASE_SCRIPT });
redis.defineCommand('ownsAllSeats', { lua: OWNS_ALL_SCRIPT });

export function seatKey(showId, seatId) {
  return `seatlock:${showId}:${seatId}`;
}

function keysFor(showId, seats) {
  // Sort so every caller touches keys in the same order (easier to reason about and debug).
  return [...seats].sort().map((s) => seatKey(String(showId), s));
}

/**
 * Try to hold all seats for `ownerId`.
 * @returns {{ ok: true } | { ok: false, conflicts: string[] }}
 */
export async function lockSeats(showId, seats, ownerId, ttlMs) {
  const keys = keysFor(showId, seats);
  const conflicts = await redis.lockSeats(keys.length, ...keys, String(ownerId), ttlMs);
  if (conflicts.length > 0) {
    return { ok: false, conflicts: conflicts.map((k) => k.split(':').pop()) };
  }
  return { ok: true };
}

export async function releaseSeats(showId, seats, ownerId) {
  if (!seats.length) return 0;
  const keys = keysFor(showId, seats);
  return redis.releaseSeats(keys.length, ...keys, String(ownerId));
}

export async function ownsAllSeats(showId, seats, ownerId) {
  const keys = keysFor(showId, seats);
  return (await redis.ownsAllSeats(keys.length, ...keys, String(ownerId))) === 1;
}

/** Returns the set of seat ids currently held by anyone for this show. */
export async function heldSeats(showId, allSeatIds) {
  if (!allSeatIds.length) return new Set();
  const keys = allSeatIds.map((s) => seatKey(String(showId), s));
  const values = await redis.mget(keys);
  const held = new Set();
  values.forEach((v, i) => {
    if (v) held.add(allSeatIds[i]);
  });
  return held;
}
