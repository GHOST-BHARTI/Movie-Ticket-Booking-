import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { Booking } from '../models/Booking.js';
import { asyncHandler, AppError } from '../utils/AppError.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { buildPaymentEvent, signPayload } from '../services/paymentService.js';

/**
 * Development-only routes. They play the role of the payment gateway so the whole
 * flow can be demoed without a real gateway account. Mounted only when
 * ENABLE_TEST_PAYMENTS is on (default: on in development, off in production).
 */
const router = Router();

const simulateSchema = z.object({
  outcome: z.enum(['success', 'failed']).default('success'),
  // Send the same webhook twice to demonstrate idempotency.
  duplicate: z.boolean().default(false),
});

router.post(
  '/simulate-payment/:bookingId',
  protect,
  validate(simulateSchema),
  asyncHandler(async (req, res) => {
    const booking = await Booking.findOne({ _id: req.params.bookingId, user: req.user.id });
    if (!booking) throw new AppError(404, 'Booking not found');

    const event = buildPaymentEvent(booking, req.body.outcome);
    const raw = JSON.stringify(event);
    const deliveries = req.body.duplicate ? 2 : 1;

    const responses = [];
    for (let i = 0; i < deliveries; i += 1) {
      // Real HTTP call to our own webhook, so signature verification is exercised too.
      const r = await fetch(`http://127.0.0.1:${env.port}/api/webhooks/payment`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-signature': signPayload(raw) },
        body: raw,
      });
      responses.push(await r.json());
    }

    res.json({ eventId: event.id, deliveries: responses });
  })
);

export default router;
