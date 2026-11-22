import 'dotenv/config';

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const flag = (name, fallback = false) => {
  const v = process.env[name];
  if (v === undefined || v === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
};

const isProduction = (process.env.NODE_ENV || 'development') === 'production';

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: required('MONGO_URI', 'mongodb://localhost:27017/movie_booking?directConnection=true'),
  redisUrl: required('REDIS_URL', 'redis://localhost:6379'),
  jwtSecret: required('JWT_SECRET', isProduction ? undefined : 'dev-secret'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  webhookSecret: required('WEBHOOK_SECRET', isProduction ? undefined : 'dev-webhook-secret'),
  seatHoldMinutes: Number(process.env.SEAT_HOLD_MINUTES || 10),
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || 'Movie Booking <no-reply@example.com>',
  },
  // One or more frontend origins, comma-separated (e.g. the deployed site and localhost).
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),

  // Run the BullMQ worker inside the API process. Useful on hosts where a separate
  // worker process costs extra; locally you can still run `npm run worker`.
  runWorkerInApi: flag('RUN_WORKER'),
  // Expose the simulated payment gateway (/api/dev/simulate-payment). On by default
  // in development; switch on in a public demo, never with a real gateway.
  enableTestPayments: flag('ENABLE_TEST_PAYMENTS', !isProduction),
  // Create demo films and keep upcoming shows topped up so a demo never goes empty.
  autoSeed: flag('AUTO_SEED'),
  // Only create the admin account when a password is provided.
  adminPassword: process.env.ADMIN_PASSWORD || '',
};

export const isProd = isProduction;
