"""Build a durable, fixture-level audit of verified FT detail coverage.

This file is generated from the immutable-ish raw provider snapshots and built
match rows after every build. Missing fields are kept per fixture so routine
refreshes can retry them even when no new FT has arrived.
"""

import json
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
RAW = DATA / "raw"
BUILT = DATA / "built"


def read_json(path, default=None):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return default


def _valid_tactical(path):
    data = read_json(path, {}) or {}
    return data


def build_audit(season):
    opta_path = RAW / "league" / season / "analyst-results.json"
    opta = (read_json(opta_path, {}) or {}).get("matches", [])
    clubs = read_json(DATA / "clubs.json", []) or []
    by_slug = {c["slug"]: c for c in clubs}
    built_rows = {}
    for path in BUILT.glob("*/matches.json"):
        slug = path.parent.name
        rows = read_json(path, []) or []
        for row in rows:
            if row.get("season") == season and row.get("competition") == "Premier League":
                built_rows[(slug, row.get("date"))] = row

    understat_file = read_json(RAW / "league" / season / "understat.json", {}) or {}
    understat = {}
    for item in understat_file.get("dates", []):
        if not item.get("isResult"):
            continue
        home = (item.get("h") or {}).get("title")
        away = (item.get("a") or {}).get("title")
        dt = (item.get("datetime") or "")[:10]
        goals, xg = item.get("goals") or {}, item.get("xG") or {}
        if home and away and dt:
            understat[(dt, home, away)] = {
                "goals": goals, "xG": xg, "id": item.get("id"),
            }

    fixtures = []
    for result in opta:
        ft = result.get("ft") or {}
        if result.get("status") != "Played" or not ft:
            continue
        day = result.get("date")
        home_slug, away_slug = result.get("homeSlug"), result.get("awaySlug")
        if not day or home_slug not in by_slug or away_slug not in by_slug:
            continue
        home_row = built_rows.get((home_slug, day))
        away_row = built_rows.get((away_slug, day))
        opta_id = str(result.get("matchId") or "")
        linked_id = (home_row or {}).get("detailId") or (away_row or {}).get("detailId")
        detail_id = str(linked_id or "").removeprefix("fotmob-") or opta_id
        detail_path = RAW / "fotmob-matches" / season / f"{detail_id}.json"
        detail = read_json(detail_path, {}) or {}
        missing = []
        if not detail:
            missing.extend(("fotmob-detail", "lineups", "events", "player-stats",
                            "team-stats", "shot-graph"))
        else:
            if not detail.get("events"):
                missing.append("events")
            lineups = detail.get("lineups") or {}
            if any(not (lineups.get(side) or {}).get("xi") for side in ("home", "away")):
                missing.append("lineups")
            pstats = detail.get("playerStats") or {}
            if any(not (pstats.get(side) or {}).get("rows") for side in ("home", "away")):
                missing.append("player-stats")
            team_stats = detail.get("teamStats") or {}
            if not team_stats:
                missing.append("team-stats")
            if any((detail.get(side) or {}).get("xg") is None for side in ("home", "away")):
                missing.append("fotmob-xg")
            if not ((detail.get("tactical") or {}).get("shots")):
                missing.append("shot-graph")

        fbref_id = (home_row or {}).get("matchId") or (away_row or {}).get("matchId")
        tactical_id = fbref_id or (linked_id or "")
        tactical_path = RAW / "tactical" / f"{tactical_id}.json" if tactical_id else None
        tactical = _valid_tactical(tactical_path) if tactical_path else {}
        if not (tactical.get("passNetwork") or {}).get("home") and not (tactical.get("passNetwork") or {}).get("away"):
            missing.append("passing")
        if not (tactical.get("territory") or {}).get("grid"):
            missing.append("territory")

        provider = (home_row or {}).get("xgSource")
        xg_missing = any(not r or r.get("xg") is None or r.get("xga") is None
                         for r in (home_row, away_row))
        if xg_missing:
            missing.append("xg")
        home_meta = by_slug[home_slug]
        away_meta = by_slug[away_slug]
        eligible = False
        for offset in (0, -1, 1):
            from datetime import timedelta
            candidate_day = (date.fromisoformat(day) + timedelta(days=offset)).isoformat()
            item = understat.get((candidate_day, home_meta.get("understatName"),
                                  away_meta.get("understatName")))
            if not item:
                continue
            goals, values = item["goals"], item["xG"]
            if (str(goals.get("h")) == str(ft.get("home"))
                    and str(goals.get("a")) == str(ft.get("away"))
                    and values.get("h") is not None and values.get("a") is not None):
                eligible = True
                break

        fixtures.append({
            "date": day, "home": home_slug, "away": away_slug,
            "score": {"home": ft.get("home"), "away": ft.get("away")},
            "optaMatchId": opta_id or None,
            "fbrefMatchId": fbref_id,
            "fotmobMatchId": (detail.get("metadata") or {}).get("fotmobMatchId") or None,
            "understatEligible": eligible,
            "xgProvider": provider if not xg_missing else None,
            "xgSourceURL": (home_row or {}).get("xgSourceURL"),
            "missing": sorted(set(missing)),
            "retry": "next automatic refresh" if missing else None,
        })

    counts = {}
    for fixture in fixtures:
        provider = fixture.get("xgProvider") or "unresolved"
        counts[provider] = counts.get(provider, 0) + 1
    return {
        "season": season,
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": "Opta Analyst FT fixtures reconciled with built club rows, Understat league data, FotMob details, and tactical payloads",
        "summary": {
            "verifiedFtFixtures": len(fixtures),
            "xgByProvider": counts,
            "unresolvedFixtures": sum(bool(f["missing"]) for f in fixtures),
            "unresolvedFields": sum(len(f["missing"]) for f in fixtures),
        },
        "fixtures": fixtures,
    }


def write_audit(season):
    payload = build_audit(season)
    out = BUILT / "post-match-completeness" / f"{season}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
                   encoding="utf-8")
    print(f"post-match completeness: {payload['summary']['verifiedFtFixtures']} FT, "
          f"xG providers={payload['summary']['xgByProvider']}, "
          f"unresolved={payload['summary']['unresolvedFixtures']} fixtures / "
          f"{payload['summary']['unresolvedFields']} fields -> {out.relative_to(ROOT)}")
    for fixture in payload["fixtures"]:
        if fixture["missing"]:
            print(f"  GAP {fixture['date']} {fixture['home']}-{fixture['away']}: "
                  f"{', '.join(fixture['missing'])}; retry={fixture['retry']}")
    return payload
