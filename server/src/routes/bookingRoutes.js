import { Router } from 'express';
import { z } from 'zod';
import QRCode from 'qrcode';
import { Booking, BOOKING_STATUS } from '../models/Booking.js';
import { asyncHandler, AppError } from '../utils/AppError.js';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import { holdLimiter } from '../middleware/rateLimit.js';
import { holdSeats, cancelHold } from '../services/bookingService.js';

const router = Router();
router.use(protect);

const holdSchema = z.object({
  showId: z.string().length(24),
  seats: z.array(z.string().min(2).max(3)).min(1).max(10),
});

// POST /api/bookings/hold  -> lock seats and create a PENDING booking
router.post(
  '/hold',
  holdLimiter,
  validate(holdSchema),
  asyncHandler(async (req, res) => {
    const booking = await holdSeats(req.user.id, req.body.showId, req.body.seats);
    res.status(201).json({
      booking,
      // What a real gateway's "create order" call would return to the frontend.
      payment: { orderId: booking.paymentOrderId, amount: booking.amount, currency: 'INR' },
    });
  })
);

router.get(
  '/my',
  asyncHandler(async (req, res) => {
    const bookings = await Booking.find({ user: req.user.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate({ path: 'show', select: 'startsAt screen movie', populate: { path: 'movie', select: 'title' } });
    res.json({ bookings });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const booking = await Booking.findOne({ _id: req.params.id, user: req.user.id }).populate({
      path: 'show',
      select: 'startsAt screen movie pricePerSeat',
      populate: { path: 'movie', select: 'title' },
    });
    if (!booking) throw new AppError(404, 'Booking not found');
    res.json({ booking });
  })
);

// GET /api/bookings/:id/ticket  -> QR code for a confirmed booking
router.get(
  '/:id/ticket',
  asyncHandler(async (req, res) => {
    const booking = await Booking.findOne({ _id: req.params.id, user: req.user.id });
    if (!booking) throw new AppError(404, 'Booking not found');
    if (booking.status !== BOOKING_STATUS.CONFIRMED) throw new AppError(400, 'Ticket is available only after payment');
    const qr = await QRCode.toDataURL(`${booking.ticketCode}|${booking._id}|${booking.seats.join(',')}`);
    res.json({ ticketCode: booking.ticketCode, seats: booking.seats, qr });
  })
);

// DELETE /api/bookings/:id  -> user leaves checkout, release seats now
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const booking = await cancelHold(req.user.id, req.params.id);
    res.json({ booking });
  })
);

export default router;
