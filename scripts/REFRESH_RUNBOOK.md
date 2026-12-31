# Scheduled data refresh — runbook for an agent (Devin / Claude) or direct CLI

Goal: bring `data/raw`, `data/built`, `public/data` up to date with the Premier League
matches played since the last refresh, then push to `main` (Cloudflare Pages deploys
automatically). Season = latest in `data/clubs.json` (currently `2026-2027`).

Run on the user's Windows PC from the repo root (`C:\Users\DELL\Desktop\EPL`).
Use `python -X utf8` for every Python call (console is cp1252).
Replace `{season}` / `{n}` / `{date}` below with real values (e.g. `2026-2027`).

## Before anything else
```powershell
git fetch origin
git pull --ff-only origin main
```
If the pull is refused, stop and report. The public site design lives in `src/site`; working from a
checkout that is behind `main` can publish an older design.

## Hard rules
- Routine refresh changes only `data/raw/**`, `data/built/**`, `public/data/**`, and scratch files in `tmp/`.
  Never edit `src/`, `functions/`, `package*.json`, `wrangler.toml`, or `.env*` during a refresh.
- Pipeline maintenance may update `scripts/build/build_all.py`, `scripts/refresh.py`,
  `scripts/scrape/firecrawl_refresh.py`, the Opta/FotMob refresh helpers, and this runbook when
  needed to preserve results or repair an obsolete retrieval path.
- NEVER delete raw files. NEVER `git push --force`. NEVER commit `tmp/`.
- NEVER push if validation (step 5) reports any ERROR. Stop and report instead.
- Do not retry a failing step more than twice. Then stop and report.
- Never print or store API keys/tokens in files, commits or reports.

## Known gaps (not failures)
- Playwright/`run.py` is blocked by fbref's Cloudflare. Use Firecrawl API **v2** for FBref pages when a key is configured.
- Finished Premier League scores are refreshed independently from The Analyst's public Opta API into
  `data/raw/league/{season}/analyst-results.json`. The build overlays these verified FT scores on
  stale or scoreless FBref fixtures and club schedules; a missing stats scrape never removes a final.
- `FIRECRAWL_API_KEY` may be absent. In that case `firecrawl_refresh.py` still refreshes Opta,
  retries recent FotMob detail/xG pages, builds and validates score data. FBref stats stay at their
  last saved snapshot and are reported as a separate coverage gap.
- fbref posts club schedule pages BEFORE the league fixtures page on matchdays,
  so `data/raw/league/{season}/fixtures.json` can lag a few hours and show
  played matches as unplayed. `refresh_jobs.fixtures_need_refresh()` detects
  past-due scoreless rows and forces a league-only scrape even when 0 clubs
  are dirty — do not bypass it.
- Understat can lag: match-level xG can be missing, but this does not block a confirmed score.
- `scripts/refresh.py --execute` calls this same v2 path, then builds, validates and merges tactical data;
  it no longer launches the blocked Playwright scraper.
- Tactical page retrieval in `scripts/tactical/build_tactical.py` also uses Firecrawl v2.
- Every run refreshes the independent Opta FT overlay after any FBref fixture scrape, then retries
  FotMob for all unresolved verified FT fixtures regardless of age, including missing/incomplete
  lineups, events, player stats, team stats, xG and shot graph. Re-import complete saved FotMob
  source URLs for the latest 21 days because providers can revise totals and shot maps after FT.
  The retry step runs even when no new final is discovered and reports unresolved fixture keys.
- Every build writes `data/built/post-match-completeness/{season}.json`, an actionable per-fixture
  audit of xG provider/Understat eligibility and missing FotMob or tactical fields. Refresh this
  file from source data on every build; do not clear unresolved rows. `refresh.py --validate-only`
  reports the remaining fixture/field gaps as warnings and fails on cross-club xG provider, side,
  or source-URL inconsistencies.
- Tactical backfill retries missing or incomplete WhoScored passing/territory payloads, not only
  absent files. FotMob shots, xG and team/player detail stay attributed to FotMob when Understat
  does not cover a fixture; never relabel or aggregate the two providers as one model. A completed
  score is not evidence that xG or other detail coverage is complete.
- Validation fails if an Opta final disagrees with either club match logs or `league-mw`; remaining
  detail/xG/tactical gaps are listed by fixture and will be retried on the next automatic refresh.
- Capology is out of scope for the weekly run.
- Firecrawl may return CACHED fbref pages: always pass `maxAge: 0`, `formats: ["rawHtml"]`.
- Firecrawl rate limit is ~15 requests/min: pace to ~13 req/min (or batches of 5 with ~25-30 s pause).

---

## Fast path A — Direct Firecrawl API (recommended, fastest, 1 command)

If `FIRECRAWL_API_KEY` is set in the environment or in `.env.local` (gitignored):

```powershell
# Delta refresh (default: only clubs whose PL MP changed or have a due fixture <= today)
python -X utf8 scripts/scrape/firecrawl_refresh.py

# Full 20-club refresh (e.g. once a week to pick up newly drawn cup fixtures)
python -X utf8 scripts/scrape/firecrawl_refresh.py --full

# Optional: let Firecrawl manage concurrency server-side via /v2/batch/scrape
python -X utf8 scripts/scrape/firecrawl_refresh.py --batch

# Dry run (0 API calls) or Step-0 check only (1 API call)
python -X utf8 scripts/scrape/firecrawl_refresh.py --dry-run
python -X utf8 scripts/scrape/firecrawl_refresh.py --check-only
```

This single script uses Firecrawl v2 and executes Steps 0–5 automatically (Step 0 table reuse, delta dirty-club
detection, paced concurrent scraping, direct raw conversion, raw-schedule missing match
report discovery, single incremental `build_all.py --season {season}`, `check_matches.py`,
fail-fast Understat probe, and `refresh.py --validate-only`). If exit code is 0 and
there were updates, jump straight to **Step 6 (Commit and push)**.

---

## Fast path B — Agent / MCP `firecrawl_scrape` (when `FIRECRAWL_API_KEY` is not in env)

### 0. Check for new matches + save league table + build delta job list (1 request)
1. `firecrawl_scrape` (`maxAge: 0`, `formats: ["rawHtml"]`) the league **table** URL:
   `https://fbref.com/en/comps/9/{season}/{season}-Premier-League-Stats`
2. Save that table and compute ONLY the dirty clubs (PL MP changed OR unplayed fixture
   that should already be finished in any competition):
   `python -X utf8 scripts/scrape/refresh_jobs.py --save-table <overflow content.txt>`
   - Pass `--full` instead if you want all 20 clubs (e.g. once a week for new cup draws).
3. If it prints `STATUS: NOTHING_NEW`, record that no FBref update was found, skip the
   FBref scrape jobs below, and continue to the post-match completeness retry in Step 3.
   A refresh with no new FT still retries unresolved match details and tactical fields.
4. Otherwise `tmp/fc_jobs.json` now holds the **deduplicated** URL list (table excluded
   since already saved; `players` + `keeper-squad` deduplicated; only dirty clubs queued).
5. Reset the overflow scan marker now (so Step 0's table overflow isn't re-scanned):
   `python -X utf8 scripts/scrape/firecrawl_save.py --reset-marker`

### 1. Scrape only the URLs in `tmp/fc_jobs.json["urls"]`
- `firecrawl_scrape`, `formats: ["rawHtml"]`, `maxAge: 0`, batches of 5, pause ~25-30 s
  between batches (stays under the 15 req/min cap without wasting time).
- Save all results from overflow files:
  `python -X utf8 scripts/scrape/firecrawl_save.py --scan`
- Expect `failed=0`; check `scripts/scrape/failures.jsonl` tail and re-scrape only any
  failed/unmatched URLs (max 2 retries).

### 2. Fetch missing match reports directly from raw schedules (NO first build needed)
1. List missing match reports straight from `data/raw/clubs/*/{season}/schedule.json`:
   `python -X utf8 scripts/scrape/refresh_jobs.py --missing-matches --season {season}`
   -> writes `tmp/fc_match_jobs.json`.
2. If `missing_match_reports > 0`:
   - `firecrawl_scrape` each URL in `tmp/fc_match_jobs.json["urls"]` (`maxAge: 0`, `rawHtml`).
   - Save them with the same unified saver:
     `python -X utf8 scripts/scrape/firecrawl_save.py --scan`

### 3. Single incremental build + consistency checks
1. On every admitted refresh, including `STATUS: NOTHING_NEW`, restore verified FT results
   and retry unresolved or recently revisable FotMob details before building:
   ```powershell
   python -X utf8 scripts/scrape/refresh_opta_results.py --season {season}
   python -X utf8 scripts/scrape/refresh_fotmob_details.py {season}
   ```
2. Run ONE fast incremental build (pass `--clubs <comma-list>` from `tmp/fc_jobs.json["clubs"]`
   for delta runs, or omit `--clubs` on a `--full` run; if there were no dirty clubs, omit it):
   `python -X utf8 scripts/build/build_all.py --season {season} --clubs <dirty_clubs>`
3. Retry incomplete passing and territory payloads and merge every available tactical detail:
   ```powershell
   python -X utf8 scripts/tactical/backfill_missing.py --season {season}
   python -X utf8 scripts/build/merge_tactical.py
   ```
   FotMob detail retries cover xG, lineups, events, player/team stats and shot maps; the
   tactical retry covers passing and territory. Keep unresolved fixture IDs in the report.
4. Check current-season match files:
   `python -X utf8 scripts/build/check_matches.py --season {season}`
5. Fail-fast Understat probe (stops on 1st failure in a few seconds while blocked):
   `python -X utf8 scripts/scrape/understat_matches.py --season {season} --fail-fast 1`

### 4. Validation gate — all must hold
`python -X utf8 scripts/refresh.py --validate-only` must print `validation: OK`.
It fails when: a club's played PL matches differ from its MP in the league table (stale
page), played matches have empty scores, a built file is missing/invalid JSON, or clubs
differ by more than 3 played matches. The xG-missing WARN is expected.
Also: `git diff --stat` must only list the allowed paths above.
If anything fails: do NOT commit. Re-scrape the stale club/type (`maxAge: 0`) at most twice.

### 5. Commit and push (only if validation passed)
```powershell
git add data public
git commit -m "Refresh {season} data through MW{n} ({date} fixtures)"
git fetch origin
git rebase origin/main   # only if main moved meanwhile; then rerun the validation gate
git push origin main
```
Add the attribution lines your harness requires. Do not run `npm run deploy`.

### 6. Report
Write `tmp/refresh-last-report.md`: matchweek reached, mode (delta/full), clubs & URLs
scraped/failed, new match reports saved, validation output, commit hash (or the reason
nothing was pushed). Print a 5-line summary in the final message.

## Tactical data (Match Tactical Dashboard) — MANDATORY part of every "ดึงข้อมูล"/"อัพเดตข้อมูล" run

Per-match tactical JSON for new matches: `python -X utf8 scripts/tactical/build_tactical.py <fbrefMatchId>`
→ `data/raw/tactical/{fbrefMatchId}.json`. See AGENTS.md "Match tactical data" for conventions.

- Scan ALL current-season `data/built/*/matches.json` `matchId` and `detailId`
  values with date <= today that lack
  `data/raw/tactical/{matchId}.json` — backfill gaps, not just the newest
  matchweek. FotMob 401 → script auto-falls back to WhoScored-only
  (passNetwork/territory/defActions); `--no-fotmob` forces it, re-run without
  the flag once FotMob unblocks to fill shots/xG/momentum.
- PL 2026-27: WS id auto-maps (fixtures page already cached in `_src/`). Each match costs ~2
  Firecrawl credits (1 WS live page + cached FM API is free). Older seasons/cups need `--ws-id`
  or new WS season URLs — report skipped matches rather than guessing.
- Run AFTER the normal build so `matches.json` is current. Failures on individual matches are
  non-fatal — log and continue; list them in the report.
- `data/raw/tactical/_src/` caches are large; they are under `data/` so `git add data` picks
  them up — if repo size matters, add `data/raw/tactical/_src/` to `.gitignore` instead.

## Schedule prompt (Devin scheduled session, Thu/Fri/Sun/Mon 12:00 Asia/Bangkok)
> Read scripts/REFRESH_RUNBOOK.md and follow it exactly for the current season (use Fast
> path A if FIRECRAWL_API_KEY is available, otherwise Fast path B). Always run post-match detail
> retries and the fixture-level completeness audit even when no new FT was found; keep unresolved
> provider gaps listed for the next automatic retry. Stop and report on any validation error
> instead of pushing. Do not change anything outside the allowed paths.
