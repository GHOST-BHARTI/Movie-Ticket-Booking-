import mongoose from 'mongoose';

/**
 * Stores the id of every payment webhook we have handled.
 * The unique index on `eventId` is what makes webhook handling idempotent:
 * a duplicate delivery fails the insert and is ignored.
 */
const processedEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true },
    type: { type: String, required: true },
    receivedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const ProcessedEvent = mongoose.model('ProcessedEvent', processedEventSchema);
