"""Retry missing FotMob match details/xG for verified Opta finals.

FotMob can temporarily block its public match-list API. Such a failure is a
reported data gap, not a reason to discard or block the confirmed score.
"""

import json
import re
import subprocess
import sys
import unicodedata
from datetime import date, timedelta
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"
PY = [sys.executable, "-X", "utf8"]


def fold(value):
    value = unicodedata.normalize("NFKD", value or "")
    return re.sub(r"[^a-z0-9]+", "", value.encode("ascii", "ignore").decode().lower())


def main():
    season = sys.argv[1] if len(sys.argv) > 1 else None
    if not season:
        raise SystemExit("usage: refresh_fotmob_details.py YYYY-YYYY")
    source = RAW / "league" / season / "analyst-results.json"
    if not source.exists():
        print(f"FotMob retry: no verified Opta results for {season}; skipped")
        return 0
    data = json.loads(source.read_text(encoding="utf-8"))
    cutoff = date.today() - timedelta(days=21)
    pending = []
    for match in data.get("matches", []):
        if date.fromisoformat(match["date"]) < cutoff:
            continue
        detail = RAW / "fotmob-matches" / season / f"{match['matchId']}.json"
        saved_url = None
        if detail.exists():
            saved = json.loads(detail.read_text(encoding="utf-8"))
            saved_url = (saved.get("metadata") or {}).get("sourceURL")
        # Re-fetch every known recent detail. FotMob can revise team totals and
        # shot-map xG after FT; an existing non-null value is not proof that
        # the saved snapshot is still current.
        pending.append((match, saved_url))
    if not pending:
        print(f"FotMob retry: all {len(data.get('matches', []))} Opta finals have stored xG details")
        return 0
    urls = []
    headers = {"User-Agent": "Mozilla/5.0"}
    api_blocked = False
    for match, saved_url in pending:
        if saved_url:
            urls.append(saved_url)
            continue
        try:
            response = requests.get("https://www.fotmob.com/api/data/matches",
                                    params={"date": match["date"].replace("-", "")},
                                    headers=headers, timeout=25)
            response.raise_for_status()
            listing = response.json()
            found = None
            for league in listing.get("leagues", []):
                for item in league.get("matches", []):
                    if (fold(item.get("home", {}).get("name")) == fold(match.get("homeName"))
                            and fold(item.get("away", {}).get("name")) == fold(match.get("awayName"))):
                        found = item
                        break
                if found:
                    break
            if found:
                urls.append(f"https://www.fotmob.com/match/{found['id']}")
        except requests.HTTPError as e:
            status = getattr(e.response, "status_code", None)
            if status in (401, 403, 429):
                print(f"FotMob list API returned HTTP {status}; missing details/xG will be retried next refresh.")
                api_blocked = True
                break
            print(f"FotMob retry gap {match['date']} {match['homeSlug']}-{match['awaySlug']}: {e}")
        except Exception as e:
            print(f"FotMob retry gap {match['date']} {match['homeSlug']}-{match['awaySlug']}: {e}")
    if urls:
        command = PY + [str(ROOT / "scripts" / "tactical" / "import_fotmob_match.py"), str(source), *urls]
        completed = subprocess.run(command, cwd=ROOT)
        if completed.returncode:
            print(f"FotMob import returned {completed.returncode}; verified scores remain available")
    print(f"FotMob refresh: {len(urls)} recent detail page(s) imported, {max(0, len(pending)-len(urls))} gap(s) remain")
    return 0


if __name__ == "__main__":
    sys.exit(main())
