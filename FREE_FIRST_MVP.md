# Free-First MVP Boundary

## Keep free now

These features fit the free-first strategy and should be built before anything paid:

- public GitHub Pages demo
- current multi-page diagnostic dashboard remains the presentation layer
- Cloudflare Worker API for search, compare, and recommendation scoring
- Cloudflare D1 database for briefs, reports, and coach data
- single-sport production MVP for soccer first
- deterministic recommendation logic based on structured metrics
- saved executive briefs
- saved compare reports
- shareable read-only report links
- lightweight organization context
- basic usage analytics through platform dashboards

## Keep low-cost and optional

These features are reasonable only if usage is still low or internally controlled:

- local LLM summaries using Ollama for your own workflow
- optional Cloudflare Pages frontend later if the product outgrows the static demo
- manual dataset refresh jobs through GitHub Actions
- small-file uploads for controlled admin use
- simple email notifications only if platform free tiers allow it

## Postpone until later

These features are where cost or complexity grows quickly:

- paid cloud LLM inference as a required product dependency
- live commercial sports data feeds
- always-on background agents processing large event streams
- vector databases and large embedding pipelines
- multi-tenant enterprise workspaces with strict permissions
- SSO, audit logging, advanced RBAC
- mobile apps as first-class production clients
- heavy PDF export infrastructure
- real-time alerts, push notifications, and workflow automation
- cross-sport production expansion before soccer MVP is stable

## Product rule

The free-first MVP should prove one thing clearly:

Can an executive save a brief, search candidates, compare two options, and receive an evidence-backed recommendation in a shareable format?

If yes, then the product is ready to validate with users.

## Delivery plan

Build in this order:

1. Keep the current GitHub Pages site as the public demo.
2. Add Cloudflare Worker + D1 as the free MVP service layer.
3. Connect the existing pages to the Worker for live search, compare, saved briefs, and saved reports.
4. Only replace the frontend hosting layer later if the static demo becomes limiting.

## Architecture rule

Keep the expensive part optional.

That means:

- decision logic should work without a paid model
- the model can explain the decision later, but should not be required to compute it
- ingestion should be batch-based first, not live-streaming
- the system should store structured evidence, not just long text blobs
