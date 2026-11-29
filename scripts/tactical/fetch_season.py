"""Batch-build tactical JSONs for every finished fbref match of a season.

    python -X utf8 scripts/tactical/fetch_season.py --season 2026-2027
    python -X utf8 scripts/tactical/fetch_season.py --season 2026-2027 --comp "Premier League"
    python -X utf8 scripts/tactical/fetch_season.py --season 2026-2027 --comp "Premier League" --limit 5

Resumable: skips matches that already have data/raw/tactical/{matchId}.json.
Failures are appended to data/raw/tactical/_src/fetch-log.jsonl.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "tactical"))

import build_tactical as bt  # noqa: E402

RAW_MATCHES = ROOT / "data" / "raw" / "matches"
TACTICAL_DIR = ROOT / "data" / "raw" / "tactical"
LOG_FILE = TACTICAL_DIR / "_src" / "fetch-log.jsonl"


def iter_matches(season: str, comp_filter: str | None):
    sdir = RAW_MATCHES / season
    if not sdir.exists():
        raise SystemExit(f"no such season dir: {sdir}")
    for fp in sorted(sdir.glob("*.json")):
        try:
            d = json.loads(fp.read_text(encoding="utf-8"))
        except Exception:
            continue
        sb = d.get("scorebox") or {}
        home = (sb.get("home") or {}).get("name")
        away = (sb.get("away") or {}).get("name")
        date = sb.get("date") or (d.get("metadata") or {}).get("date")
        comp = sb.get("competition") or ""
        hs, as_ = (sb.get("home") or {}).get("score"), \
            (sb.get("away") or {}).get("score")
        if hs is None or as_ is None:
            continue  # unplayed fixture
        if not (home and away and date):
            continue
        if comp_filter and comp_filter.lower() not in comp.lower():
            continue
        yield fp.stem, {"date": date, "homeTeam": home, "awayTeam": away,
                        "competition": comp}


def log_result(entry: dict):
    LOG_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(LOG_FILE, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", default="2026-2027")
    ap.add_argument("--comp", default=None,
                    help="competition substring filter, e.g. 'Premier League'")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--retries", type=int, default=2)
    ap.add_argument("--sleep", type=float, default=1.0,
                    help="seconds between matches")
    args = ap.parse_args()

    api_key = bt.load_api_key()
    ok = skipped = failed = 0
    failures = []

    for mid, info in iter_matches(args.season, args.comp):
        dest = TACTICAL_DIR / f"{mid}.json"
        if dest.exists():
            skipped += 1
            continue
        if args.limit and ok + failed >= args.limit:
            break
        bt.log(f"[{ok + failed + 1}] {mid} {info['date']} "
               f"{info['homeTeam']} vs {info['awayTeam']} ({info['competition']})")
        err = None
        for attempt in range(args.retries + 1):
            try:
                bt.build_match(mid, info, api_key=api_key)
                err = None
                break
            except (RuntimeError, SystemExit) as e:
                err = str(e)
            except Exception as e:  # network/parse surprises
                err = f"{type(e).__name__}: {e}"
            if attempt < args.retries:
                time.sleep(5 * (attempt + 1))
        if err is None:
            ok += 1
            log_result({"matchId": mid, **info, "status": "ok"})
        else:
            failed += 1
            failures.append((mid, info, err))
            log_result({"matchId": mid, **info, "status": "fail", "error": err})
            bt.log(f"  FAIL: {err}")
        time.sleep(args.sleep)

    print(f"\nDone: {ok} built, {skipped} already existed, {failed} failed.")
    if failures:
        print("Failures:")
        for mid, info, err in failures:
            print(f"  {mid} {info['date']} {info['homeTeam']} vs "
                  f"{info['awayTeam']}: {err[:120]}")
    print(f"Log: {LOG_FILE}")


if __name__ == "__main__":
    main()
