import mongoose from 'mongoose';

const movieSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    durationMinutes: { type: Number, required: true, min: 1 },
    language: { type: String, default: 'Hindi' },
    certificate: { type: String, enum: ['U', 'UA', 'A'], default: 'UA' },
    genres: [{ type: String }],
    posterUrl: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Movie = mongoose.model('Movie', movieSchema);
