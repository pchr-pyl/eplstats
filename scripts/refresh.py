"""Weekly data refresh orchestrator for the current Premier League season.

Default is a DRY RUN: prints the plan and validates the data already built.
`--execute` refreshes verified Opta results, uses Firecrawl v2 for FBref when
configured, builds, validates, backfills available current-season tactical data,
and merges it. Deployment remains a separate step.

Usage:
  python -X utf8 scripts/refresh.py                  # dry run: plan + validate
  python -X utf8 scripts/refresh.py --validate-only  # only validate data/built
  python -X utf8 scripts/refresh.py --execute        # scrape -> build -> validate
  python -X utf8 scripts/refresh.py --execute --skip-scrape   # rebuild only
  python -X utf8 scripts/refresh.py --execute --season 2026-2027

Safety:
  - Before --execute scrapes, a baseline (played matches + file sizes per club)
    is saved to tmp/refresh-baseline.json. After the build, validation fails if
    any club has fewer played matches than before or a built file shrank >20%.
  - Firecrawl failure keeps old raw data; the independent Opta result file remains intact.
  - Roll back a bad build with: git checkout -- data/built public/data
  - Deploy stays manual: npm run deploy

Not covered: Capology salaries (capology_save.py). FBref stat scraping requires a configured Firecrawl v2 key;
the public Opta FT and FotMob retry steps still run without it.
"""

import argparse
import json
import re
import subprocess
import sys
import time
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
BUILT = DATA / "built"
BASELINE = ROOT / "tmp" / "refresh-baseline.json"
PY = [sys.executable, "-X", "utf8"]

SHRINK_LIMIT = 0.80   # built file must stay >= 80% of its baseline size
SPREAD_LIMIT = 3      # max gap in played PL matches between clubs (postponements)
BUILT_FILES = ["matches.json", "seasons.json", "keepers.json", "players.json",
               "teamstats.json", "squad.json"]


def load_clubs():
    return json.loads((DATA / "clubs.json").read_text(encoding="utf-8"))


def current_season(clubs):
    return max(s for c in clubs for s in c["seasons"])


def steps(season, skip_scrape):
    s = []
    if not skip_scrape:
        s.append(("Opta results + Firecrawl v2 refresh",
                  PY + ["scripts/scrape/firecrawl_refresh.py", "--season", season,
                        "--no-build"]))
    s.append(("build", PY + ["scripts/build/build_all.py", "--season", season]))
    if not skip_scrape:
        s.append(("match consistency", PY + ["scripts/build/check_matches.py", "--season", season]))
        s.append(("tactical backfill", PY + ["scripts/tactical/backfill_missing.py", "--season", season]))
        s.append(("tactical merge", PY + ["scripts/build/merge_tactical.py"]))
    return s


def snapshot(clubs, season):
    snap = {}
    for c in clubs:
        if season not in c["seasons"]:
            continue
        d = BUILT / c["slug"]
        info = {"played": None, "files": {}}
        mp = d / "matches.json"
        if mp.exists():
            try:
                rows = json.loads(mp.read_text(encoding="utf-8"))
                info["played"] = sum(1 for r in rows if r.get("season") == season
                                     and r.get("competition") == "Premier League"
                                     and r.get("result"))
            except Exception:
                info["played"] = None
        for f in BUILT_FILES:
            p = d / f
            if p.exists():
                info["files"][f] = p.stat().st_size
        snap[c["slug"]] = info
    return snap


def validate(clubs, season, baseline):
    errors, warns = [], []
    pl = [c for c in clubs if season in c["seasons"]]
    if len(pl) != 20:
        warns.append(f"{season}: {len(pl)} clubs in clubs.json (expected 20)")
    played = {}
    xg_gap = {}
    for c in pl:
        slug, d = c["slug"], BUILT / c["slug"]
        for f in ("matches.json", "seasons.json", "teamstats.json"):
            p = d / f
            if not p.exists():
                errors.append(f"{slug}: missing {f}")
                continue
            try:
                json.loads(p.read_text(encoding="utf-8"))
            except Exception as e:
                errors.append(f"{slug}: {f} is not valid JSON ({e})")
        mp = d / "matches.json"
        if not mp.exists():
            continue
        try:
            rows = [r for r in json.loads(mp.read_text(encoding="utf-8"))
                    if r.get("season") == season and r.get("competition") == "Premier League"]
        except Exception:
            continue
        done = [r for r in rows if r.get("result")]
        played[slug] = len(done)
        no_xg = sum(1 for r in done if r.get("xg") is None)
        xg_gap[slug] = (no_xg, len(done))
        bad = sum(1 for r in done if r.get("gf") is None or r.get("ga") is None)
        if bad:
            errors.append(f"{slug}: {bad} played matches with empty score")
    # Freshness: every club's played PL matches must equal its MP in the league table
    # built from fbref's table page (catches stale firecrawl/cache pages, which are
    # stale for ALL clubs at once and so are invisible to the spread check).
    try:
        league = json.loads((BUILT / "league.json").read_text(encoding="utf-8"))
        table = {r["slug"]: r["mp"] for r in league["seasons"].get(season, [])}
    except Exception as e:
        table = {}
        warns.append(f"cannot read league.json for freshness check ({e})")
    for slug, n in played.items():
        if slug in table and table[slug] != n:
            errors.append(f"{slug}: matches.json has {n} played PL matches but "
                          f"league table says MP={table[slug]} (stale page?)")
    miss = sum(a for a, _ in xg_gap.values())
    if miss:
        worst = max(xg_gap.items(), key=lambda kv: kv[1][0])
        warns.append(f"{miss} played PL matches without xG across {sum(1 for a, _ in xg_gap.values() if a)} clubs "
                     f"(worst: {worst[0]} {worst[1][0]}/{worst[1][1]}); usually Understat lag on the latest matchweek")
    if played:
        lo, hi = min(played.values()), max(played.values())
        if hi - lo > SPREAD_LIMIT:
            warns.append(f"played PL matches differ by {hi - lo} between clubs "
                         f"(min {lo}, max {hi}) - a club may be stale")
    # Verified Opta finals are publication gates for both club pages and the
    # homepage matchweek snapshots. Missing xG/details remain visible warnings.
    opta_path = DATA / "raw" / "league" / season / "analyst-results.json"
    if opta_path.exists():
        try:
            opta = json.loads(opta_path.read_text(encoding="utf-8")).get("matches", [])
            club_rows = {}
            for c in pl:
                p = BUILT / c["slug"] / "matches.json"
                if p.exists():
                    for row in json.loads(p.read_text(encoding="utf-8")):
                        if row.get("season") == season and row.get("competition") == "Premier League":
                            club_rows[(c["slug"], row.get("date"))] = row
            mw_path = ROOT / "public" / "data" / "league-mw" / f"{season}.json"
            mw_rows = {}
            if mw_path.exists():
                for week in json.loads(mw_path.read_text(encoding="utf-8")).get("weeks", []):
                    for row in week.get("matches", []):
                        mw_rows[(row.get("date"), row.get("home"), row.get("away"))] = row
            recent_cutoff = (date.today() - timedelta(days=21)).isoformat()
            recent_missing_details = 0
            recent_missing_xg = 0
            for result in opta:
                if result.get("status") != "Played" or not result.get("ft"):
                    continue
                date_ = result.get("date")
                home, away = result.get("homeSlug"), result.get("awaySlug")
                h, a = result["ft"].get("home"), result["ft"].get("away")
                for slug, gf, ga in ((home, h, a), (away, a, h)):
                    row = club_rows.get((slug, date_))
                    if not row or row.get("gf") != gf or row.get("ga") != ga:
                        errors.append(f"{slug} {date_}: built club result disagrees with Opta {h}-{a}")
                hr, ar = club_rows.get((home, date_)), club_rows.get((away, date_))
                if hr and ar and hr.get("xg") is not None and ar.get("xg") is not None:
                    if hr.get("xgSource") != ar.get("xgSource"):
                        errors.append(f"{date_} {home}-{away}: club xG rows mix providers "
                                      f"({hr.get('xgSource')} vs {ar.get('xgSource')})")
                    if (abs(float(hr["xg"]) - float(ar.get("xga", -999))) > 0.011
                            or abs(float(hr.get("xga", -999)) - float(ar["xg"])) > 0.011):
                        errors.append(f"{date_} {home}-{away}: club xG/xGA sides disagree")
                    source_name, source_url = hr.get("xgSource"), hr.get("xgSourceURL") or ""
                    if source_name == "Understat" and "understat.com" not in source_url:
                        errors.append(f"{date_} {home}-{away}: Understat xG has invalid source URL")
                    if source_name == "FotMob" and "fotmob.com" not in source_url:
                        errors.append(f"{date_} {home}-{away}: FotMob xG has invalid source URL")
                mw = mw_rows.get((date_, home, away))
                expected = f"{h}–{a}"
                if not mw or mw.get("score") != expected:
                    errors.append(f"league-mw {date_} {home}-{away}: expected Opta score {expected}")
                elif not mw.get("detailId") and date_ >= recent_cutoff:
                    recent_missing_details += 1
                for slug in (home, away):
                    row = club_rows.get((slug, date_))
                    if row and row.get("xg") is None and date_ >= recent_cutoff:
                        recent_missing_xg += 1
            # MatchView accepts fbref ids and FotMob detail ids. Validate the
            # published references and their payloads here so refresh cannot
            # publish homepage links that render the match-load fallback.
            detail_ids = set()
            for week in json.loads(mw_path.read_text(encoding="utf-8")).get("weeks", []):
                for row in week.get("matches", []):
                    detail_id = row.get("detailId") or row.get("matchId")
                    if not detail_id:
                        continue
                    if not re.fullmatch(r"(?:[0-9a-f]{8}|fotmob-\d+)", detail_id):
                        errors.append(f"league-mw match {detail_id}: unsupported match page id")
                        continue
                    if detail_id in detail_ids:
                        continue
                    detail_ids.add(detail_id)
                    detail_path = ROOT / "public" / "data" / "match" / f"{detail_id}.json"
                    if not detail_path.exists():
                        errors.append(f"league-mw match {detail_id}: match page payload missing")
                        continue
                    try:
                        detail = json.loads(detail_path.read_text(encoding="utf-8"))
                        if detail.get("id") != detail_id:
                            errors.append(f"league-mw match {detail_id}: page payload id mismatch")
                    except Exception as e:
                        errors.append(f"league-mw match {detail_id}: invalid page payload ({e})")
            if recent_missing_details:
                warns.append(f"{recent_missing_details} recent confirmed matches lack FotMob detail links; scores retained and retried next refresh")
            if recent_missing_xg:
                warns.append(f"{recent_missing_xg} recent club match rows lack xG after FotMob/Understat retries; scores retained")
            audit_path = BUILT / "post-match-completeness" / f"{season}.json"
            if audit_path.exists():
                audit = json.loads(audit_path.read_text(encoding="utf-8"))
                summary = audit.get("summary") or {}
                unresolved = [f for f in audit.get("fixtures", []) if f.get("missing")]
                if unresolved:
                    examples = "; ".join(
                        f"{f['date']} {f['home']}-{f['away']} [{','.join(f['missing'])}]"
                        for f in unresolved[:5])
                    warns.append(f"post-match completeness has {len(unresolved)} unresolved FT fixtures "
                                 f"({summary.get('unresolvedFields', 0)} fields); automatic refresh will retry; "
                                 f"examples: {examples}")
            else:
                warns.append(f"post-match completeness audit missing for {season}; rebuild is needed")
        except Exception as e:
            errors.append(f"cannot validate Opta result reconciliation ({e})")
    if baseline:
        for slug, old in baseline.items():
            new = snapshot(clubs, season).get(slug)
            if not new:
                errors.append(f"{slug}: gone after build")
                continue
            if old["played"] is not None and (new["played"] or 0) < old["played"]:
                errors.append(f"{slug}: played matches dropped {old['played']} -> {new['played']}")
            for f, size in old["files"].items():
                ns = new["files"].get(f)
                if ns is None:
                    errors.append(f"{slug}: {f} disappeared")
                elif size and ns < size * SHRINK_LIMIT:
                    errors.append(f"{slug}: {f} shrank {size} -> {ns} bytes")
    return errors, warns, played


def report(errors, warns, played):
    if played:
        print(f"  played PL matches per club: min {min(played.values())}, "
              f"max {max(played.values())}, clubs {len(played)}")
    for w in warns:
        print(f"  WARN  {w}")
    for e in errors:
        print(f"  ERROR {e}")
    print("  validation:", "FAILED" if errors else "OK",
          f"({len(errors)} errors, {len(warns)} warnings)")


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--season", help="YYYY-YYYY (default: latest in clubs.json)")
    ap.add_argument("--execute", action="store_true",
                    help="actually run the steps (default is a dry run)")
    ap.add_argument("--skip-scrape", action="store_true", help="rebuild only")
    ap.add_argument("--validate-only", action="store_true")
    args = ap.parse_args()

    clubs = load_clubs()
    season = args.season or current_season(clubs)
    print(f"season: {season}   mode: "
          f"{'EXECUTE' if args.execute and not args.validate_only else 'dry run'}")

    baseline = None
    if BASELINE.exists() and not args.execute:
        baseline = json.loads(BASELINE.read_text(encoding="utf-8"))

    if not args.validate_only:
        plan = steps(season, args.skip_scrape)
        print("plan:")
        for i, (name, cmd) in enumerate(plan, 1):
            print(f"  {i}. {name}: {' '.join(cmd[len(PY):])}")
        if args.execute:
            BASELINE.parent.mkdir(exist_ok=True)
            baseline = snapshot(clubs, season)
            BASELINE.write_text(json.dumps(baseline), encoding="utf-8")
            print(f"baseline saved: {BASELINE.relative_to(ROOT)}")
            for i, (name, cmd) in enumerate(plan, 1):
                print(f"\n[{i}/{len(plan)}] {name}", flush=True)
                t = time.time()
                rc = subprocess.run(cmd, cwd=ROOT).returncode
                print(f"  -> exit {rc} in {time.time() - t:.0f}s", flush=True)
                if rc != 0:
                    print("STOPPED: a step failed. Nothing after it was run.\n"
                          "Raw files are kept (scrape is resumable); re-run to continue.\n"
                          "If build_all had already started: git checkout -- data/built public/data")
                    return 1

    print("\nvalidation:")
    errors, warns, played = validate(clubs, season, baseline)
    report(errors, warns, played)
    if errors:
        return 1
    if args.execute:
        print("\nNext: review `git diff --stat`, run `npm run build`, then `npm run deploy`.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
