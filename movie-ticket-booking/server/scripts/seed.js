/**
 * Wipes the database and loads demo data: an admin, a normal user, films and upcoming shows.
 * Usage: npm run seed
 */
import { connectDB, disconnectDB } from '../src/config/db.js';
import { redis } from '../src/config/redis.js';
import { resetDemoData } from '../src/seed/demoData.js';

async function main() {
  await connectDB();
  const { movies, shows } = await resetDemoData({ adminPassword: process.env.ADMIN_PASSWORD || 'admin123' });

  const stale = await redis.keys('seatlock:*');
  if (stale.length) await redis.del(...stale);

  console.log('Seeded:');
  console.log(`  admin@example.com / ${process.env.ADMIN_PASSWORD || 'admin123'} (admin)`);
  console.log('  user@example.com  / user123');
  console.log(`  ${movies} movies, ${shows} shows`);
  await disconnectDB();
  await redis.quit();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
