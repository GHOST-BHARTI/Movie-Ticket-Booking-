import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Show } from '../models/Show.js';
import { Booking, BOOKING_STATUS } from '../models/Booking.js';
import { ProcessedEvent } from '../models/ProcessedEvent.js';
import { AppError } from '../utils/AppError.js';
import { lockSeats, releaseSeats } from './seatLockService.js';
import { scheduleExpiry, enqueueTicket } from '../queues/bookingQueue.js';
import { publishSeatChange } from '../realtime/seatEvents.js';

const MAX_SEATS_PER_BOOKING = 10;

/**
 * Step 1 of checkout: hold seats for a few minutes while the user pays.
 *
 * Holding is done in Redis, not MongoDB, because it is temporary and very
 * contended (many users clicking the same seats at once). Redis gives an atomic
 * all-or-nothing lock plus automatic expiry.
 */
export async function holdSeats(userId, showId, requestedSeats) {
  const seats = [...new Set(requestedSeats.map((s) => s.trim().toUpperCase()))];
  if (seats.length === 0) throw new AppError(400, 'Select at least one seat');
  if (seats.length > MAX_SEATS_PER_BOOKING) {
    throw new AppError(400, `You can book at most ${MAX_SEATS_PER_BOOKING} seats at once`);
  }

  const show = await Show.findById(showId);
  if (!show) throw new AppError(404, 'Show not found');
  if (show.startsAt <= new Date()) throw new AppError(400, 'This show has already started');

  const invalid = seats.filter((s) => !show.isValidSeat(s));
  if (invalid.length) throw new AppError(400, 'Invalid seat ids', { seats: invalid });

  const alreadyBooked = seats.filter((s) => show.bookedSeats.includes(s));
  if (alreadyBooked.length) throw new AppError(409, 'Some seats are already booked', { seats: alreadyBooked });

  // If the user is re-selecting seats for the same show, drop their previous hold first.
  const previous = await Booking.find({ user: userId, show: show._id, status: BOOKING_STATUS.PENDING });
  for (const old of previous) {
    old.status = BOOKING_STATUS.EXPIRED;
    await old.save();
    await releaseSeats(show._id, old.seats, userId);
  }

  const ttlMs = env.seatHoldMinutes * 60 * 1000;
  const lock = await lockSeats(show._id, seats, userId, ttlMs);
  if (!lock.ok) {
    throw new AppError(409, 'Some seats were just taken by someone else', { seats: lock.conflicts });
  }

  try {
    const booking = await Booking.create({
      user: userId,
      show: show._id,
      seats,
      amount: seats.length * show.pricePerSeat,
      status: BOOKING_STATUS.PENDING,
      paymentOrderId: `order_${crypto.randomBytes(10).toString('hex')}`,
      expiresAt: new Date(Date.now() + ttlMs),
    });
    await scheduleExpiry(booking._id, ttlMs);
    await publishSeatChange(show._id, 'held');
    return booking;
  } catch (err) {
    // Never leave seats locked if we failed to record the booking.
    await releaseSeats(show._id, seats, userId);
    throw err;
  }
}

export async function cancelHold(userId, bookingId) {
  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, user: userId, status: BOOKING_STATUS.PENDING },
    { status: BOOKING_STATUS.EXPIRED },
    { new: true }
  );
  if (!booking) throw new AppError(404, 'No active hold found for this booking');
  await releaseSeats(booking.show, booking.seats, userId);
  await publishSeatChange(booking.show, 'released');
  return booking;
}

/** Called by the delayed BullMQ job when the hold window ends. */
export async function expireBooking(bookingId) {
  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, status: BOOKING_STATUS.PENDING },
    { status: BOOKING_STATUS.EXPIRED },
    { new: true }
  );
  if (!booking) return false; // already paid, failed or cancelled
  // The Redis keys have usually expired already; this just makes sure.
  await releaseSeats(booking.show, booking.seats, booking.user);
  await publishSeatChange(booking.show, 'expired');
  return true;
}

/**
 * Step 2 of checkout: the payment provider tells us (via webhook) whether payment
 * succeeded. This must be safe to run twice, because providers retry webhooks.
 *
 * Everything below runs in ONE MongoDB transaction:
 *   1. record the event id (unique index -> a duplicate delivery fails here)
 *   2. load the booking
 *   3. write seats into Show.bookedSeats, but only if none of them are already
 *      there (the `$nin` filter is the final guard against double-booking)
 *   4. update the booking status
 * Either all of it is saved, or none of it is.
 *
 * @returns {{ status: 'duplicate' | 'ignored' | 'confirmed' | 'failed' | 'refund_required', bookingId?: string }}
 */
export async function handlePaymentEvent(event) {
  const { id: eventId, type, data } = event;
  const session = await mongoose.startSession();
  let outcome;
  let booking;

  try {
    await session.withTransaction(async () => {
      // withTransaction may retry this callback on transient errors, so reset state each time.
      outcome = undefined;
      booking = undefined;

      await ProcessedEvent.create([{ eventId, type }], { session });

      booking = await Booking.findOne({ paymentOrderId: data.orderId }).session(session);
      if (!booking) {
        outcome = { status: 'ignored', reason: 'unknown order' };
        return;
      }

      // A late payment for an expired hold is still accepted if the seats are free.
      const actionable = [BOOKING_STATUS.PENDING, BOOKING_STATUS.EXPIRED].includes(booking.status);
      if (!actionable) {
        outcome = { status: 'ignored', reason: `booking already ${booking.status}` };
        return;
      }

      if (type === 'payment.failed') {
        booking.status = BOOKING_STATUS.FAILED;
        await booking.save({ session });
        outcome = { status: 'failed' };
        return;
      }

      if (type !== 'payment.captured') {
        outcome = { status: 'ignored', reason: `unhandled event type ${type}` };
        return;
      }

      const result = await Show.updateOne(
        { _id: booking.show, bookedSeats: { $nin: booking.seats } },
        { $addToSet: { bookedSeats: { $each: booking.seats } } },
        { session }
      );

      if (result.modifiedCount === 1) {
        booking.status = BOOKING_STATUS.CONFIRMED;
        booking.confirmedAt = new Date();
        booking.ticketCode = `TKT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        outcome = { status: 'confirmed' };
      } else {
        // Paid, but someone else got the seats (only possible if the hold expired first).
        booking.status = BOOKING_STATUS.REFUND_REQUIRED;
        outcome = { status: 'refund_required' };
      }
      await booking.save({ session });
    });
  } catch (err) {
    if (err?.code === 11000 && err?.keyPattern?.eventId) {
      return { status: 'duplicate' };
    }
    throw err;
  } finally {
    await session.endSession();
  }

  // Side effects happen only after the transaction has committed.
  if (booking && ['confirmed', 'failed', 'refund_required'].includes(outcome.status)) {
    await releaseSeats(booking.show, booking.seats, booking.user);
    await publishSeatChange(booking.show, outcome.status);
  }
  if (outcome.status === 'confirmed') {
    await enqueueTicket(booking._id);
  }

  return { ...outcome, bookingId: booking ? String(booking._id) : undefined };
}
