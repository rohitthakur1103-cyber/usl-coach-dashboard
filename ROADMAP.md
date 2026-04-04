# Service Roadmap

## Product direction

The current project is a strong prototype: it proves that coaching data can be translated into a structured executive decision experience. The next level is to turn it into a service with persistent users, saved scenarios, repeatable data pipelines, and an intelligence layer that can reason across large sports datasets without losing rigor.

## Delivery strategy

The roadmap now has two tracks:

- keep the current GitHub Pages build as the public demo
- build the real MVP on a free-first Cloudflare stack before moving to paid infrastructure

That means the next product milestone is not "jump straight to a heavier SaaS stack." It is "prove a usable service for free first."

See also:

- `FREE_FIRST_MVP.md`
- `cloudflare/README.md`

The long-term vision is not just a dashboard. It is a decision platform for sports executives that can:

- ingest coaching, team, and match data at scale
- preserve organizational context over time
- compare candidates, retention cases, and transition scenarios
- explain why a recommendation was made
- generalize to multiple sports without rebuilding the full system each time

## What the current version already proves

- executives respond well to a guided diagnostic flow
- structured coaching history can support hiring and firing decisions
- pattern analysis plus natural-language search is more useful than a static table
- a coach dossier and compare flow can translate raw data into presentation-ready reasoning

That means the next step is not a redesign from scratch. It is productization and scale.

## Phase 1: Build the free MVP service

Goal: keep the public demo simple while making the product usable for real decision workflows.

### Core upgrades

- Cloudflare Worker API for recommendation search and coach comparison
- D1 persistence for saved briefs and saved reports
- shareable read-only report links
- one-sport MVP that proves the recommendation workflow end to end
- the existing multi-page dashboard connected to the service instead of browser-only state

### Why this matters

This is the cheapest path to proving that executives will return to the product for repeat decision work.

## Phase 2: Turn the dashboard into a real web service at scale

Goal: move from a static site to a usable product for real users.

### Core upgrades

- user accounts and authentication
- saved executive briefs and saved searches
- shareable scenario links and downloadable reports
- organization or team workspaces
- persistent coach profiles and comparison history
- deployment as a hosted web application instead of a local/static-only dashboard

### Recommended stack

- frontend: Next.js
- backend API: FastAPI or Next.js server routes
- primary database: Postgres
- caching/search: Redis plus Postgres full-text search or pgvector
- hosting: Vercel for frontend, Railway/Render/Fly.io for backend, Supabase or Neon for Postgres

### Why this matters

A service needs memory and repeatability. Right now the browser stores context locally. A real service needs that context to persist across sessions, devices, and users.

## Phase 3: Build a proper sports data platform

Goal: support much larger datasets and multiple sports without collapsing into one-off schemas.

### Canonical entities

- organization
- sport
- league
- season
- competition
- team
- coach
- coach stint
- match
- team performance snapshot
- roster context
- injury/availability context
- executive brief
- recommendation report

### Key design principle

Create a sport-agnostic core model and plug sport-specific logic into it.

Examples:

- every sport has teams, seasons, coaches, matches, and performance windows
- only some sports have lineup structures, possession models, or innings/downs/sets

The common service should manage identity, history, reports, scenarios, and agent orchestration. Sport-specific layers should define the metrics and decision logic.

## Phase 4: Build the decision engine

Goal: move from visualization to defensible machine-assisted decision support.

### The right model

Do not let the LLM reason over raw tables alone. That will not scale well and it will not be reliable enough.

Instead, use a layered decision engine:

1. data ingestion and normalization
2. precomputed metrics and context windows
3. retrieval of only relevant evidence for the decision at hand
4. rules/model scoring layer
5. LLM explanation layer

### What the agent should do

- translate executive intent into evaluation criteria
- retrieve the most relevant historical cases
- compare a candidate against matched peers
- summarize tradeoffs and uncertainty
- generate a board-ready explanation with evidence

### What the agent should not do alone

- compute all statistics on the fly from raw match logs
- act as the single source of truth for decisions
- reason without structured retrieval and grounded evidence

## Phase 5: Scale to multiple sports

Goal: use one platform, multiple sport modules.

### Order of expansion

1. soccer
2. basketball
3. baseball
4. football

This order works because basketball is structurally easier than baseball/football for early expansion, while still forcing the platform to generalize beyond soccer.

### Sport-specific modules

Each sport should define:

- performance metrics
- coach archetypes
- retention pressure signals
- hiring-fit signals
- contextual adjustments

The shared platform stays the same. Only the sport logic changes.

## Phase 6: iOS and mobile experience

Goal: deliver a presentation-ready and executive-friendly mobile experience.

### Recommended approach

- keep the web app as the primary product
- build iOS after the backend and service model are stable
- use SwiftUI with the same backend APIs as the web app

### iOS use cases

- saved decision briefs
- executive alerts
- shortlist review
- compare two candidates quickly before meetings
- open shared reports on the go

This should be a companion surface at first, not the only product surface.

## Technical architecture for scale

### Application layer

- web app for exploration, reports, and admin workflows
- iOS app for review and mobile decision support
- API layer for all product surfaces

### Data layer

- Postgres for core relational entities
- object storage for raw ingested files and exports
- analytics layer using DuckDB/dbt or a warehouse once volume justifies it
- vector/search layer for report retrieval and context memory

### Compute layer

- scheduled ingestion jobs
- feature generation jobs
- recommendation jobs
- report generation jobs

### Agent layer

- planner: interprets executive intent
- retriever: pulls matched evidence
- evaluator: scores scenarios
- explainer: produces human-readable rationale

## How to scale agent decision quality

The quality problem is mostly an information architecture problem, not just a model problem.

### Best practices

- store normalized historical entities, not only blobs of notes
- precompute rolling metrics and benchmark cohorts
- retrieve only relevant context for each question
- force the agent to cite evidence slices
- evaluate recommendations against known outcomes
- keep structured scoring and narrative generation separate

### Context strategy

The agent should accumulate context in layers:

- organization context
- league/sport context
- current scenario context
- matched peer history
- candidate-specific evidence

That is how you scale reasoning without exceeding context windows or letting the agent drift.

## 90-day build sequence

### Days 1-30

- deploy the free-first Worker and D1 service
- connect the dashboard to live search, compare, saved briefs, and saved reports
- keep the GitHub Pages demo intact as the public presentation layer
- harden mobile performance and service latency

### Days 31-60

- build canonical data model
- add multi-scenario reports and shareable links
- build evidence-backed recommendation service
- implement retrieval + explanation pipeline

### Days 61-90

- add organization workspaces
- support a second sport through the shared platform
- add report exports and presentation mode
- prototype an iOS companion app

## Immediate next build steps

1. Generate and apply the Cloudflare D1 schema and seed from the existing dataset.
2. Add saved brief and saved report flows through the Worker API.
3. Connect the current dashboard pages to the Worker instead of browser-only storage.
4. Split the current static data builder into ingestion, normalization, and serving layers.
5. Move to a heavier app stack only after the free MVP proves repeatable value.

## Success criteria

You will know this has become a real service when:

- an executive can log in and save multiple decision briefs
- a report can be shared by link with stable results
- recommendations are generated from structured evidence, not only client-side logic
- adding a new sport means adding a module, not rebuilding the product
- the agent can explain not just who ranks first, but why, against which benchmarks, and with what uncertainty
