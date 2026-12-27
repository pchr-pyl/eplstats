# Handoff: EPL Stats redesign on the main site

Updated 2026-12-26. Production: https://eplstats.pages.dev (Cloudflare Pages project `eplstats`,
built from every push to `main`).

## State
- The redesign that was built under `/demo` is the public site. The old interface is gone from the code.
- Code: `src/site/` (`SiteFrame.tsx`, `site.css`, `parts.css`, `lib/`, `ui/`). Routes: `src/app/(site)/`.
  `/admin` is separate and keeps its own Tailwind look (`src/app/admin/`, `src/components/admin/`).
- Page data beyond `public/data` is generated at build time by `src/app/data/app/[file]/route.ts`
  into `/data/app/*.json`. It reads `data/built` and `public/data`, so a data refresh needs no extra step.
- `/demo` no longer exists. `functions/demo/[[path]].ts` sends `/demo` and everything below it to the
  matching main address with the query kept (301). It is the only file that still knows about `/demo`.

## Addresses
| Address | Shows |
| --- | --- |
| `/` | table, results, leaders |
| `/{club}/` | the chosen season |
| `/{club}/season/` | that season in figures, home and away, charts, every match |
| `/{club}/matches/`, `/misc/` | results and match logs; `/misc/` opens on fouls and cards |
| `/{club}/attack/`, `/defense/`, `/squad/`, `/managers/`, `/compare/` | same subjects as before |
| `/{club}/history/` | all seasons (the old club overview); new address, in the sitemap |
| `/clubs-compare/`, `/players-compare/`, `/europe/`, `/insights/`, `/analyst/`, `/tactical-board/` | as before |
| `/match/?id=`, `/player/?club=&p=&season=` | one static page each, `noindex`, not in the sitemap |

Older shared links still work: `?match=` opens the match page; `?clubs=&season=` and `?sa=&a=&sb=&b=`
are unchanged; `#rank-table`, `#start-history`, `#h2h` and similar open the right section.

## Refresh
- `scripts/REFRESH_RUNBOOK.md` is unchanged in what it scrapes and builds; it only touches data.
- Always `git pull --ff-only origin main` before a refresh and publish by pushing. A manual
  `npm run deploy` from a checkout that is behind `main` would publish an older design.

## Rollback
- Last production before the switch: deployment `bf747466-89bd-415c-9647-85a3a1b28b9b`, commit `9275b98d`
  (https://bf747466.eplstats.pages.dev).
- To go back: Cloudflare dashboard, eplstats, Deployments, that deployment, "Rollback". Or `git revert` the
  redesign commits and push; do not force-push, later data commits must stay.

- The first redesign deployment is commit `6f6e3683`; it still carried `/demo` and the old components.

## Manager photos
- `/{club}/managers/` frames every portrait by the face, using `data/manager-photo-focus.json`. After adding or replacing
  files in `public/images/managers/`, run `scripts/build/manager_photo_focus.py` (instructions at the top of the file;
  `--check` lists photos not measured yet). An unmeasured photo still shows, only less evenly framed.
- A manager without a photo gets a jacket with their initials. Photo credits sit beside the large portrait and in the
  "Photo credits" list at the foot of the page.

## Open
- Crests for opponents outside the 51 Premier League clubs: `data/opponent-crests.json` maps every opponent name in
  the data to a file in `public/logos/`, read by `src/site/lib/crests.ts`; origins are in `data/opponent-crest-sources.csv`.
  A new opponent shows a plain ring until its name is added there.
- Understat has no xG for the newest matches; the pages say so.
