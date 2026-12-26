# EPL Stats — multi-club Premier League analytics dashboard

Season-by-season analytics for every club that played in the Premier League from
2014-15 onward (2026-27 in progress): league home, per-club season tables, match
logs, attack / defense / squad / managers tabs, club and player comparison, and an
insights page (xG race, home/away splits, projections).

Built with Next.js 16 (App Router, static export), React 19, TypeScript, Tailwind CSS v4
and Recharts. Hosted on Cloudflare Pages with Pages Functions + D1/KV for feedback and
analytics.

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && npm run serve   # production static export on :3002
```

## Update data (weekly)

```bash
python -X utf8 scripts/refresh.py              # dry run: shows the plan, validates current data
python -X utf8 scripts/refresh.py --execute    # scrape -> build -> validate
git push origin main                           # Cloudflare Pages builds and publishes main
```

Data comes from fbref (matches, stats), Understat (xG) and Capology (estimated wages —
not official figures). Raw scrapes live in `data/raw/`, built JSON in `data/built/` and
`public/data/`.

## More

`AGENTS.md` has the full technical notes: data layout, scraping gotchas (Cloudflare),
build pipeline, deploy and admin/feedback functions.
