import { Worker } from 'bullmq';
import QRCode from 'qrcode';
import { pathToFileURL } from 'node:url';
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
 * Background worker: expires unpaid holds and emails QR tickets.
 *
 * Normally runs as its own process (`npm run worker`) so slow tasks never block API
 * requests and it can be scaled separately. With RUN_WORKER=true the API starts it
 * in-process instead, which is handy on free hosting where extra processes cost money.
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

/** Starts consuming jobs. Assumes MongoDB is already connected. */
export function startWorker() {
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
  return worker;
}

// Run standalone only when this file is executed directly (npm run worker).
const runDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (runDirectly) {
  (async () => {
    await connectDB();
    const worker = startWorker();
    const shutdown = async () => {
      await worker.close();
      await disconnectDB();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  })().catch((err) => {
    console.error('[worker] failed to start', err);
    process.exit(1);
  });
}
