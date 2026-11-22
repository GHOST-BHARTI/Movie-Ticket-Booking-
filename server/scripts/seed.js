/**
 * Seeds an admin, a normal user, a few movies and upcoming shows.
 * Usage: npm run seed
 */
import { connectDB, disconnectDB } from '../src/config/db.js';
import { redis } from '../src/config/redis.js';
import { User } from '../src/models/User.js';
import { Movie } from '../src/models/Movie.js';
import { Show } from '../src/models/Show.js';
import { Booking } from '../src/models/Booking.js';
import { ProcessedEvent } from '../src/models/ProcessedEvent.js';

const movies = [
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

function at(daysFromNow, hour) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, 0, 0, 0);
  return d;
}

async function main() {
  await connectDB();
  await Promise.all([
    User.deleteMany({}),
    Movie.deleteMany({}),
    Show.deleteMany({}),
    Booking.deleteMany({}),
    ProcessedEvent.deleteMany({}),
  ]);
  // Make sure collections and indexes exist before any transaction uses them.
  await Promise.all([User, Movie, Show, Booking, ProcessedEvent].map((m) => m.createCollection().then(() => m.syncIndexes())));

  await User.create({ name: 'Admin', email: 'admin@example.com', password: 'admin123', role: 'admin' });
  await User.create({ name: 'Test User', email: 'user@example.com', password: 'user123' });

  const created = await Movie.insertMany(movies);
  const shows = [];
  const slots = [
    { day: 0, hour: 21, screen: 'Audi 1' },
    { day: 1, hour: 13, screen: 'Audi 2' },
    { day: 1, hour: 18, screen: 'Audi 1' },
    { day: 2, hour: 21, screen: 'Audi 3' },
  ];
  created.forEach((movie, i) => {
    slots.forEach((slot, j) => {
      // Spread films across slots so not every film plays at the same time.
      if ((i + j) % 4 === 3) return;
      shows.push({
        movie: movie._id,
        screen: slot.screen,
        startsAt: at(slot.day, slot.hour + (i % 2)),
        rows: slot.screen === 'Audi 1' ? 10 : 8,
        seatsPerRow: slot.screen === 'Audi 1' ? 16 : 12,
        pricePerSeat: slot.hour >= 18 ? 280 : 200,
      });
    });
  });
  await Show.insertMany(shows);

  const stale = await redis.keys('seatlock:*');
  if (stale.length) await redis.del(...stale);

  console.log('Seeded:');
  console.log('  admin@example.com / admin123 (admin)');
  console.log('  user@example.com  / user123');
  console.log(`  ${created.length} movies, ${shows.length} shows`);
  await disconnectDB();
  await redis.quit();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
