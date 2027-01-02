<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# EPL multi-club analytics dashboard

Forked from the Man Utd-only dashboard. Covers every club that played in the
Premier League in seasons 2014-2015 .. 2026-2027 (13 seasons; 2026-27 in
progress). Only a club's PL seasons are in scope — Championship seasons skipped.

## Layout
- `data/clubs.json` — club registry: `{slug, name, fbrefId, fbrefSlug, seasons[], understatName, capologySlug, color}`.
- `data/raw/league/{season}/` — league-level scrapes: `table.json` (PL stats/standings page, includes squad IDs), `fixtures.json` (league Scores & Fixtures), `keeperadv.json`, `understat.json` (all teams' match xG).
- `data/raw/clubs/{slug}/{season}/` — per-club scrapes: `schedule.json`, `shooting.json`, `keeper.json`, `misc.json`, `players.json`, `keeper-squad.json`, `capology.json`. Every file carries `metadata.sourceURL`.
- `data/raw/clubs/man-utd/` — migrated from the old project; has extra types not
  in the standard layout: `understat.json` (CLUB team-page data, not league),
  `shooting-against.json`, `keeper-matchlog.json` (markdown dup of keeper.json),
  `history.json`. See `scripts/scrape/migration-log.txt`.
- `scripts/scrape/` — Playwright scraper (`run.py`), resumable, driven by `data/clubs.json`.
- `scripts/build/build_all.py` — multi-club build: `data/raw` -> `data/built` + `public/data` (see "Multi-club build + UI").
- `scripts/refresh.py` — weekly refresh orchestrator (scrape -> build -> validate). Dry run by default; see "Refreshing the current season".
- `scripts/*.py` at the top level (`build_data.py`, `build_matches.py`, `build_matchlogs.py`) — legacy Man Utd builders; nothing in `src` uses them.

## Scraping fbref (Cloudflare 403 on bots)
> **Status 2026-11:** the Playwright route below is blocked (IP-level Cloudflare challenge);
> the working route is firecrawl via an agent - see "Refreshing the current season".

- Raw HTTP/XHR fetch fails. Use Playwright: `page.goto()` one fbref page, wait
  ~8s if a "Just a moment..." challenge appears, then same-origin
  `fetch(url, {credentials:'include'})` inside `page.evaluate` works for all
  fbref URLs (Cloudflare cookie already set). Parse with DOMParser in-page or in Python.
- URL patterns:
  - Schedule: `https://fbref.com/en/squads/{id}/{season}/matchlogs/all_comps/schedule/{Club}-Scores-and-Fixtures-All-Competitions` → `{markdown, metadata:{sourceURL}}`
  - Stat matchlogs: same but `/all_comps/{shooting|keeper|misc}/` and slug `{Club}-Match-Logs-All-Competitions` → `{tables:[{label,columns,rows}], metadata}` with labels "For {Club}" / "Against {Club}".
  - Squad stats (players / keeper-squad): `https://fbref.com/en/squads/{id}/{season}/all_comps/{Club}-Stats-All-Competitions` (current season can use `/en/squads/{id}/{Club}-Stats`).
  - History: `https://fbref.com/en/squads/{id}/history/{Club}-Stats-and-History`
  - League table: `https://fbref.com/en/comps/9/{season}/{season}-Premier-League-Stats`
  - League fixtures: `https://fbref.com/en/comps/9/{season}/schedule/{season}-Premier-League-Scores-and-Fixtures`
  - League keeperadv: `https://fbref.com/en/comps/9/{season}/keepersadv/Premier-League-Stats` → `{markdown_squads, markdown_players, metadata}`
- Capology: `https://www.capology.com/club/{capologySlug}/salaries/{season}/` → `{markdown, metadata}`. Capology wages are ESTIMATES, not official.
  Capology's Cloudflare NEVER clears in Playwright (challenge loops) — scrape it
  via the firecrawl MCP tool (`firecrawl_scrape`, formats:["markdown"],
  onlyMainContent:false), same as the old project did. `run.py`'s capology
  handler will fail through the browser.
- Understat: `https://understat.com/league/EPL/{startYear}` — data is populated
  by `league.min.js` XHRs, NOT in raw HTML. `session.navigate()` the page then
  read `window.datesData / playersData / teamsData` (league page has no
  `statisticsData`; team pages do).

## Gotchas
- Console is cp1252 — use `python -X utf8` when printing scraped text.
- History markdown bolds title-winning ranks (`**1st**`) — strip `*` when parsing.
- UEFA Cup is canonicalized to "Europa League" (same competition, renamed).
- Old seasons have empty cells for many stat columns (fbref coverage) — rows are
  kept verbatim; UI renders blanks as "—".
- fbref history table vs matchlog occasionally disagree (e.g. shootout legs
  counted as W vs D).
- fbref squad display names: "Manchester Utd" (fbref) vs "Manchester United"
  (understat/capology) — `data/clubs.json` holds the per-source names.

## fbref removed PSxG site-wide
keeper_adv tables exist but PSxG/PSxG+/- sweeper/passing cells are blank in DOM —
Opta feed pulled ~2025. `data/man-utd-psxg-legacy.json` is a MAN UTD ONLY seed
from an old Google Sheet (2017-18+, PL only); other clubs have no PSxG source.
Per-match PSxG is not available anywhere post-removal — don't promise it.

## Coverage limits (fbref's, not bugs)
- Domestic cups (FA Cup, League/EFL Cup) + Charity/Community Shield only exist on
  fbref from ~2014-15 (partially) / 2016-17 (full). Older seasons = league + Europe only.
- xG only from Understat, 2014-15 onward, Premier League only. Null elsewhere.

## Hand-maintained files
- `data/man-utd-squad.json` — wages/contracts for Man Utd ONLY, hand-maintained
  from user's sheet. Edit JSON, don't regenerate. No equivalent exists for
  other clubs (capology.json scrapes are the fallback).
- `data/match-highlights.json` — verified YouTube highlight links, `{matchId: url}`. No script writes it;
  a refresh must leave it alone. Read by `src/site/lib/highlights.ts`, which ignores anything that is not an
  https YouTube video. Matches without an entry link to a YouTube search.
  The key is the id in the match page address: `detailId` when a row has one, otherwise `matchId`.

## Display rules
- **ทศนิยม 2 ตำแหน่งเท่านั้น** — all displayed decimals (per-match stats, xG, %, deltas) use exactly 2 decimal places; rounding is fine. Default `dec = 2` in `src/lib/format.ts`. Integers stay integers.
- **สีทีมชนกัน (match views)** — home team ALWAYS keeps its own club color;
  if home/away hues are indistinguishable (rgb distance < 88), the AWAY side
  is swapped to the first contrasting color from `DISTINCT_PALETTE` in
  `src/components/match/teamColors.ts` (same palette/threshold as
  ClubsCompare's `pickedColorMap`). Never recolor the home side to fix a clash.

## Multi-club build + UI (2026-10)
- Build: `python -X utf8 scripts/build/build_all.py [--club SLUG]` → writes
  `data/built/{slug}/{matches,seasons,keepers,players,teamstats,squad}.json`
  (`teamstats.json` = `{season: {rawFbrefComp: {mp,gls,ga,sh,sot,pk,pkatt,shN,shA,shAN,sota,saves,cs,kN}}}`
  from matchlogs; client sums comps per CompGroup via `teamStatsForGroup`),
  `public/data/{slug}/matchlogs-{season}.json` and per-season
  `{keepers,squad,players}-{season}.json` (lazy-fetched by keepers/squad tabs),
  `data/built/league.json`,
  `data/built/index.json` (slug,name,color,shortName,nameTh,brandLight,brandDark,
  seasons,latest), `data/built/managers.json`.
- Perf: judge tab-nav speed with `npm run build && npm run serve` (production
  static export on :3002 via `scripts/serve_out.py`, which maps Next's flat
  prefetch filenames like `__next.$d$club.X.__PAGE__.txt` to the on-disk
  directory layout — plain `http.server` 404s them). Dev mode compiles routes
  on first hit — not representative.
- Verify: `python -X utf8 scripts/build/verify_man_utd.py`.
- Public UI (redesign, 2026-12-26): code in `src/site/` (`SiteFrame.tsx`, `site.css`, `parts.css`, `lib/`,
  `ui/`), routes in `src/app/(site)/`. Every CSS rule is scoped to `.dx`. Copy is inline, `t('English', 'ไทย')`.
  Address map, rollback and open items: `HANDOFF.md`.
- Routes: `/`, `/{club}[/matches|/misc|/season|/attack|/defense|/squad|/managers|/compare|/history]`,
  `/clubs-compare`, `/players-compare`, `/europe`, `/insights`, `/analyst`, `/tactical-board`, and the
  query-string pages `/match/?id=`, `/player/?club=&p=` (noindex). Club sections are listed in
  `src/site/lib/routes.ts`; the hero and section bar live in the `[club]` layout (`ui/club/Section.tsx`).
- Page data that is not in `public/data` comes from `src/app/data/app/[file]/route.ts` -> `/data/app/*.json`,
  generated by `next build` from `data/built`. The season picker is `?season=` + sessionStorage.
- Finished matches without a file in `public/data/match` (mostly 2000-01..2013-14) get a result-only page:
  `basicMatches` in `src/site/lib/data.ts` -> `/data/app/basic-{0..f}.json` (16 files, by first id character).
  Do not write one file per match for these: `out/` has ~17,600 files and the host allows 20,000.
- `/demo/*` is only a redirect (`functions/demo/[[path]].ts`).
- `src/lib/data.ts` reads `data/built/` per club (react cache). `/admin` is the only page on the Tailwind tokens
  in `globals.css`.
- `data/managers.json` stints (Wikipedia; man-utd has nameTh).
- Legacy `scripts/*.py` + `data/man-utd-*.json` + old `public/data/matchlogs-*.json`
  remain but nothing in `src` imports them.
- Dev: `npm run dev` → http://localhost:3000

## Per-competition player stats (players-comps)
- Raw `data/raw/clubs/{slug}/{season}/players-comps.json` =
  `{comps:[{compId,name,sourceURL,markdown_standard|shooting|keeper|playingTime}]}`
  from `https://fbref.com/en/squads/{id}/{season}/c{compId}/{Club}-Stats-{Comp}`
  (c9 PL, c514 FA Cup, c690 EFL Cup, c8 CL, c19 EL, c882 Conference League).
- Scraped via firecrawl (Playwright CF-blocked): job list `tmp/pc_jobs.py`
  (comps from matches.json), saver `scripts/scrape/players_comps_save.py <overflow content.txt>`.
  `run.py --types players-comps` exists but needs the browser to clear CF.
- Build → `players.json` seasons[].byComp, `keepers.json` perGkComp; client merges
  per CompGroup (`mergedPlayersForGroup`, `mergedGkRows` in src/lib/stats.ts).
- fbref writes Conference League as "Conf Lg" — canonicalized in
  `scripts/build/common.py` COMP_MAP and TS `FBREF_COMP_CANON`.
- Qualifying-only Europa pages have no stats table (5 known gaps) — UI falls back.

## Refreshing the current season
**"อัพเดตข้อมูล" ALWAYS includes the tactical step** — after scrape+build,
backfill `data/raw/tactical/{matchId}.json` for every match in
`data/built/*/matches.json` (date <= today) that lacks one, via
`scripts/tactical/build_tactical.py`. This is what feeds the Territory
Heatmap / pass network / momentum sections. Mandatory section in
`scripts/REFRESH_RUNBOOK.md`; do not skip it even when the match refresh
finds NOTHING_NEW.

Re-scrape ALL types for every club in the in-progress season (schedule,
shooting, keeper, misc, players, keeper-squad + league table/fixtures/
understat) with maxAge:0 on firecrawl calls, then run build_all.py. Schedules
alone leave stale stat rows.

**Real weekly flow = firecrawl, agent-driven; follow `scripts/REFRESH_RUNBOOK.md`.**
`run.py`/Playwright is currently blocked by fbref's Cloudflare and Understat is blocked too
(xG stays null for new matches). The per-matchweek helper scripts live in `tmp/` (gitignored):
`mw10_jobs.py` (builds `tmp/fc_jobs.json`), `mw11_save.py --scan` (overflow -> `data/raw`).
`python -X utf8 scripts/refresh.py --validate-only` is the gate before pushing: it fails when
a club's played PL matches differ from its MP in the league table (stale firecrawl cache),
when scores are empty, or when built files are missing. Its scrape steps (`--execute`) still
target `run.py` and only work if Cloudflare ever clears. Roll back a bad build:
`git checkout -- data/built public/data`.

## Deploy (Cloudflare Pages)
- Project `eplstats` → https://eplstats.pages.dev — git-connected to
  github.com/pchr-pyl/eplstats (public); every push to `main` triggers a
  Cloudflare build (`npm run build`, output `out/`, Node from `.nvmrc`).
- `npm run deploy` = local `next build` + postbuild + `wrangler pages deploy`
  — still works as an immediate manual deploy without pushing.
- postbuild `scripts/flatten_prefetch.mjs` copies the RSC prefetch payload
  dirs (`__next.<seg>/...`) to their flat dot-joined names — static hosts
  can't remap like serve_out.py.
- Free-plan limits: ≤20,000 files, ≤25 MiB per file.
- Cloudflare builds run npm@10 — if you touch package-lock.json, regenerate
  it with `npx npm@10 install --package-lock-only` or `npm ci` fails there.
- Refresh flow: scrape → `python -X utf8 scripts/build/build_all.py` → commit
  + push (auto-deploys) or `npm run deploy` to skip git.

## Feedback + admin (Pages Functions + D1/KV)
- `functions/api/` — Pages Functions served alongside `out/`: `POST /api/feedback`
  (multipart; optional `image` file → KV, key in `feedback.image`),
  `POST /api/track` (sendBeacon pageviews), `POST /api/admin/login`,
  `GET /api/admin/feedback`, `GET /api/admin/stats`, `GET /api/img/{key}`
  (auth-gated image fetch). Files starting `_` are not routed.
- `wrangler.toml` binds D1 `eplstats-feedback` as `DB` (tables: `feedback`,
  `pageviews`; schema in `scripts/schema-feedback.sql`) and KV
  `FEEDBACK_IMAGES` as `IMG`. Applies to both git-connected builds and
  `wrangler pages deploy`.
- `/admin` = static client page (login → Bearer token in sessionStorage).
  Auth fails CLOSED: there are NO default credentials. Set Pages secrets `ADMIN_EMAIL`,
  `ADMIN_PASSWORD` and `ADMIN_SECRET` (random, >=16 chars, different from the password) —
  unset/weak config = login returns 503 and all tokens are rejected. Login allows 5 failures
  per IP per 15 min (429), best-effort via the edge Cache (per data centre). Set them with
  `npx wrangler pages secret put ADMIN_PASSWORD --project-name eplstats` (same for the others).
- Local test: `wrangler d1 execute eplstats-feedback --local --file=scripts/schema-feedback.sql`
  then `npx wrangler pages dev out`.
- Agent workflow ("check feedback"): read items straight from prod —
  `wrangler d1 execute eplstats-feedback --remote --command="SELECT id,type,status,message,page,image,created_at FROM feedback WHERE status='new' ORDER BY id"`;
  attached image via `wrangler kv key get <image-key> --binding IMG --remote > file.png`.
  After fixing + deploying, close out with
  `UPDATE feedback SET status='done' WHERE id IN (...)` (in-progress/done/wontfix).
- pageviews v2 columns (visitor/device/country/lang/theme):
  `scripts/migrate-pageviews-v2.sql`. Deploy order matters — run it on
  `--remote` BEFORE deploying code that reads/writes the new columns,
  otherwise /api/track inserts and /api/admin/stats queries fail.
- visitor hash: first 16 hex of SHA-256(`${thaiDate}|${CF-Connecting-IP}|${ua}|${visitorSalt}`)
  — daily-rotating on the Thai date, so "visitors" are per-day uniques;
  the raw IP is never stored.
- `/admin/site-data.json` — build-time static JSON from `src/lib/siteStats.ts`
  (route `src/app/admin/site-data.json/route.ts`, `dynamic = 'force-static'`):
  club counts, played/upcoming rows, xG coverage, stale-club and
  past-unplayed checks. Public, no secrets.

## Insights storylines (2026-11)
- `scripts/build/build_storylines.py` (auto-run at the end of `build_all.py`) writes
  `data/built/storylines.json` (read by `src/lib/storylines.ts`) and
  `data/built/storylines-fb.md` (Thai Facebook captions, copy-paste).
- Start vs history: first N PL games this season vs first N of every PL season of that club (2014-15+).
  Best/worst flags need >= 3 earlier seasons; "since" flags need >= 4.
- Manager tracker: current spell vs up to 4 previous non-interim spells starting in DB coverage,
  each over its first N PL games. Best/worst headlines are strict (ties never claimed) and need N >= 5.
- Headlines feed only the Facebook caption file (no on-page section).
- On the site: `/insights/?view=ranks` and `?view=then` (`src/site/ui/{InsightsRanks,InsightsPast}.tsx`);
  the old `#rank-table`, `#start-history`, `#manager-tracker` links still open them.

## Match tactical data (WhoScored + FotMob, 2026-11)
- `scripts/tactical/build_tactical.py <fbrefMatchId> [--ws-id N] [--fm-id N]` →
  `data/raw/tactical/{fbrefMatchId}.json` (Match Tactical Dashboard payload:
  passNetwork, momentum, territory, teamStats, shots, leaders). Raw API/page
  caches live in `data/raw/tactical/_src/` (gitignored-able; large).
- Sources: WhoScored `matchCentreData` (events w/ x,y,endX,endY — pass network,
  territory, defensive actions) + FotMob `/api/data/matchDetails` (shotmap xG,
  momentum, team stats, player xG/xA). fbref is blocked for bots; WS is too —
  both go through Firecrawl `rawHtml` scrape (`FIRECRAWL_API_KEY`, falls back
  to `~/.claude.json` mcpServers.firecrawl.env). `extract_ws_args.js` (node)
  pulls the `require.config.params["args"]` literal out of the WS `/live` page.
- Coordinate conventions (verified): WS/FotMob events are attack-normalised per
  team — x 0=own goal→100=opp goal; WS y≈81 = attacker's left. Output
  passNetwork/shots use per-team attack frame, y_out = 100 - y_ws (0=left).
  territory.grid is unified in the HOME attack frame (away rotated 180°),
  cell = (home-away)/(home+away) in [-1,+1], + = home territory.
- Pass edges are DIRECTIONAL passer→receiver (`edgeMode` field), receiver
  resolved via pass endX/endY → next same-team touch coords (tol 6, ≤4s
  fallback); only pairs >= 3 kept. Pass-network window = 0' until each team's
  FIRST substitution minute (any half), else HT.
- defActions = Tackle + Interception + Clearance + BallRecovery + successful
  Aerial (WS has no clean "duel won" event). leaders.xg/xa from FotMob
  playerStats; defActions leaders from WS counts.
- WS match-id auto-map works ONLY for PL 2026-27 (`WS_PL_2026_27_URL` fixtures
  page → slug map cached in `_src/ws-fixtures.json`). Older seasons + cups
  (FA Cup, EFL Cup, Europe) need their WS season URL added or `--ws-id`.
  FotMob side auto-detects by date+teams across all leagues.
- FotMob `/api/data/*` intermittently 401s (IP block / new auth). Since
  2026-12-03 `build_tactical.py` auto-falls back to WhoScored-only output on
  FotMob failure — passNetwork/territory/defActions leaders only; shots, xG,
  momentum and teamStats stay empty (UI falls back to fbref/Understat data).
  Force with `--no-fotmob`, or re-run without it once FotMob unblocks to fill
  the FotMob-sourced fields.
- Tactical data is a SEPARATE fetch from the weekly scrape→build flow: it does
  not come from `data/raw/clubs/*` scrapes. MANDATORY on every "ดึงข้อมูล" /
  "อัพเดตข้อมูล" / refresh — do the FULL sequence, not partial:
  1. scrape → `build_all.py` → `refresh.py --validate-only` (usual flow)
  2. tactical: scan ALL `data/built/*/matches.json` matchIds with date <= today
     that lack `data/raw/tactical/{matchId}.json` (not only the newest
     matchweek — backfill any gaps) and run
     `python -X utf8 scripts/tactical/build_tactical.py <matchId>` for each
     (auto WS-id for PL 2026-27; `--ws-id`/`--no-fotmob` as needed; FotMob 401
     falls back to WhoScored-only automatically)
  3. `python -X utf8 scripts/build/merge_tactical.py` so
     `public/data/match/{matchId}.json` picks up the new files
  4. commit + push everything together
  See `scripts/REFRESH_RUNBOOK.md` "Tactical data" section.
