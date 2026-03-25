# USL Coach Executive Dashboard

This project turns the `USL 2022-Present Coaches + Insights.xlsx` workbook into a multi-page executive decision dashboard for coaching retention, transition, hiring, and comparison decisions. The focus is front-office decision support, not match-day coaching analysis.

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
- `.github/workflows/deploy-pages.yml`: GitHub Pages deployment workflow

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

## Publish with GitHub Pages

This repo is set up to deploy automatically to GitHub Pages whenever you push to `main`.

### One-time setup

1. Create a new GitHub repository.
2. Add that repository as the remote for this project.
3. Push `main` to GitHub.
4. In GitHub, go to `Settings -> Pages`.
5. Under `Build and deployment`, set `Source` to `GitHub Actions`.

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
- Legacy routes `retention.html`, `hiring.html`, and `tools.html` redirect to the new pages so old links do not break.
