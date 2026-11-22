import 'dotenv/config';

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: required('MONGO_URI', 'mongodb://localhost:27017/movie_booking?directConnection=true'),
  redisUrl: required('REDIS_URL', 'redis://localhost:6379'),
  jwtSecret: required('JWT_SECRET', process.env.NODE_ENV === 'production' ? undefined : 'dev-secret'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  webhookSecret: required('WEBHOOK_SECRET', process.env.NODE_ENV === 'production' ? undefined : 'dev-webhook-secret'),
  seatHoldMinutes: Number(process.env.SEAT_HOLD_MINUTES || 10),
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || 'Movie Booking <no-reply@example.com>',
  },
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
};

export const isProd = env.nodeEnv === 'production';
