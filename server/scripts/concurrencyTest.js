/**
 * Concurrency test: proves the system never double-books a seat.
 *
 * Phase 1 - N different users try to hold the SAME seat at the same instant.
 *           Expected: exactly 1 success, N-1 rejected with 409.
 * Phase 2 - The winner's payment webhook is delivered M times at the same instant
 *           (gateways retry). Expected: exactly 1 "confirmed", the rest "duplicate",
 *           and the seat appears once in the show's bookedSeats.
 *
 * Requires the API to be running (npm run dev). Usage:
 *   npm run test:concurrency            # 100 users, 10 webhook deliveries
 *   node scripts/concurrencyTest.js 200 20
 */
import { connectDB, disconnectDB } from '../src/config/db.js';
import { redis } from '../src/config/redis.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { Movie } from '../src/models/Movie.js';
import { Show } from '../src/models/Show.js';
import { Booking } from '../src/models/Booking.js';
import { signToken } from '../src/middleware/auth.js';
import { signPayload } from '../src/services/paymentService.js';

const USERS = Number(process.argv[2] || 100);
const DELIVERIES = Number(process.argv[3] || 10);
const BASE = `http://127.0.0.1:${env.port}`;
const SEAT = 'A1';

async function ensureUsers(n) {
  const users = [];
  for (let i = 0; i < n; i += 1) {
    const email = `loadtest${i}@example.com`;
    let u = await User.findOne({ email });
    if (!u) u = await User.create({ name: `Load Tester ${i}`, email, password: 'loadtest123' });
    users.push(u);
  }
  return users;
}

async function main() {
  await connectDB();

  const health = await fetch(`${BASE}/api/health`).catch(() => null);
  if (!health || !health.ok) throw new Error(`API is not reachable at ${BASE}. Start it with "npm run dev".`);

  const movie =
    (await Movie.findOne({ title: 'Concurrency Test Movie' })) ||
    (await Movie.create({ title: 'Concurrency Test Movie', durationMinutes: 100 }));
  const show = await Show.create({
    movie: movie._id,
    screen: 'Test Screen',
    startsAt: new Date(Date.now() + 24 * 3600 * 1000),
    rows: 5,
    seatsPerRow: 10,
    pricePerSeat: 100,
  });

  const users = await ensureUsers(USERS);
  const tokens = users.map((u) => signToken(u));

  // ---------- Phase 1 ----------
  console.log(`\nPhase 1: ${USERS} users request seat ${SEAT} at the same time...`);
  const started = performance.now();
  const results = await Promise.all(
    tokens.map((token) =>
      fetch(`${BASE}/api/bookings/hold`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ showId: String(show._id), seats: [SEAT] }),
      }).then(async (r) => ({ status: r.status, body: await r.json() }))
    )
  );
  const ms = Math.round(performance.now() - started);

  const wins = results.filter((r) => r.status === 201);
  const conflicts = results.filter((r) => r.status === 409);
  const other = results.filter((r) => r.status !== 201 && r.status !== 409);
  console.log(`  succeeded: ${wins.length}   rejected (409): ${conflicts.length}   other: ${other.length}   (${ms} ms)`);
  if (other.length) console.log('  sample unexpected response:', other[0]);

  const phase1Pass = wins.length === 1 && conflicts.length === USERS - 1;
  console.log(phase1Pass ? '  PASS: exactly one user got the seat' : '  FAIL');

  // ---------- Phase 2 ----------
  let phase2Pass = false;
  if (wins.length === 1) {
    const booking = wins[0].body.booking;
    const event = {
      id: `evt_loadtest_${Date.now()}`,
      type: 'payment.captured',
      data: { orderId: booking.paymentOrderId, amount: booking.amount, currency: 'INR' },
    };
    const raw = JSON.stringify(event);
    const sig = signPayload(raw);

    console.log(`\nPhase 2: same payment webhook delivered ${DELIVERIES} times at once...`);
    const deliveries = await Promise.all(
      Array.from({ length: DELIVERIES }, () =>
        fetch(`${BASE}/api/webhooks/payment`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-signature': sig },
          body: raw,
        }).then((r) => r.json())
      )
    );
    const counts = deliveries.reduce((acc, d) => ({ ...acc, [d.status]: (acc[d.status] || 0) + 1 }), {});
    console.log('  results:', counts);

    const freshShow = await Show.findById(show._id);
    const seatCount = freshShow.bookedSeats.filter((s) => s === SEAT).length;
    const finalBooking = await Booking.findById(booking._id);
    console.log(`  booking status: ${finalBooking.status}   times ${SEAT} appears in bookedSeats: ${seatCount}`);

    phase2Pass = counts.confirmed === 1 && seatCount === 1 && finalBooking.status === 'CONFIRMED';
    console.log(phase2Pass ? '  PASS: payment applied exactly once' : '  FAIL');
  }

  console.log(`\nOverall: ${phase1Pass && phase2Pass ? 'PASS' : 'FAIL'}\n`);
  await disconnectDB();
  await redis.quit();
  process.exit(phase1Pass && phase2Pass ? 0 : 1);
}

main().catch(async (err) => {
  console.error(err.message || err);
  process.exit(1);
});
