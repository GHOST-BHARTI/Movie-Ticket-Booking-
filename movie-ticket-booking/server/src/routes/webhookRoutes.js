import express, { Router } from 'express';
import { asyncHandler } from '../utils/AppError.js';
import { verifySignature } from '../services/paymentService.js';
import { handlePaymentEvent } from '../services/bookingService.js';

const router = Router();

/**
 * POST /api/webhooks/payment
 *
 * The raw body is needed because the signature is computed over the exact bytes
 * the gateway sent; re-serialising parsed JSON could change them.
 *
 * We always reply 2xx for events we have seen or chosen to ignore, so the gateway
 * stops retrying. A 5xx (e.g. database down) makes the gateway retry later, which is
 * safe because handling is idempotent.
 */
router.post(
  '/payment',
  express.raw({ type: 'application/json', limit: '100kb' }),
  asyncHandler(async (req, res) => {
    const raw = req.body; // Buffer
    if (!verifySignature(raw, req.get('x-signature'))) {
      return res.status(401).json({ error: 'Invalid signature' });
    }

    let event;
    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Invalid JSON' });
    }
    if (!event?.id || !event?.type || !event?.data?.orderId) {
      return res.status(400).json({ error: 'Malformed event' });
    }

    const result = await handlePaymentEvent(event);
    console.log(`[webhook] ${event.type} ${event.id} -> ${result.status}`);
    return res.status(200).json({ received: true, ...result });
  })
);

export default router;
