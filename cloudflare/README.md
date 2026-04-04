# Cloudflare Free MVP

This folder defines the free-first service path for the project.

## Goal

Keep the public demo on GitHub Pages, but move the usable service MVP to Cloudflare's free stack:

- GitHub Pages for the current public demo
- Cloudflare Pages for a future web frontend
- Cloudflare Workers for API logic
- Cloudflare D1 for persistence

That gives you a path to a real service without committing to paid hosting early.

## Product split

- `GitHub Pages demo`: presentation and prototype
- `Cloudflare MVP`: saved briefs, saved reports, recommendation search, compare logic, persistence

## Official platform constraints that matter

- GitHub Pages is not intended to run commercial SaaS, and has soft limits like 100 GB/month bandwidth and 1 GB site size: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- Cloudflare Pages static asset requests are free and unlimited, while Pages Functions use Workers limits: https://developers.cloudflare.com/pages/functions/pricing/
- Workers Free includes 100,000 requests/day: https://developers.cloudflare.com/workers/platform/pricing/
- D1 Free includes 5 GB storage, 5 million rows read/day, and 100,000 rows written/day: https://developers.cloudflare.com/workers/platform/pricing/

## Folder layout

- `worker/`: edge API scaffold
- `scripts/`: helper scripts to generate D1 seed SQL from the canonical dataset

## Setup path

### 1. Build the canonical dataset

```bash
python3 scripts/build_dataset.py
```

### 2. Create a D1 database

```bash
wrangler d1 create coach-decision-mvp
```

Copy the returned `database_id` and `preview_database_id` into `worker/wrangler.toml`.

### 3. Apply schema migrations

```bash
cd cloudflare/worker
wrangler d1 migrations apply COACH_DB
```

Cloudflare D1 migration docs:
https://developers.cloudflare.com/d1/reference/migrations/

### 4. Generate seed SQL

```bash
python3 cloudflare/scripts/generate_d1_seed.py
```

This creates:

```text
cloudflare/worker/migrations/0002_seed.sql
```

### 5. Apply the seed

```bash
cd cloudflare/worker
wrangler d1 execute COACH_DB --file=./migrations/0002_seed.sql
```

### 6. Run locally

```bash
cd cloudflare/worker
wrangler dev
```

### 7. Deploy

```bash
cd cloudflare/worker
wrangler deploy
```

### 8. Point the GitHub Pages demo at the Worker

After deployment, copy the Worker URL into:

```text
assets/config.js
```

Set:

```js
window.COACH_APP_CONFIG = {
  apiBaseUrl: "https://YOUR-WORKER.workers.dev",
};
```

Then push the repo again so the GitHub Pages demo can use the live backend.

## Endpoints in the scaffold

- `GET /api/health`
- `GET /api/coaches`
- `GET /api/coaches/:id`
- `POST /api/briefs`
- `GET /api/briefs/:publicId`
- `POST /api/recommendations/search`
- `POST /api/recommendations/compare`
- `POST /api/reports`
- `GET /api/reports/:publicId`

## What is free-first now

Build these first:

- coach search, compare, and recommendation scoring in the Worker
- saved executive briefs in D1
- saved read-only reports in D1
- shareable report URLs using `public_id`
- one sport first, with the schema still ready for more later

Postpone these:

- cloud LLM inference as a required dependency
- live third-party event feeds
- mobile apps as the primary product surface
- enterprise workspace controls and audit features

See also:

- `FREE_FIRST_MVP.md`
- `ROADMAP.md`

## Recommended next step

Once this Worker is deployed, connect the existing dashboard to the Worker for:

- recommendation search
- compare calls
- saved brief persistence
- saved report persistence

That lets the GitHub Pages demo remain public and fast while the real product starts living behind Cloudflare.
