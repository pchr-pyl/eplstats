"""Refresh durable, verified Premier League final scores from Opta Analyst.

The Opta API is public and independent of FBref/Firecrawl, so this step can run
even when the Firecrawl key is unavailable or the fixtures page is stale.
"""

import argparse
import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "build"))
from common import RAW, load_clubs, write_json  # noqa: E402

COMP_ID = "2kwbbcootiqqgmrzs6o5inle5"
CALENDAR_ID = "6pdwluctev9iebv00r4qqukno"
API = "https://theanalyst.com/wp-json/sdapi/v1/soccerdata/match"


def month_ranges(start: date, end: date):
    year, month = start.year, start.month
    # Opta's `to=` bound is exclusive (00:00:00Z), so end each window on the
    # first of the next month or the day after `end` to include month-end and today.
    end_exclusive = date.fromordinal(end.toordinal() + 1)
    while (year, month) <= (end.year, end.month):
        first = date(year, month, 1)
        next_first = date(year + (month == 12), 1 if month == 12 else month + 1, 1)
        last = min(next_first, end_exclusive)
        yield first.isoformat(), last.isoformat()
        year, month = (year + 1, 1) if month == 12 else (year, month + 1)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--season", required=True, help="YYYY-YYYY")
    args = ap.parse_args()
    start_year = int(args.season[:4])
    start, end = date(start_year, 8, 1), min(date(start_year + 1, 6, 30), date.today())
    names = {}
    for club in load_clubs().values():
        for name in (club.get("name"), club.get("understatName")):
            if name:
                names[name] = club["slug"]
    results = {}
    session = requests.Session()
    for first, last in month_ranges(start, end):
        url = f"{API}?scope=comp&id={COMP_ID}&from={first}&to={last}"
        response = session.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=35)
        response.raise_for_status()
        for match in response.json().get("match", []):
            info, live = match["matchInfo"], match.get("liveData", {})
            details = live.get("matchDetails", {})
            if (info.get("competition", {}).get("name") != "Premier League"
                    or details.get("matchStatus") != "Played"
                    or not details.get("scores", {}).get("ft")):
                continue
            teams = {t["position"]: t["name"] for t in info.get("contestant", [])}
            home, away = names.get(teams.get("home")), names.get(teams.get("away"))
            if not home or not away:
                continue
            match_id = info["id"]
            results[match_id] = {
                "source": "Opta Analyst", "matchId": match_id,
                "date": info["date"][:10], "homeSlug": home, "awaySlug": away,
                "homeName": teams["home"], "awayName": teams["away"],
                "status": "Played", "ft": details["scores"]["ft"],
                "kickoffUTC": (info["date"][:10] + "T" + info.get("time", "00:00:00Z")),
                "lastUpdated": info.get("lastUpdated"), "sourceURL": url,
                "matchURL": ("https://theanalyst.com/opta-football-match-centre?"
                             f"competitionId={COMP_ID}&seasonId={CALENDAR_ID}&matchId={match_id}"),
            }
    if not results:
        raise RuntimeError(f"Opta returned no played Premier League results for {args.season}")
    path = RAW / "league" / args.season / "analyst-results.json"
    write_json(path, {"metadata": {"source": "Opta Analyst", "sourceURL": API,
                                    "season": args.season,
                                    "scrapedAt": datetime.now(timezone.utc).isoformat(timespec="seconds")},
                      "matches": sorted(results.values(), key=lambda r: (r["date"], r["matchId"]))})
    print(f"saved {len(results)} verified played PL results to {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
