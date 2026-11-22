# Deploying Talkies for free

The live setup uses three free services:

| Part | Service | Free plan notes |
|---|---|---|
| MongoDB | MongoDB Atlas, M0 cluster | Supports the transactions this app uses |
| API, worker, Socket.io | Render web service | Sleeps after 15 minutes idle; the first visit after that takes about a minute |
| Redis (seat locks, queue, live events) | Render Key Value | In memory only; a restart clears seat holds, which is fine for this app |
| React frontend | Render static site | Always on |

The background worker runs inside the API process (`RUN_WORKER=true`), because separate background workers aren't on Render's free plan.

Use the **same region** (Singapore is closest to India) for everything on Render.

---

## 1. MongoDB Atlas

1. Sign up at **mongodb.com/atlas** and create a project.
2. **Create a cluster** → choose **M0 (Free)** → provider AWS, region **Mumbai (ap-south-1)** → Create.
3. **Database Access** → Add new database user → username `talkies`, click **Autogenerate Secure Password**, copy the password somewhere safe → role "Read and write to any database" → Add user.
4. **Network Access** → Add IP Address → **Allow access from anywhere** (`0.0.0.0/0`) → Confirm.
   Render's free plan has no fixed IP address, so this is needed. The database is still protected by the username and password.
5. **Database** → your cluster → **Connect** → **Drivers** → copy the connection string. It looks like:
   ```
   mongodb+srv://talkies:<db_password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
   ```
6. Put your password in place of `<db_password>`, and add the database name `movie_booking` after `.net/`:
   ```
   mongodb+srv://talkies:YOUR_PASSWORD@cluster0.abcde.mongodb.net/movie_booking?retryWrites=true&w=majority&appName=Cluster0
   ```
   If the password contains `@`, `:`, `/`, `?` or `#`, generate a new one without them.

## 2. Render Key Value (Redis)

1. Sign up at **render.com** with your GitHub account.
2. **New +** → **Key Value**.
3. Name `talkies-redis`, region **Singapore**, plan **Free**.
4. **Maxmemory Policy** → choose **noeviction**. The job queue (BullMQ) needs this so queued jobs are never thrown away.
5. Create. When it's ready, open its **Connect** section and copy the **internal URL** (starts with `redis://`). It only works from Render services in the same region, which is why everything goes in Singapore.

## 3. Render web service (the API)

1. **New +** → **Web Service** → connect your GitHub repository.
2. Settings:

   | Field | Value |
   |---|---|
   | Name | `talkies-api` |
   | Region | Singapore |
   | Branch | `main` |
   | Root Directory | `server` |
   | Runtime | Node |
   | Build Command | `npm install` |
   | Start Command | `npm start` |
   | Instance Type | Free |

3. **Environment Variables** (Add from .env / one by one):

   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `MONGO_URI` | your Atlas string from step 1 |
   | `REDIS_URL` | the internal Redis URL from step 2 |
   | `JWT_SECRET` | a long random string (click **Generate**) |
   | `WEBHOOK_SECRET` | another long random string (**Generate**) |
   | `RUN_WORKER` | `true` |
   | `ENABLE_TEST_PAYMENTS` | `true` |
   | `AUTO_SEED` | `true` |
   | `CLIENT_URL` | leave for now; you'll fill it in step 5 |

4. **Advanced** → Health Check Path → `/api/health`.
5. **Create Web Service**. Wait for "Live" in the logs. You should see `[seed] demo data ready` and `[worker] waiting for jobs`.
6. Copy the service address shown at the top, e.g. `https://talkies-api.onrender.com`.
   Check it works: open `https://talkies-api.onrender.com/api/health` in your browser. It should show `{"mongo":true,"redis":true}`.

## 4. Render static site (the frontend)

1. **New +** → **Static Site** → the same repository.
2. Settings:

   | Field | Value |
   |---|---|
   | Name | `talkies` (this becomes your public link) |
   | Branch | `main` |
   | Root Directory | `client` |
   | Build Command | `npm install && npm run build` |
   | Publish Directory | `dist` |

3. Environment variable: `VITE_API_URL` = your API address from step 3, **with no slash at the end**, e.g. `https://talkies-api.onrender.com`.
4. Create Static Site.
5. Open the site's **Redirects/Rewrites** tab → Add rule:

   | Source | Destination | Action |
   |---|---|---|
   | `/*` | `/index.html` | Rewrite |

   Without this, refreshing a page such as `/bookings` shows "Not Found".

Copy the site address, e.g. `https://talkies.onrender.com`. **This is the link you share.**

## 5. Connect the two

Back on **talkies-api** → **Environment** → set:

| Key | Value |
|---|---|
| `CLIENT_URL` | your static site address, e.g. `https://talkies.onrender.com` (no slash at the end) |

Save. Render redeploys the API by itself.

## 6. Test it

1. Open your site link. If the API was asleep, you'll see "Waking the server up" for up to a minute.
2. Log in with `user@example.com` / `user123`.
3. Open the same show in a second browser (or a private window) and register a new account there. Pick a seat in one window; it greys out in the other.
4. Pay with the test button and check **My tickets** shows the QR ticket.

## Updating the live site

Push to GitHub; both Render services redeploy automatically:
```
git add .
git commit -m "Describe the change"
git push
```

## If something goes wrong

| What you see | Likely cause | Fix |
|---|---|---|
| API logs: `MongoServerError: bad auth` | Wrong password in `MONGO_URI` | Copy the password again, or create a new database user |
| API logs: `querySrv ENOTFOUND` or timeouts to MongoDB | Atlas network access not open | Atlas → Network Access → allow `0.0.0.0/0` |
| Site says "Can't reach the server" | `VITE_API_URL` wrong, or set after the build | Fix it on the static site, then **Manual Deploy** → **Clear build cache & deploy** |
| Browser console shows a CORS error | `CLIENT_URL` doesn't match the site address exactly | Copy the site address again, no trailing slash, `https://` included |
| Refreshing a page shows "Not Found" | Missing rewrite rule | Add the `/*` → `/index.html` rewrite from step 4 |
| "Live seat status" keeps saying Reconnecting | API asleep or restarting | Wait a minute and refresh |
