import { Worker } from 'bullmq';
import QRCode from 'qrcode';
import { connectDB, disconnectDB } from '../config/db.js';
import { createQueueConnection } from '../config/redis.js';
import { BOOKING_QUEUE, JOBS } from '../queues/bookingQueue.js';
import { Booking, BOOKING_STATUS } from '../models/Booking.js';
import '../models/Show.js';
import '../models/Movie.js';
import '../models/User.js';
import { expireBooking } from '../services/bookingService.js';
import { sendTicketEmail } from '../services/emailService.js';

/**
 * Background worker. Runs as its own process (npm run worker) so slow tasks never
 * block API requests, and so it can be scaled separately.
 */

async function processSendTicket(bookingId) {
  const booking = await Booking.findById(bookingId)
    .populate('user', 'name email')
    .populate({ path: 'show', populate: { path: 'movie', select: 'title' } });

  if (!booking || booking.status !== BOOKING_STATUS.CONFIRMED) return { skipped: true };

  const qrPng = await QRCode.toBuffer(`${booking.ticketCode}|${booking._id}|${booking.seats.join(',')}`);
  await sendTicketEmail({
    to: booking.user.email,
    name: booking.user.name,
    movieTitle: booking.show.movie.title,
    startsAt: booking.show.startsAt,
    screen: booking.show.screen,
    seats: booking.seats,
    ticketCode: booking.ticketCode,
    qrPng,
  });
  return { sent: true };
}

async function main() {
  await connectDB();

  const worker = new Worker(
    BOOKING_QUEUE,
    async (job) => {
      switch (job.name) {
        case JOBS.EXPIRE_BOOKING:
          return { expired: await expireBooking(job.data.bookingId) };
        case JOBS.SEND_TICKET:
          return processSendTicket(job.data.bookingId);
        default:
          throw new Error(`Unknown job: ${job.name}`);
      }
    },
    { connection: createQueueConnection(), concurrency: 5 }
  );

  worker.on('completed', (job, result) => console.log(`[worker] ${job.name} ${job.id} done`, result));
  worker.on('failed', (job, err) => console.error(`[worker] ${job?.name} ${job?.id} failed: ${err.message}`));
  console.log('[worker] waiting for jobs');

  const shutdown = async () => {
    await worker.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[worker] failed to start', err);
  process.exit(1);
});
