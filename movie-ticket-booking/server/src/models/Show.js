import mongoose from 'mongoose';

/**
 * A single screening of a movie. Seats are identified as "<row><number>", e.g. "A1", "C12".
 *
 * `bookedSeats` is the source of truth for permanently sold seats. Temporary holds
 * live only in Redis (with an expiry), so they disappear on their own if a user
 * abandons checkout.
 */
const showSchema = new mongoose.Schema(
  {
    movie: { type: mongoose.Schema.Types.ObjectId, ref: 'Movie', required: true },
    screen: { type: String, required: true },
    startsAt: { type: Date, required: true },
    rows: { type: Number, required: true, min: 1, max: 26 },
    seatsPerRow: { type: Number, required: true, min: 1, max: 40 },
    pricePerSeat: { type: Number, required: true, min: 0 },
    bookedSeats: { type: [String], default: [] },
  },
  { timestamps: true }
);

showSchema.index({ movie: 1, startsAt: 1 });

showSchema.methods.allSeatIds = function allSeatIds() {
  const ids = [];
  for (let r = 0; r < this.rows; r += 1) {
    const rowLetter = String.fromCharCode(65 + r);
    for (let n = 1; n <= this.seatsPerRow; n += 1) ids.push(`${rowLetter}${n}`);
  }
  return ids;
};

showSchema.methods.isValidSeat = function isValidSeat(seatId) {
  const match = /^([A-Z])(\d{1,2})$/.exec(seatId);
  if (!match) return false;
  const row = match[1].charCodeAt(0) - 65;
  const num = Number(match[2]);
  return row < this.rows && num >= 1 && num <= this.seatsPerRow;
};

export const Show = mongoose.model('Show', showSchema);
