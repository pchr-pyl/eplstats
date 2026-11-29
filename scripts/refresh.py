"""Weekly data refresh orchestrator for the current Premier League season.

Wraps the existing scrape + build scripts in the right order and checks the
result. It does NOT change any existing script, and it NEVER deploys.

Default is a DRY RUN: prints the plan and runs the read-only validation on the
data that is already built. Nothing is scraped or written until --execute.

Usage (run on the machine that has Playwright + Chrome, not in a sandbox):
  python -X utf8 scripts/refresh.py                  # dry run: plan + validate
  python -X utf8 scripts/refresh.py --validate-only  # only validate data/built
  python -X utf8 scripts/refresh.py --execute        # scrape -> build -> validate
  python -X utf8 scripts/refresh.py --execute --skip-scrape   # rebuild only
  python -X utf8 scripts/refresh.py --execute --season 2026-2027

Safety:
  - Before --execute scrapes, a baseline (played matches + file sizes per club)
    is saved to tmp/refresh-baseline.json. After the build, validation fails if
    any club has fewer played matches than before or a built file shrank >20%.
  - run.py --refresh keeps the old raw file when a fetch fails.
  - Roll back a bad build with: git checkout -- data/built public/data
  - Deploy stays manual: npm run deploy

KNOWN LIMIT (2026-11): the scrape steps below use run.py / Playwright, which
fbref's Cloudflare currently blocks (see tmp/WORKSTATE.md), and Understat is
blocked too. The REAL weekly refresh goes through firecrawl driven by an agent -
follow scripts/REFRESH_RUNBOOK.md. The part of this script that is in daily use is
--validate-only (and --skip-scrape --execute for build + validate).
Not covered: Capology salaries (capology_save.py).
"""

import argparse
import json
import subprocess
import sys
import time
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
        s += [
            ("league scrape", PY + ["scripts/scrape/run.py", "--league",
             "--types", "table,fixtures,keeperadv,understat",
             "--seasons", season, "--refresh"]),
            ("club scrape", PY + ["scripts/scrape/run.py", "--club", "all",
             "--types", "schedule,shooting,keeper,misc,players,keeper-squad",
             "--seasons", season, "--refresh"]),
            ("understat match details", PY + ["scripts/scrape/understat_matches.py",
             "--season", season]),
            ("fbref match reports", PY + ["scripts/scrape/matches.py",
             "--season", season]),
        ]
    s.append(("build", PY + ["scripts/build/build_all.py"]))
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
