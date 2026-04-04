# Service Layer

This folder is the first step from a static dashboard to a real decision-support service.

## Purpose

The current GitHub Pages dashboard proves the product workflow. This service layer starts the platform architecture behind it:

- canonical multi-sport data model
- SQLite-backed development database
- reusable recommendation/search/compare logic
- JSON API endpoints for a future web app and iOS client

## Files

- `schema.sql`: canonical relational schema
- `bootstrap.py`: builds the SQLite database from `data/coach_dataset.json`
- `repository.py`: database access helpers
- `recommendations.py`: search, compare, and scenario scoring logic
- `server.py`: lightweight API server using the Python standard library

## Local usage

Rebuild the dataset first:

```bash
python3 scripts/build_dataset.py
```

Build the service database:

```bash
python3 service/bootstrap.py
```

Run the API:

```bash
python3 service/server.py
```

Then open:

```text
http://127.0.0.1:8020/api/health
```

## Initial API routes

- `GET /api/health`
- `GET /api/sports`
- `GET /api/leagues`
- `GET /api/coaches`
- `GET /api/coaches/<stint_id>`
- `POST /api/recommendations/search`
- `POST /api/recommendations/compare`

## Why this matters

This structure lets the current soccer prototype evolve into a true multi-sport platform. The future web app and iOS app should consume this service layer instead of embedding all decision logic directly in the client.
