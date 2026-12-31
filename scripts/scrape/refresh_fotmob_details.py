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


def needs_retry(path):
    """Return true for missing or incomplete verified FT detail snapshots."""
    if path is None or not path.exists():
        return True
    try:
        detail = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return True
    if "events" not in detail or detail.get("events") is None:
        return True
    lineups = detail.get("lineups") or {}
    if any(not (lineups.get(side) or {}).get("xi") for side in ("home", "away")):
        return True
    players = detail.get("playerStats") or {}
    if any(not (players.get(side) or {}).get("rows") for side in ("home", "away")):
        return True
    if any((detail.get(side) or {}).get("xg") is None for side in ("home", "away")):
        return True
    if not (detail.get("teamStats") or {}).get("xg"):
        return True
    if not ((detail.get("tactical") or {}).get("shots")):
        return True
    return False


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
    # Opta's `matchId` is its own opaque ID, not FotMob's numeric detail ID.
    # Reconcile saved FotMob pages by the verified date, home/away slugs and FT.
    detail_index = {}
    for path in (RAW / "fotmob-matches" / season).glob("*.json"):
        try:
            detail = json.loads(path.read_text(encoding="utf-8"))
            home, away = detail.get("home") or {}, detail.get("away") or {}
            key = (detail.get("date"), home.get("slug"), away.get("slug"),
                   home.get("score"), away.get("score"))
            if all(value is not None for value in key):
                detail_index[key] = (path, detail)
        except Exception:
            continue
    pending = []
    for match in data.get("matches", []):
        ft = match.get("ft") or {}
        key = (match.get("date"), match.get("homeSlug"), match.get("awaySlug"),
               ft.get("home"), ft.get("away"))
        indexed = detail_index.get(key)
        detail = indexed[0] if indexed else None
        saved_url = None
        if indexed:
            try:
                saved = indexed[1]
                saved_url = (saved.get("metadata") or {}).get("sourceURL")
            except Exception:
                saved_url = None
        # Re-fetch every known recent detail. FotMob can revise team totals and
        # shot-map xG after FT; unresolved older details are also retried on
        # every admitted refresh, even when no new FT arrived.
        recent = date.fromisoformat(match["date"]) >= cutoff
        if recent or needs_retry(detail):
            pending.append((match, saved_url, detail))
    if not pending:
        print(f"FotMob retry: all {len(data.get('matches', []))} Opta finals have complete stored detail; "
              "older complete snapshots were left untouched")
        return 0
    urls = []
    headers = {"User-Agent": "Mozilla/5.0"}
    api_blocked = False
    for match, saved_url, detail in pending:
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
    refreshed_index = {}
    for path in (RAW / "fotmob-matches" / season).glob("*.json"):
        try:
            detail = json.loads(path.read_text(encoding="utf-8"))
            home, away = detail.get("home") or {}, detail.get("away") or {}
            key = (detail.get("date"), home.get("slug"), away.get("slug"),
                   home.get("score"), away.get("score"))
            if all(value is not None for value in key):
                refreshed_index[key] = path
        except Exception:
            continue
    remaining = sum(needs_retry(refreshed_index.get((m.get("date"), m.get("homeSlug"),
                                                       m.get("awaySlug"),
                                                       (m.get("ft") or {}).get("home"),
                                                       (m.get("ft") or {}).get("away"))))
                    for m, _, _ in pending)
    print(f"FotMob refresh: {len(urls)} detail page(s) queued/imported, "
          f"{remaining} unresolved gap(s) remain; {len(pending)} fixture(s) were considered for retry")
    return 0


if __name__ == "__main__":
    sys.exit(main())
