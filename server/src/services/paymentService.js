import crypto from 'node:crypto';
import { env } from '../config/env.js';

/**
 * A small stand-in for a real gateway (Razorpay / PayPal / Stripe all work the same way):
 * the gateway signs each webhook body with a shared secret using HMAC-SHA256, and we
 * recompute the signature to prove the request really came from the gateway.
 */

export function signPayload(rawBody) {
  return crypto.createHmac('sha256', env.webhookSecret).update(rawBody).digest('hex');
}

export function verifySignature(rawBody, signature) {
  if (!signature || typeof signature !== 'string') return false;
  const expected = Buffer.from(signPayload(rawBody), 'hex');
  const received = Buffer.from(signature, 'hex');
  // timingSafeEqual avoids leaking information through response timing.
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

export function buildPaymentEvent(booking, outcome) {
  return {
    id: `evt_${crypto.randomBytes(12).toString('hex')}`,
    type: outcome === 'success' ? 'payment.captured' : 'payment.failed',
    createdAt: new Date().toISOString(),
    data: {
      orderId: booking.paymentOrderId,
      amount: booking.amount,
      currency: 'INR',
    },
  };
}
