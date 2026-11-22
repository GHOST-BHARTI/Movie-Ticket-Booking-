import { User } from '../models/User.js';
import { Movie } from '../models/Movie.js';
import { Show } from '../models/Show.js';
import { Booking, BOOKING_STATUS } from '../models/Booking.js';
import { ProcessedEvent } from '../models/ProcessedEvent.js';

export const DEMO_USER = { name: 'Test User', email: 'user@example.com', password: 'user123' };

export const MOVIES = [
  {
    title: 'The Last Monsoon',
    durationMinutes: 142,
    language: 'Hindi',
    certificate: 'U',
    genres: ['Drama', 'Family'],
    description: 'Three generations of a Varanasi boatman family wait out one final, record-breaking monsoon before the ghats are redeveloped.',
  },
  {
    title: 'Orbit Zero',
    durationMinutes: 128,
    language: 'English',
    certificate: 'UA',
    genres: ['Sci-Fi', 'Thriller'],
    description: 'A two-person crew loses contact with Earth during a routine satellite repair and has eleven hours of oxygen to work out why.',
  },
  {
    title: 'Ganga Express',
    durationMinutes: 155,
    language: 'Hindi',
    certificate: 'UA',
    genres: ['Action'],
    description: 'An off-duty railway cop and a ticketless passenger are the only ones who notice the overnight express has been hijacked.',
  },
  {
    title: 'Paper Kites',
    durationMinutes: 117,
    language: 'Tamil',
    certificate: 'U',
    genres: ['Comedy', 'Drama'],
    description: 'Two rival kite-makers in Madurai are forced to share a stall for the festival season, and neither will give up the good corner.',
  },
  {
    title: 'Night Shift',
    durationMinutes: 134,
    language: 'Malayalam',
    certificate: 'A',
    genres: ['Crime', 'Mystery'],
    description: 'A hospital night nurse starts noticing the same patient admitted under a different name every Tuesday.',
  },
  {
    title: 'Hostel No. 7',
    durationMinutes: 121,
    language: 'Hindi',
    certificate: 'UA',
    genres: ['Comedy'],
    description: 'Final-year engineering students have one semester to save their crumbling hostel from being turned into a parking lot.',
  },
];

const SLOTS = [
  { day: 0, hour: 21, screen: 'Audi 1' },
  { day: 1, hour: 13, screen: 'Audi 2' },
  { day: 1, hour: 18, screen: 'Audi 1' },
  { day: 2, hour: 21, screen: 'Audi 3' },
];

// Show times are in Indian Standard Time (UTC+05:30), whatever timezone the server runs in.
const IST_OFFSET_MIN = 330;
function atIST(daysFromNow, hour) {
  const nowIST = new Date(Date.now() + IST_OFFSET_MIN * 60000);
  const d = new Date(Date.UTC(nowIST.getUTCFullYear(), nowIST.getUTCMonth(), nowIST.getUTCDate() + daysFromNow, hour, 0, 0));
  return new Date(d.getTime() - IST_OFFSET_MIN * 60000);
}

function showsFor(movie, index) {
  const soon = Date.now() + 60 * 60 * 1000; // skip slots starting within the hour
  const shows = [];
  SLOTS.forEach((slot, j) => {
    // Spread films across slots so not every film plays at the same time.
    if ((index + j) % 4 === 3) return;
    let startsAt = atIST(slot.day, slot.hour + (index % 2));
    if (startsAt.getTime() < soon) startsAt = atIST(slot.day + 3, slot.hour + (index % 2));
    shows.push({
      movie: movie._id,
      screen: slot.screen,
      startsAt,
      rows: slot.screen === 'Audi 1' ? 10 : 8,
      seatsPerRow: slot.screen === 'Audi 1' ? 16 : 12,
      pricePerSeat: slot.hour >= 18 ? 280 : 200,
    });
  });
  return shows;
}

async function ensureCollections() {
  // Collections and indexes must exist before any transaction writes to them.
  await Promise.all(
    [User, Movie, Show, Booking, ProcessedEvent].map((m) => m.createCollection().then(() => m.syncIndexes()))
  );
}

/**
 * Wipes everything and loads fresh demo data. Used by `npm run seed`.
 */
export async function resetDemoData({ adminPassword = 'admin123' } = {}) {
  await Promise.all([User, Movie, Show, Booking, ProcessedEvent].map((m) => m.deleteMany({})));
  await ensureCollections();
  if (adminPassword) await User.create({ name: 'Admin', email: 'admin@example.com', password: adminPassword, role: 'admin' });
  await User.create(DEMO_USER);
  const created = await Movie.insertMany(MOVIES);
  const shows = created.flatMap((m, i) => showsFor(m, i));
  await Show.insertMany(shows);
  return { movies: created.length, shows: shows.length };
}

/**
 * Safe to run on every start and on a timer: adds only what's missing.
 * - the demo user (and the admin, if ADMIN_PASSWORD is set)
 * - the demo films, if there are none
 * - a fresh set of shows for any film with nothing upcoming, so a hosted demo never runs dry
 */
export async function ensureDemoData({ adminPassword } = {}) {
  await ensureCollections();

  if (!(await User.exists({ email: DEMO_USER.email }))) await User.create(DEMO_USER);
  if (adminPassword && !(await User.exists({ email: 'admin@example.com' }))) {
    await User.create({ name: 'Admin', email: 'admin@example.com', password: adminPassword, role: 'admin' });
  }

  let movies = await Movie.find().sort({ createdAt: 1 });
  if (movies.length === 0) movies = await Movie.insertMany(MOVIES);

  let added = 0;
  for (const [i, movie] of movies.entries()) {
    const upcoming = await Show.exists({ movie: movie._id, startsAt: { $gt: new Date() } });
    if (!upcoming) {
      const shows = showsFor(movie, i);
      await Show.insertMany(shows);
      added += shows.length;
    }
  }
  return { movies: movies.length, showsAdded: added };
}

/**
 * Marks unpaid holds whose time ran out as EXPIRED. The delayed BullMQ job normally
 * does this; the sweep covers jobs lost when Redis restarts (e.g. an in-memory
 * Redis on a free host).
 */
export async function expireStaleHolds() {
  const result = await Booking.updateMany(
    { status: BOOKING_STATUS.PENDING, expiresAt: { $lt: new Date() } },
    { status: BOOKING_STATUS.EXPIRED }
  );
  return result.modifiedCount;
}
