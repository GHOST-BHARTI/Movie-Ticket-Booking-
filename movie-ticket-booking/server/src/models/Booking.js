import mongoose from 'mongoose';

export const BOOKING_STATUS = {
  PENDING: 'PENDING', // seats held in Redis, waiting for payment
  CONFIRMED: 'CONFIRMED', // paid and seats written to Show.bookedSeats
  EXPIRED: 'EXPIRED', // hold timed out before payment
  FAILED: 'FAILED', // payment failed
  REFUND_REQUIRED: 'REFUND_REQUIRED', // paid, but seats were no longer available (should be rare)
};

const bookingSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    show: { type: mongoose.Schema.Types.ObjectId, ref: 'Show', required: true },
    seats: { type: [String], required: true },
    amount: { type: Number, required: true },
    status: { type: String, enum: Object.values(BOOKING_STATUS), default: BOOKING_STATUS.PENDING },
    paymentOrderId: { type: String, index: true, sparse: true },
    expiresAt: { type: Date, required: true },
    confirmedAt: { type: Date },
    ticketCode: { type: String },
  },
  { timestamps: true }
);

bookingSchema.index({ user: 1, createdAt: -1 });

export const Booking = mongoose.model('Booking', bookingSchema);
