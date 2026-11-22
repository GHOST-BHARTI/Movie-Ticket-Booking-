import { Router } from 'express';
import { z } from 'zod';
import { Movie } from '../models/Movie.js';
import { Show } from '../models/Show.js';
import { asyncHandler, AppError } from '../utils/AppError.js';
import { validate } from '../middleware/validate.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = Router();

const movieSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  durationMinutes: z.number().int().positive(),
  language: z.string().max(40).optional(),
  certificate: z.enum(['U', 'UA', 'A']).optional(),
  genres: z.array(z.string().max(30)).max(10).optional(),
  posterUrl: z.string().url().optional().or(z.literal('')),
});

// GET /api/movies?page=1&limit=10&q=jawan
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    // Escape regex special characters so user input is treated as plain text.
    const q = req.query.q ? String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
    const filter = q ? { title: { $regex: q, $options: 'i' } } : {};
    const [items, total] = await Promise.all([
      Movie.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Movie.countDocuments(filter),
    ]);
    res.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
  })
);

// GET /api/movies/:id  -> movie plus its upcoming shows
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const movie = await Movie.findById(req.params.id);
    if (!movie) throw new AppError(404, 'Movie not found');
    const shows = await Show.find({ movie: movie._id, startsAt: { $gt: new Date() } })
      .sort({ startsAt: 1 })
      .select('-bookedSeats');
    res.json({ movie, shows });
  })
);

router.post(
  '/',
  protect,
  requireRole('admin'),
  validate(movieSchema),
  asyncHandler(async (req, res) => {
    const movie = await Movie.create(req.body);
    res.status(201).json({ movie });
  })
);

export default router;
