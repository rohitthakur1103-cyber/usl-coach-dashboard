# USL Coach Executive Dashboard

This project turns the `USL 2022-Present Coaches + Insights.xlsx` workbook into a multi-page executive decision dashboard for coaching retention, transition, hiring, and comparison decisions. The focus is front-office decision support, not match-day coaching analysis.

The repo now has two layers:

- the current static dashboard deployed with GitHub Pages
- a local Python service foundation for development
- a Cloudflare Worker and D1 scaffold for a free-first MVP

## Project structure

- `index.html`: diagnostic entry page
- `patterns.html`: pattern and explanation page
- `coach-board.html`: ranked coach board and dossier page
- `search-compare.html`: natural-language search and side-by-side compare page
- `assets/app.js`: shared dashboard logic
- `assets/diagnostic.js`: diagnostic intake logic
- `assets/styles.css`: presentation layer
- `scripts/build_dataset.py`: workbook-to-browser dataset builder
- `data/coach_insights.js`: generated data payload loaded directly by the dashboard
- `data/coach_dataset.json`: full backend-ready dataset for service bootstrap
- `.github/workflows/deploy-pages.yml`: GitHub Pages deployment workflow
- `service/`: backend service scaffold with SQLite, API routes, and recommendation logic
- `cloudflare/`: free-first MVP scaffold using Workers and D1
- `FREE_FIRST_MVP.md`: boundary for what stays free now vs what gets postponed

## Local workflow

Refresh the dataset:

```bash
python3 scripts/build_dataset.py
```

If the workbook moves:

```bash
python3 scripts/build_dataset.py --input "/path/to/USL 2022-Present Coaches + Insights.xlsx"
```

Run the dashboard locally:

```bash
python3 -m http.server 8010
```

Then open:

```bash
http://127.0.0.1:8010/index.html
```

## Service foundation

The service layer is the first step toward a real platform. It introduces:

- a canonical multi-sport relational schema
- a bootstrapped SQLite development database
- reusable search and comparison logic
- JSON API endpoints for the future web app and iOS app

Build the service database:

```bash
python3 service/bootstrap.py
```

Run the local API:

```bash
python3 service/server.py
```

Core endpoints:

- `GET /api/health`
- `GET /api/sports`
- `GET /api/leagues`
- `GET /api/coaches`
- `GET /api/coaches/<stint_id>`
- `POST /api/recommendations/search`
- `POST /api/recommendations/compare`

## Free-first MVP path

The product split is now:

- `GitHub Pages`: public demo and presentation layer
- `Cloudflare Worker + D1`: free MVP service for persistence and recommendation APIs
- `Local Python service`: development scaffold that mirrors the product logic locally

Cloudflare files live in `cloudflare/`.

Start here for the free-hosted path:

```text
cloudflare/README.md
FREE_FIRST_MVP.md
```

## Publish with GitHub Pages

This repo is set up to deploy from the `main` branch root on GitHub Pages.

### One-time setup

1. Create a new GitHub repository.
2. Add that repository as the remote for this project.
3. Push `main` to GitHub.
4. In GitHub, go to `Settings -> Pages`.
5. Under `Build and deployment`, set `Source` to `Deploy from a branch`.
6. Select `main` and `/(root)`.

After that, every push to `main` will publish the site.

Your public link will be:

```text
https://YOUR_GITHUB_USERNAME.github.io/YOUR_REPOSITORY_NAME/
```

For example, if your GitHub username is `rohitthakur` and the repo is `usl-coach-dashboard`, the site would be:

```text
https://rohitthakur.github.io/usl-coach-dashboard/
```

The main page will load from the root URL because `index.html` is the entry point.

## Recommended GitHub workflow

For a project like this, keep the workflow simple:

1. Work locally in the project folder.
2. Rebuild the dataset when the Excel file changes.
3. Review the dashboard locally.
4. Commit changes with a clear message.
5. Push to GitHub.
6. Let GitHub Pages update the live site.

Good commit message examples:

- `Add diagnostic intake flow`
- `Improve compare report logic`
- `Refresh coach dataset from March workbook`

## First-time GitHub commands

After you create the GitHub repository in the browser, run:

```bash
git add .
git commit -m "Initial dashboard build"
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/YOUR_REPOSITORY_NAME.git
git push -u origin main
```

For later updates:

```bash
git add .
git commit -m "Describe the change"
git push
```

## Notes

- The dashboard currently stores the executive brief in browser `localStorage`, so saved briefs are browser-specific.
- The generated file `data/coach_insights.js` should stay committed so the deployed site works without rebuilding on GitHub.
- The generated file `data/coach_dataset.json` is for the backend service and should stay committed while the service is in early development.
- The long-term product path should stay free-first until the MVP proves repeated executive use.
- Legacy routes `retention.html`, `hiring.html`, and `tools.html` redirect to the new pages so old links do not break.
