# Movie Ticket Booking System

A movie ticket booking system built to handle the hard part of ticketing: **many people trying to book the same seat at the same moment**. Built with Node.js, Express, MongoDB, Redis, BullMQ and Socket.io, with a React frontend where seats update live.

## Highlights

- **No double-booking under concurrency.** Seats are held with Redis locks that are set atomically (Lua script, all-or-nothing) and expire automatically after 10 minutes if the user does not pay.
- **Exactly-once payment handling.** Payment webhooks are verified with an HMAC signature and processed inside a MongoDB transaction together with an idempotency record, so duplicate or retried webhooks never create a second booking.
- **Final safety net in the database.** Seats are written to the show only with a conditional update (`bookedSeats: { $nin: seats }`), so even if a lock expired, two bookings can never own one seat.
- **Live seat map.** When anyone holds, buys or releases a seat, every browser viewing that show updates instantly over Socket.io. Changes are broadcast through Redis pub/sub, so they reach users on any API instance, including changes made by the background worker.
- **Background jobs.** Hold expiry, QR-code ticket generation and confirmation emails run in a BullMQ worker, outside the request path.
- **Proof it works.** `npm run test:concurrency` fires 100 simultaneous requests for one seat and 10 simultaneous duplicate webhooks, and checks that exactly one of each succeeds.

## Architecture

```
React client ──HTTP──> Express API ──> MongoDB (users, movies, shows, bookings, processed events)
     ▲                    │   ▲
     │ Socket.io          │   └── payment gateway webhook (signed, HMAC-SHA256)
     └── seats:changed ───┤
                          ├──> Redis: seat locks   seatlock:<showId>:<seat> -> userId  (TTL 10 min)
                          ├──> Redis pub/sub "seat-events" <── API and worker publish, every API instance subscribes
                          └──> Redis: BullMQ queue ──> Worker: expire holds, send QR tickets by email
```

### Booking flow

1. **Hold** – `POST /api/bookings/hold` with seats. A Lua script checks every seat key and sets all of them only if none is held by someone else. A `PENDING` booking is created and a delayed job is scheduled to expire it.
2. **Pay** – the frontend opens the gateway checkout (simulated in dev). The gateway calls `POST /api/webhooks/payment`.
3. **Confirm** – in one MongoDB transaction: insert the event id (unique index), load the booking, add seats to the show only if none are already sold, mark the booking `CONFIRMED`. Then release the Redis locks and enqueue the ticket email.
4. **Expire** – if no payment arrives, the Redis keys expire on their own and the delayed job marks the booking `EXPIRED`.

## Tech stack

Node.js, Express, MongoDB (Mongoose, transactions), Redis (ioredis, Lua, pub/sub), BullMQ, Socket.io, JWT, Zod, express-rate-limit, Helmet, Nodemailer, QRCode, Docker Compose, React 18 + React Router + Vite.

## Live deployment

The project deploys for free on Render (API, Redis, frontend) with MongoDB Atlas. Step-by-step instructions are in [DEPLOY.md](DEPLOY.md).

## Getting started

Requirements: Node.js 20+, Docker.

```bash
# 1. Start MongoDB (replica set) and Redis
docker compose up -d mongo redis

# 2. Backend
cd server
cp .env.example .env
npm install
npm run seed          # admin@example.com / admin123, user@example.com / user123
npm run dev           # API on http://localhost:5000

# 3. Worker (new terminal)
cd server
npm run worker

# 4. Frontend (new terminal)
cd client
npm install
npm run dev           # http://localhost:5173
```

Or run the whole backend in Docker: `docker compose up --build` (create `server/.env` first).

### Run the concurrency test

With the API running:

```bash
cd server
npm run test:concurrency          # 100 users, 10 duplicate webhooks
node scripts/concurrencyTest.js 300 25
```

Expected output:

```
Phase 1: 100 users request seat A1 at the same time...
  succeeded: 1   rejected (409): 99   other: 0
  PASS: exactly one user got the seat

Phase 2: same payment webhook delivered 10 times at once...
  results: { confirmed: 1, duplicate: 9 }
  PASS: payment applied exactly once
```

## API

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/register` | – | Create account |
| POST | `/api/auth/login` | – | Get JWT |
| GET | `/api/auth/me` | user | Current user |
| GET | `/api/movies?page=&limit=&q=` | – | List / search movies |
| GET | `/api/movies/:id` | – | Movie with upcoming shows |
| POST | `/api/movies` | admin | Create movie |
| POST | `/api/shows` | admin | Create show |
| GET | `/api/shows/:id/seats` | – | Seat map: available / held / booked |
| POST | `/api/bookings/hold` | user | Hold seats, returns booking + payment order |
| GET | `/api/bookings/my` | user | My bookings |
| GET | `/api/bookings/:id` | user | One booking |
| GET | `/api/bookings/:id/ticket` | user | QR ticket (confirmed only) |
| DELETE | `/api/bookings/:id` | user | Cancel hold, release seats |
| POST | `/api/webhooks/payment` | signature | Payment gateway webhook |
| POST | `/api/dev/simulate-payment/:id` | user, dev only | Acts as the gateway: sends a signed webhook (`{ "outcome": "success", "duplicate": true }`) |
| GET | `/api/health` | – | MongoDB and Redis status |

## Project structure

```
server/
  src/
    config/        env, MongoDB, Redis connections
    models/        User, Movie, Show, Booking, ProcessedEvent
    services/      seatLockService (Redis + Lua), bookingService (hold / confirm / expire),
                   paymentService (HMAC signatures), emailService
    queues/        BullMQ queue and job helpers
    workers/       ticketWorker (expire holds, send tickets)
    routes/        auth, movies, shows, bookings, webhooks, dev
    realtime/      Socket.io server and Redis pub/sub seat events
    middleware/    JWT auth, roles, Zod validation, rate limits, error handler
  scripts/         seed.js, concurrencyTest.js
client/
  src/
    pages/         Home, MovieDetails, SeatSelection, Checkout, MyBookings, Login
    components/    SeatMap, TicketStub, Poster, Navbar, ProtectedRoute
    context/       Auth and toast providers
    lib/           socket connection, formatting helpers
docker-compose.yml
```

## Design decisions

- **Why Redis for holds and not MongoDB?** Holds are temporary and extremely contended. Redis is in-memory, single-threaded per command and supports key expiry, so a lock is one fast atomic operation and cleans itself up.
- **Why a Lua script?** Checking several seats and then setting them is two steps. Inside a Lua script Redis runs both with nothing in between, so there is no race window.
- **Why also check in MongoDB?** A lock can expire while a slow payment is still in progress. The conditional `$nin` update in the transaction makes the database the final authority.
- **Why store processed event ids?** Gateways deliver webhooks "at least once". Inserting the event id with a unique index inside the same transaction turns that into "effectively exactly once".
- **Why Redis pub/sub for live updates?** Seats change in more than one process (the API and the worker), and there can be several API instances. Publishing to one Redis channel that every API instance subscribes to means every connected browser hears about every change, wherever it happened.
- **Why a separate worker?** Emails and image generation are slow and can fail. Running them in a queue keeps the API fast and gives automatic retries with backoff.

## Possible improvements

- Real gateway integration (Razorpay/PayPal) and automatic refunds for `REFUND_REQUIRED`
- Redis Cluster / Redlock for multi-node Redis
- Integration tests with Jest and Supertest
