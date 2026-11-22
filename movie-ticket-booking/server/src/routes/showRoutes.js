import { Router } from 'express';
import { z } from 'zod';
import { Show } from '../models/Show.js';
import { Movie } from '../models/Movie.js';
import { asyncHandler, AppError } from '../utils/AppError.js';
import { validate } from '../middleware/validate.js';
import { protect, requireRole } from '../middleware/auth.js';
import { heldSeats } from '../services/seatLockService.js';

const router = Router();

const showSchema = z.object({
  movie: z.string().length(24),
  screen: z.string().min(1).max(30),
  startsAt: z.coerce.date(),
  rows: z.number().int().min(1).max(26),
  seatsPerRow: z.number().int().min(1).max(40),
  pricePerSeat: z.number().nonnegative(),
});

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const show = await Show.findById(req.params.id).populate('movie').select('-bookedSeats');
    if (!show) throw new AppError(404, 'Show not found');
    res.json({ show });
  })
);

/**
 * GET /api/shows/:id/seats
 * Seat map with each seat marked available / held / booked.
 * "booked" comes from MongoDB, "held" from Redis.
 */
router.get(
  '/:id/seats',
  asyncHandler(async (req, res) => {
    const show = await Show.findById(req.params.id);
    if (!show) throw new AppError(404, 'Show not found');

    const all = show.allSeatIds();
    const booked = new Set(show.bookedSeats);
    const held = await heldSeats(show._id, all);

    const seats = all.map((id) => ({
      id,
      status: booked.has(id) ? 'booked' : held.has(id) ? 'held' : 'available',
    }));

    res.json({
      showId: show._id,
      rows: show.rows,
      seatsPerRow: show.seatsPerRow,
      pricePerSeat: show.pricePerSeat,
      seats,
    });
  })
);

router.post(
  '/',
  protect,
  requireRole('admin'),
  validate(showSchema),
  asyncHandler(async (req, res) => {
    const movie = await Movie.exists({ _id: req.body.movie });
    if (!movie) throw new AppError(404, 'Movie not found');
    const show = await Show.create(req.body);
    res.status(201).json({ show });
  })
);

export default router;
