"""Import finished PL match details from public FotMob pages, checked against Opta.

    python -X utf8 scripts/tactical/import_fotmob_match.py \
        data/raw/league/2026-2027/analyst-matchweek-14.json <FotMob match URLs...>
"""

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

import requests

from build_tactical import FM_UA, build_leaders, build_shots, build_team_stats, fm_stat_value

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "build"))
from build_all import _opponent_map  # noqa: E402
from common import RAW, load_clubs, load_json, write_json  # noqa: E402

NEXT_DATA = re.compile(
    r"""<script\b[^>]*\s+id=(["'])__NEXT_DATA__\1[^>]*>(.*?)</script\s*>""", re.S
)
SIDES = ("home", "away")
PLAYER_COLUMNS = {
    "minutes_played": ("minutes", "Min"),
    "goals": ("goals", "Gls"),
    "assists": ("assists", "Ast"),
    "total_shots": ("shots", "Sh"),
    "ShotsOnTarget": ("shots_on_target", "SoT"),
    "expected_goals": ("xg", "xG"),
    "expected_assists": ("xa", "xA"),
    "chances_created": ("chances_created", "CC"),
    "touches": ("touches", "Touches"),
    "interceptions": ("interceptions", "Int"),
    "saves": ("saves", "Saves"),
}
TEAM_STATS = {
    "possession": "BallPossesion", "shots": "total_shots", "sot": "ShotsOnTarget",
    "xg": "expected_goals", "saves": "keeper_saves", "fouls": "fouls",
    "corners": "corners", "interceptions": "interceptions", "offsides": "Offsides",
    "tackles": "matchstats.headers.tackles", "aerials": "aerials_won",
    "clearances": "clearances", "yellow": "yellow_cards", "red": "red_cards",
}
CARD_TYPES = {"Yellow": "yellow", "YellowRed": "second_yellow", "Red": "red"}


def confirmed_fixtures(snapshot, names):
    fixtures = {}
    for match in snapshot["match"]:
        info, status = match["matchInfo"], match["liveData"]["matchDetails"]
        if info["competition"]["name"] != "Premier League" or status["matchStatus"] != "Played":
            continue
        clubs = {t["position"]: names[t["name"]] for t in info["contestant"]}
        score = status["scores"]["ft"]
        key = (info["date"][:10], clubs["home"], clubs["away"], score["home"], score["away"])
        fixtures[key] = f"{key[0]}T{info['time']}"
    return fixtures


def match_page(url):
    target = urlsplit(url)
    valid_page = re.fullmatch(r"/(?:en-GB/)?matches/[a-z0-9-]+/[a-z0-9]+", target.path)
    valid_id = re.fullmatch(r"/match/\d+", target.path)
    if ((target.scheme, target.netloc) != ("https", "www.fotmob.com")
            or not (valid_page or valid_id) or target.query or target.fragment):
        raise ValueError("Expected a public FotMob match URL without a query or fragment")
    response = requests.get(url, headers=FM_UA, timeout=30)
    response.raise_for_status()
    match = NEXT_DATA.search(response.text)
    if not match:
        raise ValueError("FotMob page has no __NEXT_DATA__")
    return json.loads(match[2])["props"]["pageProps"]


def match_events(facts):
    events = []
    for i, event in enumerate((facts.get("events") or {}).get("events", [])):
        kind = event["type"]
        details = {}
        if kind == "Goal":
            if event.get("isPenaltyShootoutEvent"):
                continue
            kind = "own_goal" if event.get("ownGoal") else "pen_goal" if event.get("suffix") == "Pen" else "goal"
            details["score"] = "–".join(map(str, event["newScore"]))
            if event.get("assistInput"):
                details["assist"] = event["assistInput"]
        elif kind == "Card" and event.get("card") in CARD_TYPES:
            kind = CARD_TYPES[event["card"]]
        elif kind == "Substitution":
            kind = "sub"
            details["playerIn"], details["playerOut"] = (p["name"] for p in event["swap"])
        else:
            continue
        if type(event.get("isHome")) is not bool:
            raise ValueError("A match event has an unknown team")
        minute = event["time"]
        added = event.get("overloadTime") or 0
        events.append({
            "type": kind, "side": "home" if event["isHome"] else "away",
            "minute": f"{minute}+{added}" if added else str(minute),
            "sort": i,
            "player": event.get("fullName") or event.get("nameStr"),
            "score": None, **details,
        })
    return events


def player_stats(content, team_id):
    rows = []
    for player in (content.get("playerStats") or {}).values():
        if player.get("teamId") != team_id or not player.get("stats"):
            continue
        row = {"player": player["name"]}
        for group in player["stats"]:
            for item in group["stats"].values():
                value = (item.get("stat") or {}).get("value")
                if value is not None and item.get("key") in PLAYER_COLUMNS:
                    stat, _ = PLAYER_COLUMNS[item["key"]]
                    # Preserve exact two-decimal display for xG/xA, even for integer values.
                    row[stat] = f"{value:.2f}" if stat in ("xg", "xa") else str(value)
        rows.append(row)
    columns = [{"stat": "player", "label": "Player"}]
    columns.extend({"stat": stat, "label": label} for stat, label in PLAYER_COLUMNS.values()
                   if any(stat in row for row in rows))
    return {"columns": columns, "rows": rows} if rows else None


def normalize_match(page, url, season, week, names, confirmed):
    general, header, content = (page[k] for k in ("general", "header", "content"))
    mid = str(general["matchId"])
    status = header["status"]
    kickoff = datetime.fromisoformat(status["utcTime"].replace("Z", "+00:00"))
    matchweek = int(general["matchRound"])
    teams = header["teams"]
    slugs = [names[team["name"]] for team in teams]
    scores = [team["score"] for team in teams]
    key = (kickoff.date().isoformat(), *slugs, *scores)
    if (not mid.isdecimal() or general["leagueId"] != 47
            or (week is not None and matchweek != int(week))
            or not status["finished"] or status["reason"]["short"] != "FT"
            or status.get("cancelled") or status.get("awarded")
            or any(type(score) is not int for score in scores)
            or [general[f"{side}Team"]["id"] for side in SIDES] != [team["id"] for team in teams]
            or key not in confirmed or kickoff != datetime.fromisoformat(confirmed[key].replace("Z", "+00:00"))):
        raise ValueError(f"FotMob match {mid} does not agree with the confirmed final fixture: {key}")

    facts = content["matchFacts"]
    info = facts["infoBox"]
    events = match_events(facts)
    goal_types = {"goal", "pen_goal", "own_goal"}
    if [sum(e["side"] == side and e["type"] in goal_types for e in events) for side in SIDES] != scores:
        raise ValueError(f"FotMob match {mid} events do not account for the final score")

    london = kickoff.astimezone(ZoneInfo("Europe/London"))
    out = {
        "season": season, "date": london.date().isoformat(), "kickoff": london.strftime("%H:%M"),
        "competition": "Premier League", "round": f"Matchweek {matchweek}",
        "venue": (info.get("Stadium") or {}).get("name"), "attendance": info.get("Attendance"),
        "referee": (info.get("Referee") or {}).get("text"),
        "events": events, "lineups": {}, "pitch": {}, "playerStats": {},
        "shots": None, "xgFlow": None, "keepers": None,
        "metadata": {"sourceURL": url, "fotmobMatchId": mid, "kickoffUTC": status["utcTime"],
                     "retrievedAt": datetime.now(timezone.utc).isoformat(timespec="seconds")},
    }
    groups = (content.get("stats") or {}).get("Periods", {}).get("All", {}).get("stats", [])
    out["teamStats"] = {}
    for field, source in TEAM_STATS.items():
        values = {side: fm_stat_value(groups, source, i, "top_stats" if field == "xg" else None)
                  for i, side in enumerate(SIDES)}
        if any(value is not None for value in values.values()):
            out["teamStats"][field] = values

    for i, side in enumerate(SIDES):
        team = (content.get("lineup") or {}).get(f"{side}Team") or {}
        if team and team["id"] != teams[i]["id"]:
            raise ValueError(f"FotMob match {mid} lineup has the wrong team")
        starters, subs = team.get("starters", []), team.get("subs", [])
        out[side] = {"slug": slugs[i], "name": teams[i]["name"], "score": scores[i], "pens": None,
                     "formation": team.get("formation"), "manager": (team.get("coach") or {}).get("name")}
        xg = out["teamStats"].get("xg", {}).get(side)
        if xg is not None:
            out[side]["xg"] = xg
        out["lineups"][side] = {
            "xi": [{"name": p["name"], "number": p["shirtNumber"]} for p in starters],
            "bench": [{"name": p["name"], "number": p["shirtNumber"]} for p in subs],
        }
        out["pitch"][side] = []
        for player in starters:
            layout = player.get("horizontalLayout")
            if layout:
                # FotMob supplies the same attack direction per team on its own half.
                depth = round(50 * layout["x"], 2)
                lateral = layout["y"] if side == "home" else 1 - layout["y"]
                out["pitch"][side].append({
                    "name": player["name"], "number": player["shirtNumber"], "top": round(100 * lateral, 2),
                    "left": depth if side == "home" else None,
                    "right": depth if side == "away" else None,
                })
        out["playerStats"][side] = player_stats(content, teams[i]["id"])

    out["tactical"] = {
        "sources": {"fotmob": url},
        "teamStats": build_team_stats(page) if groups else None,
        "shots": build_shots(page, include_details=True),
        "momentum": ((content.get("momentum") or {}).get("main") or {}).get("data", []),
        "leaders": build_leaders(page, [], []),
    }
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("opta_snapshot", type=Path)
    parser.add_argument("url", nargs="+")
    args = parser.parse_args()
    snapshot = load_json(args.opta_snapshot)
    season = snapshot["metadata"]["season"]
    week = snapshot["metadata"].get("matchweek")
    names = _opponent_map(load_clubs())
    names["AFC Bournemouth"] = names["Bournemouth"]
    if "matches" in snapshot:
        confirmed = {}
        for row in snapshot["matches"]:
            if row.get("status") != "Played" or not row.get("ft") or not row.get("kickoffUTC"):
                continue
            key = (row["date"], row["homeSlug"], row["awaySlug"],
                   row["ft"]["home"], row["ft"]["away"])
            confirmed[key] = row["kickoffUTC"]
    else:
        confirmed = confirmed_fixtures(snapshot, names)
    failed = []
    for url in args.url:
        try:
            match = normalize_match(match_page(url), url, season, week, names, confirmed)
            mid = match["metadata"]["fotmobMatchId"]
            path = RAW / "fotmob-matches" / season / f"{mid}.json"
            write_json(path, match)
            print(f"{path.name}: {match['home']['name']} {match['home']['score']}–{match['away']['score']} "
                  f"{match['away']['name']} · {match['metadata']['kickoffUTC']}")
        except Exception as error:
            failed.append((url, error))
            print(f"FotMob detail gap {url}: {error}", file=sys.stderr, flush=True)
    if failed:
        print(f"FotMob import: {len(args.url) - len(failed)} saved, {len(failed)} failed; "
              "failed fixtures remain eligible for the next automatic retry", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
