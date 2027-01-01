# Throttle

**Build anything that can fly. We fund it.** A Hack Club You Ship, We Ship program for teens 13–18.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. Nothing else is needed locally: the database is an embedded Postgres in `.data/pglite` and uploads go to `public/uploads`.

To sign in without Hack Club Auth, open one of these while `npm run dev` is running (they 404 in production):

- http://localhost:3000/api/auth/dev?as=maker
- http://localhost:3000/api/auth/dev?as=reviewer
- http://localhost:3000/api/auth/dev?as=admin

Add `&idv=pending` to try a maker whose ID is still in review. Dev sign-ins default to verified.

## What's here

- `src/app/page.tsx`: landing page (sky hero, how it works, tiers, safety, FAQ)
- `src/app/(workspace)/`: Hangar, projects and journals, submissions, docs, and the staff panel at `/admin`
- `src/lib/db/`: Drizzle schema and connection; migrations live in `drizzle/`
- `src/lib/tiers.ts`: grant and fuel maths
- `ART_NEEDED.md`: illustrations still to draw

## Database

Any Postgres works (Neon, Supabase, or a database on Coolify or Orchard). Set `DATABASE_URL` to its connection string.

- After changing `src/lib/db/schema.ts`, run `npm run db:generate` and commit the new file in `drizzle/`.
- To apply migrations by hand: `DATABASE_URL=... npm run db:migrate`.
- With `MIGRATE_ON_START=true` the server applies them itself on boot (the Dockerfile turns this on). If your `DATABASE_URL` goes through a transaction pooler, also set `MIGRATE_DATABASE_URL` to the direct connection.

## Deploying

Every host needs the same variables (see `.env.example`): `DATABASE_URL`, `APP_URL`, `HCA_CLIENT_ID`, `HCA_CLIENT_SECRET`, the five `R2_*` values, and `ADMIN_EMAILS` / `REVIEWER_EMAILS`. Register `<APP_URL>/api/auth/callback` as the redirect URI in Hack Club Auth.

### Vercel

1. Import the repo. No build settings to change.
2. Create a Postgres database (Neon works well) and set `DATABASE_URL`. Use the pooled connection string.
3. Run `npm run db:migrate` once from your machine against it, and again whenever `drizzle/` changes.

### Coolify

1. New resource → your Git repo → build pack **Dockerfile**. Port `3000`.
2. Add a **PostgreSQL** database in the same project and copy its internal URL into `DATABASE_URL`.
3. Set the other variables.
4. Deploy. Migrations run on boot.

### Orchard

1. Connect the repo and deploy it with the Dockerfile. The app listens on port `3000`.
2. Add a managed Postgres to the project. On the app's **Variables** tab, add `DATABASE_URL` with **Use a resource** → the database.
3. Set the five `R2_*` variables (see [File uploads](#file-uploads)). Hack Club's rules for YSWS sites say not to keep uploads in Orchard's storage, and Orchard doesn't back it up.
4. Set the other variables and deploy. Migrations run on boot.

### Any Docker host

```bash
docker build -t throttle .
docker run -p 3000:3000 --env-file .env.production throttle
```

## Slack bot

The site sends Slack DMs itself; there's no separate bot to run.

- **Makers** hear when they submit, when a review is approved, sent back or rejected (with the reviewer's feedback), when their grant is sent, and when a shop order is sent or cancelled.
- **Staff** in `SLACK_STAFF_IDS` hear when a project joins the queue, is reviewed, or has its grant sent, when someone orders from the shop, and when a maker couldn't be DMed. That last one also shows as `slack.dm_failed` on the admin Activity page.
- **Streaks**: the bot DMs makers in the evening when a streak of 3 days or more is about to end (they can turn that off in the hangar).
- With `SLACK_CHANNEL_ID` set to the public #throttle channel (invite the bot), it also posts the top streaks on Sundays and shouts out kept resolutions.

To set it up:

1. At [api.slack.com/apps](https://api.slack.com/apps), choose **Create New App → From a manifest** and paste in `slack-manifest.yml`.
2. Install it to the Hack Club workspace and copy the **Bot User OAuth Token** into `SLACK_BOT_TOKEN`.
3. Put the Slack member IDs of whoever should hear about every project in `SLACK_STAFF_IDS`, separated by commas.
4. Make sure `APP_URL` is the public site, then redeploy.

## Lapse

Makers can connect [Lapse](https://lapse.hackclub.com) and attach timelapses to journal entries. The recorded time is added to the entry's hours, and each Lapse can only be used once.

Register an app at <https://lapse.hackclub.com/developer/apps> with the `timelapse:read` scope and the redirect URI `<APP_URL>/api/lapse/callback`, then set `LAPSE_CLIENT_ID` and `LAPSE_CLIENT_SECRET`. Without them the option is hidden. Changing the secret means makers have to connect again.

An entry with a Lapse doesn't need a photo.

## Hackatime

Makers can connect [Hackatime](https://hackatime.hackclub.com) and link its projects at the top of their aircraft's page. All of a linked project's time counts, up to a year back, on top of the journal.

- A Hackatime project can only be linked to one aircraft.
- Time up to the approved design counts for Design Review, and the rest for Build Review.
- Lapses synced to Hackatime are left out, since they're attached to journal entries.
- Only the maker, reviewers and admins see it. The project names, dates and Hackatime ID go to Airtable.

Register an app at <https://hackatime.hackclub.com/oauth/applications> with the `read` scope, the redirect URI `<APP_URL>/api/hackatime/callback` and **Confidential** ticked, then set `HACKATIME_CLIENT_ID` and `HACKATIME_CLIENT_SECRET`. Without them the option is hidden. Until Hackatime's team verifies the app, makers see a warning when they connect. Changing the secret means makers have to connect again.

## Banning someone

An admin can ban a maker at the bottom of their page in **Admin → Users**. It signs them out and stops them signing in, and their projects can't be approved. Grants, orders and approved projects they already have stay on their lists with a "Banned" label, and **Send all** skips them.

## Airtable

Approving a project doesn't send it anywhere. An admin sends it to the **YSWS Project Submission** table in Throttle's Airtable base with the button on **Admin → Approved**: one row for the design, and another for the build. Each row has the project, the approved hours and why, and the maker's legal name, birthday and address, which are read from Hack Club Auth at that moment and not stored here. **Preview** next to the button shows everything else the row will say.

The site never submits anything to Hack Club's Unified Database. Someone checks the row in Airtable and ticks **Automation - Submit to Unified YSWS**.

The hours are explained in the separate **Justification** columns, the way Expedition fills them in: technical features, deflation, how the time was tracked, and an additional justification with the dates, commits, README and the reviewer's reasons. **Optional - Override Hours Spent Justification** stays empty, because Airtable joins the other columns for Hack Club and anything in that one would replace them. The commits are saved when a review is approved. Set `GITHUB_TOKEN` if GitHub stops answering, which it does after 60 requests an hour without one.

To set it up:

1. At [airtable.com/create/tokens](https://airtable.com/create/tokens), create a token with the `data.records:read` and `data.records:write` scopes and access to the Throttle base only.
2. Put it in `AIRTABLE_TOKEN` and redeploy. `HCA_DETAILS` has to be on too, or there's no birthday or address to send.

If something can't be sent, the reason shows on the approved list, and the button stays so you can try again. Pressing it twice never makes two rows.

The column names are in `src/lib/airtable.ts` and `src/lib/justification.ts`. Renaming a column in Airtable stops rows being sent until it's changed there too.

## File uploads

Journal photos and flight videos are stored in one of three places:

- **A server volume** (Coolify, Docker): set `UPLOAD_DIR` to a folder on a mounted volume. Uploads go through the server and are served from `/files/photos/...` and `/files/videos/...`, with range requests so videos can seek.
- **Cloudflare R2** (what Throttle uses on Orchard): set the five `R2_*` variables. The browser uploads straight to the bucket with a five-minute presigned URL.
- **Local dev**: neither set, so files go to `public/uploads`.

In production with neither `UPLOAD_DIR` nor R2 configured, uploads are turned off.

### Using R2 instead

To set it up:

1. Create an R2 bucket.
2. Make it publicly readable, either with its r2.dev URL or a custom domain, and set `R2_PUBLIC_URL` to that URL (no trailing slash).
3. Create an R2 API token with **Object Read & Write** for that bucket. Put its access key and secret in `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`, the S3 endpoint (`https://<account>.r2.cloudflarestorage.com`) in `R2_ENDPOINT`, and the bucket name in `R2_BUCKET`.
4. Add a CORS policy to the bucket so browsers are allowed to upload:

```json
[
  {
    "AllowedOrigins": ["https://throttle.hackclub.com", "http://localhost:3000"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

Add any other origin you test from, like a preview URL. Uploads from an origin that isn't listed fail with "Couldn't reach file storage".

Hack Club's buckets are managed at [r2.hackclub.com](https://r2.hackclub.com), which wants the same policy written differently, and only shows it once the bucket has a public domain:

```json
[
  {
    "allowed": {
      "origins": ["https://throttle.hackclub.com", "http://localhost:3000"],
      "methods": ["PUT"],
      "headers": ["content-type"]
    },
    "exposeHeaders": ["ETag"],
    "maxAgeSeconds": 3600
  }
]
```

### Moving from a volume to R2

1. Set the five `R2_*` variables and keep `UPLOAD_DIR` and the volume. New uploads go to R2, and the server copies the volume's files there each time it starts.
2. Wait for `[uploads] all N files on the volume are on R2` in the logs.
3. Remove `UPLOAD_DIR` and the volume. Old `/files/...` links then lead to the copies on R2.
