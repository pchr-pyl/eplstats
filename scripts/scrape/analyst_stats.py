"""Scrape The Analyst (theanalyst.com / Opta) PL season-to-date stats.

Fetches the competition stats page to discover the current `tmcl`
competition id, then downloads the public dataviz JSON feeds:

  team-stats.json    -> data/raw/league/{season}/analyst-team.json
  player-stats.json  -> data/raw/league/{season}/analyst-player.json

Current season only — the endpoint has no historical-season pattern.

Usage:
  python -X utf8 scripts/scrape/analyst_stats.py [--season 2026-2027]
"""

import argparse
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw" / "league"

PAGE_URL = "https://theanalyst.com/competition/premier-league/stats"
DATAVIZ = "https://dataviz.theanalyst.com/project-data/soccer/{tmcl}/{kind}.json"


UA = {"User-Agent": "curl/8.0"}  # theanalyst.com 403s browser UAs on the HTML page


def fetch_json(url: str):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def fetch_text(url: str) -> str:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", errors="replace")


def current_season() -> str:
    today = datetime.now().date()
    start = today.year if today.month >= 7 else today.year - 1
    return f"{start}-{start + 1}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", default=None)
    args = ap.parse_args()
    season = args.season or current_season()

    html = fetch_text(PAGE_URL)
    m = re.search(r'"tmcl"\s*:\s*"([^"]+)"', html)
    if not m:
        sys.exit(f"tmcl not found in {PAGE_URL}")
    tmcl = m.group(1)
    print(f"season={season} tmcl={tmcl}")

    out_dir = RAW / season
    out_dir.mkdir(parents=True, exist_ok=True)
    scraped_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    for kind, fname in (("team-stats", "analyst-team.json"),
                        ("player-stats", "analyst-player.json")):
        url = DATAVIZ.format(tmcl=tmcl, kind=kind)
        data = fetch_json(url)
        data["metadata"] = {
            "sourceURL": url,
            "pageURL": PAGE_URL,
            "tmcl": tmcl,
            "scrapedAt": scraped_at,
            "lastUpdated": data.get("lastUpdated"),
        }
        path = out_dir / fname
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")),
                        encoding="utf-8")
        cats = {k: sum(len(v) for v in c.values() if isinstance(v, list))
                for k, c in data.items() if isinstance(c, dict)}
        print(f"  {fname}: {path.stat().st_size/1024:.0f} KB "
              f"lastUpdated={data.get('lastUpdated')} rows={cats}")


if __name__ == "__main__":
    main()
