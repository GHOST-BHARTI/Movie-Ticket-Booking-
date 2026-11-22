import { Queue } from 'bullmq';
import { createQueueConnection } from '../config/redis.js';

export const BOOKING_QUEUE = 'booking-jobs';

export const JOBS = {
  EXPIRE_BOOKING: 'expire-booking',
  SEND_TICKET: 'send-ticket',
};

export const bookingQueue = new Queue(BOOKING_QUEUE, {
  connection: createQueueConnection(),
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  },
});

/** Runs after the hold window and expires the booking if it is still unpaid. */
export function scheduleExpiry(bookingId, delayMs) {
  return bookingQueue.add(
    JOBS.EXPIRE_BOOKING,
    { bookingId: String(bookingId) },
    { delay: delayMs, jobId: `expire-${bookingId}` }
  );
}

/** Generates the QR ticket and emails it, outside the request/response cycle. */
export function enqueueTicket(bookingId) {
  // A fixed jobId means a retried webhook can never send the same ticket twice.
  return bookingQueue.add(JOBS.SEND_TICKET, { bookingId: String(bookingId) }, { jobId: `ticket-${bookingId}` });
}
