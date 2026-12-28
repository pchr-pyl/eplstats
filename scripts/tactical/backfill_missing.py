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
    args = ap.parse_args()
    today = date.today().isoformat()
    matches = {}
    for path in (ROOT / "data" / "built").glob("*/matches.json"):
        for row in json.loads(path.read_text(encoding="utf-8")):
            mid = row.get("matchId")
            if (row.get("season") == args.season
                    and row.get("date") and row["date"] <= today and mid):
                matches[mid] = row
    missing = [mid for mid in sorted(matches)
               if not (ROOT / "data" / "raw" / "tactical" / f"{mid}.json").exists()]
    failures = []
    for i, mid in enumerate(missing, 1):
        result = subprocess.run(PY + ["scripts/tactical/build_tactical.py", mid], cwd=ROOT)
        if result.returncode:
            failures.append(mid)
        print(f"tactical backfill {i}/{len(missing)} {mid}: {'ok' if result.returncode == 0 else 'gap'}",
              flush=True)
    print(f"tactical backfill season={args.season}: existing={len(matches)-len(missing)} "
          f"attempted={len(missing)} failed={len(failures)}")
    if failures:
        print("remaining IDs: " + ", ".join(failures))
    return 0


if __name__ == "__main__":
    sys.exit(main())
