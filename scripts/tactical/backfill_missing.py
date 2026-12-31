"""Backfill missing tactical files for a season's played PL matches.

Individual source failures are nonfatal; `merge_tactical.py` still merges every
available file and the summary names the remaining gaps.
"""

import argparse
import json
import subprocess
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PY = [sys.executable, "-X", "utf8"]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--season", required=True)
    ap.add_argument("--match", action="append", help="Only backfill this public match id (repeatable)")
    args = ap.parse_args()
    today = date.today().isoformat()
    matches = {}
    for path in (ROOT / "data" / "built").glob("*/matches.json"):
        for row in json.loads(path.read_text(encoding="utf-8")):
            # Some recent Opta-confirmed fixtures have no FBref match report
            # id yet, but do have a durable FotMob detail id. Tactical payloads
            # use that id as their public match key and can still map to WS.
            mid = row.get("matchId") or row.get("detailId")
            if (row.get("season") == args.season
                    and row.get("date") and row["date"] <= today and mid):
                matches[mid] = row
    requested = set(args.match or [])
    unknown = requested - matches.keys()
    if unknown:
        print("match ids not found in built season: " + ", ".join(sorted(unknown)))
        return 1
    def has_complete_ws_fields(mid):
        path = ROOT / "data" / "raw" / "tactical" / f"{mid}.json"
        if not path.exists():
            return False
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return False
        network = data.get("passNetwork") or {}
        passing = all((network.get(side) or {}).get("nodes")
                      for side in ("home", "away"))
        territory = bool((data.get("territory") or {}).get("grid"))
        return passing and territory

    missing = [mid for mid in sorted(matches)
               if (not requested or mid in requested)
               and not has_complete_ws_fields(mid)]
    failures = []
    for i, mid in enumerate(missing, 1):
        result = subprocess.run(PY + ["scripts/tactical/build_tactical.py", mid], cwd=ROOT)
        if result.returncode:
            failures.append(mid)
        print(f"tactical backfill {i}/{len(missing)} {mid}: {'ok' if result.returncode == 0 else 'gap'}",
              flush=True)
    print(f"tactical backfill season={args.season}: complete={len(matches)-len(missing)} "
          f"missing-or-incomplete retried={len(missing)} failed={len(failures)}")
    if failures:
        print("remaining IDs: " + ", ".join(failures))
    return 0


if __name__ == "__main__":
    sys.exit(main())
